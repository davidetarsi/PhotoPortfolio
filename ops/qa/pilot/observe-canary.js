import { readFile, readlink, open, lstat } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { createHash } from 'node:crypto';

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
  argv: process.argv, uid: () => process.getuid?.(), readFile, readlink, lstat,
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
  while (result === null && (!d.isFinished || !d.isFinished())) {
    const cgroup = await show('ControlGroup');
    const invocationId = await show('InvocationID');
    if (cgroup === `/system.slice/${unit}.service` && /^[a-f0-9]{32}$/.test(invocationId)) {
      const mainPid = Number(await show('MainPID'));
      let pids = [];
      try { pids = (await d.readFile(`/sys/fs/cgroup${cgroup}/cgroup.procs`, 'utf8')).trim().split(/\s+/).map(Number).filter(pid => pid > 0); }
      catch (error) { errors.push({pid:0,stage:'cgroup.procs',code:codeOf(error)}); }
      for (const pid of pids) {
        let stage = 'membership';
        try {
          const membership = await d.readFile(`/proc/${pid}/cgroup`, 'utf8');
          if (!membership.split('\n').some(line => line.endsWith(`:${cgroup}`))) continue;
          stage = 'comm';
          const comm = (await d.readFile(`/proc/${pid}/comm`, 'utf8')).trim();
          let type;
          if (pid === mainPid && comm === 'node') type = 'node';
          else {
            stage = 'cmdline';
            const cmdline = (await d.readFile(`/proc/${pid}/cmdline`, 'utf8')).split('\0').filter(Boolean);
            if (!/(?:^|\/)(?:chrome-headless-shell|chrome-headless)$/.test(cmdline[0] ?? '')) continue;
            const flag = cmdline.find(arg => arg.startsWith('--type='));
            if (!flag) type = 'browser';
            else if (/^--type=(?:renderer|utility|gpu-process|zygote|broker|ppapi|audio.mojom.AudioService)$/.test(flag)) type = flag.slice(7);
            else continue;
          }
          stage = 'status';
          const status = await d.readFile(`/proc/${pid}/status`, 'utf8');
          const field = key => status.match(new RegExp(`^${key}:\\s*(.*)$`, 'm'))?.[1]?.trim();
          stage = 'profile';
          const profile = (await d.readFile(`/proc/${pid}/attr/current`, 'utf8')).trim();
          stage = 'uid_map';
          const uidMap = (await d.readFile(`/proc/${pid}/uid_map`, 'utf8')).trim();
          stage = 'userNs';
          const userNs = await d.readlink(`/proc/${pid}/ns/user`);
          stage = 'netNs';
          const netNs = await d.readlink(`/proc/${pid}/ns/net`);
          const sample = { at:d.now(), pid, type, profile, uid:field('Uid'), seccomp:Number(field('Seccomp')),
            noNewPrivs:Number(field('NoNewPrivs')), userNs, netNs, uidMap, invocationId };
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
