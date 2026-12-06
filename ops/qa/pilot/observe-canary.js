import { readFile, readlink, open, lstat, stat } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { USERNS_BROWSER_EXE } from './apparmor-policy.js';
import { parseKernelProcessIdentity } from './process-roles.js';

const packetPattern = /^\/var\/tmp\/portfolio-qa-pilot\.[A-Za-z0-9]{8}\/canary\.json$/;
const unitPattern = /^portfolio-qa-pilot-[a-f0-9-]{36}-canary-chromium-userns$/;
export function parsePacket(packetFile, expectedHash, bytes) {
  if (!packetPattern.test(packetFile ?? '') || !/^[a-f0-9]{64}$/.test(expectedHash ?? '')) throw new Error('Invalid operator packet');
  if (createHash('sha256').update(bytes).digest('hex') !== expectedHash) throw new Error('Packet byte-match failed');
  const args = JSON.parse(bytes);
  if (!Array.isArray(args) || !args.every(value => typeof value === 'string')) throw new Error('Wrong pilot command');
  const unitArg = args.find(value => typeof value === 'string' && value.startsWith('--unit='));
  const unit = unitArg?.slice(7);
  if (args[0] !== '/usr/bin/systemd-run' || !unitPattern.test(unit ?? '')
    || !args.includes('--property=DynamicUser=yes') || !args.includes('--property=NoNewPrivileges=yes')
    || !args.includes('--property=PrivateNetwork=yes')) throw new Error('Wrong pilot command');
  return { args, unit };
}

const defaults = {
  argv: process.argv, uid: () => process.getuid?.(), readFile, readlink, lstat, stat,
  spawn, spawnSync, open, sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  now: () => new Date().toISOString(),
};
const env = { PATH: '/usr/bin:/bin' };
const codeOf = error => typeof error?.code === 'string' ? error.code : 'UNKNOWN';

export async function observeCanary(overrides = {}) {
  const d = { ...defaults, ...overrides };
  const packetFile = d.argv[2], expectedHash = d.argv[3];
  if (d.uid() !== 0) throw new Error('Administrative observer requires root');
  if (!packetPattern.test(packetFile ?? '') || !/^[a-f0-9]{64}$/.test(expectedHash ?? '')) throw new Error('Invalid operator packet');
  const info = await d.lstat(packetFile);
  if (!info.isFile() || info.isSymbolicLink() || info.uid !== 0 || (info.mode & 0o222)) throw new Error('Unsealed operator packet');
  const bytes = await d.readFile(packetFile);
  const { args, unit } = parsePacket(packetFile, expectedHash, bytes);
  const stageRoot = path.dirname(packetFile);
  const fileIdentity = async file => {
    const info = await d.stat(file);
    if (!info.isFile()) return null;
    return {dev:info.dev,ino:info.ino};
  };
  const pinnedIdentity = async file => {
    try {
      const identity = await fileIdentity(file);
      if (identity) return identity;
    } catch { /* Not this candidate: try the next one. */ }
    throw new Error('Pinned executable identity unavailable');
  };
  const expectedNode = await pinnedIdentity(path.join(stageRoot, 'runtime/bin/node'));
  const expectedBrowser = await pinnedIdentity(USERNS_BROWSER_EXE);
  const observations = [], errors = [];
  const show = async property => {
    if (d.show) return d.show(property);
    const out = d.spawnSync('/usr/bin/systemctl', ['show', `${unit}.service`, `--property=${property}`, '--value'], { encoding:'utf8', env, shell:false });
    return out.status === 0 ? out.stdout.trim() : '';
  };
  const hostNet = await d.readlink('/proc/self/ns/net');
  const startedAt = d.now();
  const child = d.spawn(args[0], args.slice(1), { env, shell:false, stdio:['ignore','inherit','inherit'] });
  let result = null;
  const resultPromise = d.wait ? d.wait(child) : new Promise(resolve => { child.once('error', error => resolve({error:codeOf(error)})); child.once('exit', (code, signal) => resolve({code,signal})); });
  resultPromise.then(value => { result = value; });
  let firstInvocationId = null, samplingClosed = false;
  while (result === null && (!d.isFinished || !d.isFinished())) {
    const cgroup = await show('ControlGroup');
    const invocationId = await show('InvocationID');
    if (cgroup === `/system.slice/${unit}.service` && /^[a-f0-9]{32}$/.test(invocationId) && !samplingClosed) {
      if (firstInvocationId === null) firstInvocationId = invocationId;
      if (invocationId !== firstInvocationId) {
        samplingClosed = true;
        if (d.isFinished?.()) break;
        await d.sleep(200);
        continue;
      }
      const mainPid = Number(await show('MainPID'));
      let pids = [];
      try { pids = (await d.readFile(`/sys/fs/cgroup${cgroup}/cgroup.procs`, 'utf8')).trim().split(/\s+/).map(Number).filter(pid => pid > 0); }
      catch (error) { errors.push({pid:0,stage:'cgroup.procs',code:codeOf(error)}); }
      for (const pid of pids) {
        let stage = 'membership-before';
        try {
          const membership = await d.readFile(`/proc/${pid}/cgroup`, 'utf8');
          if (!membership.split('\n').some(line => line.endsWith(`:${cgroup}`))) continue;
          stage = 'stat-before';
          const statBefore = await d.readFile(`/proc/${pid}/stat`, 'utf8');
          stage = 'exe';
          let actual;
          try { actual = await fileIdentity(`/proc/${pid}/exe`); }
          catch (error) {
            errors.push({pid,stage:'exe',code:codeOf(error)});
          }
          stage = 'status';
          const statusText = await d.readFile(`/proc/${pid}/status`, 'utf8');
          const initialIdentity = parseKernelProcessIdentity({ pid, status:statusText, statText:statBefore });
          let type = 'unknown';
          let executableKind = 'unavailable';
          let classificationReason;
          if (!actual) classificationReason = 'executable-unavailable';
          else if (expectedNode && actual.dev === expectedNode.dev && actual.ino === expectedNode.ino) {
            executableKind = 'node';
            const uidText = statusText.match(/^Uid:\s*(.*)$/m)?.[1]?.trim() ?? '';
            const uidParts = uidText.split(/\s+/).map(value => /^\d+$/.test(value) ? Number(value) : NaN);
            if (pid === mainPid && uidParts.length === 4 && uidParts.every(value => Number.isSafeInteger(value) && value > 0)) type = 'node';
            else classificationReason = 'node-not-main-or-nonroot';
          } else if (expectedBrowser && actual.dev === expectedBrowser.dev && actual.ino === expectedBrowser.ino) {
            executableKind = 'chromium';
            classificationReason = 'role-not-attested';
          } else {
            executableKind = 'other';
            classificationReason = 'unrecognized-executable';
          }
          const field = key => statusText.match(new RegExp(`^${key}:\\s*(.*)$`, 'm'))?.[1]?.trim();
          stage = 'profile';
          const profile = (await d.readFile(`/proc/${pid}/attr/current`, 'utf8')).trim();
          stage = 'uid_map';
          const uidMap = (await d.readFile(`/proc/${pid}/uid_map`, 'utf8')).trim();
          stage = 'userNs';
          const userNs = await d.readlink(`/proc/${pid}/ns/user`);
          stage = 'netNs';
          const netNs = await d.readlink(`/proc/${pid}/ns/net`);
          stage = 'stat-after';
          const statAfter = await d.readFile(`/proc/${pid}/stat`, 'utf8');
          const finalIdentity = parseKernelProcessIdentity({ pid, status:statusText, statText:statAfter });
          if (initialIdentity.startTimeTicks !== finalIdentity.startTimeTicks) throw Object.assign(new Error(), { code:'PID_REUSED' });
          stage = 'membership-after';
          const membershipAfter = await d.readFile(`/proc/${pid}/cgroup`, 'utf8');
          if (!membershipAfter.split('\n').some(line => line.endsWith(`:${cgroup}`))) throw Object.assign(new Error(), { code:'PID_MOVED' });
          const sample = { at:d.now(), pid, type, executableKind, profile, uid:field('Uid'), seccomp:Number(field('Seccomp')),
            noNewPrivs:Number(field('NoNewPrivs')), userNs, netNs, uidMap, invocationId,
            startTimeTicks:initialIdentity.startTimeTicks, nsPids:initialIdentity.nsPids };
          if (classificationReason) sample.classificationReason = classificationReason;
          if (type === 'node') sample.mainPidDiagnostic = true;
          observations.push(sample);
        } catch (error) { errors.push({pid,stage,code:codeOf(error)}); }
      }
    }
    if (d.isFinished?.()) break;
    await d.sleep(200);
  }
  if (result === null) result = await resultPromise;
  const document = { startedAt, finishedAt:d.now(), hostNet, result, observations, errors };
  const output = await d.open(path.join(stageRoot, 'canary-observations.json'), 'wx', 0o600);
  try { await output.writeFile(JSON.stringify(document, null, 2)); } finally { await output.close(); }
  d.stdout?.(JSON.stringify({result,observations:observations.length,errors:errors.length})+'\n');
  return document;
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  observeCanary().then(document => { process.exitCode = document.result.code === 0 ? 0 : 2; })
    .catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 2; });
}
