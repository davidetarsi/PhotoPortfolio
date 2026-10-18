import { constants as fsConstants } from 'node:fs';
import { open, readdir } from 'node:fs/promises';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';

const execFilePromise = promisify(execFileCallback);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const INVOCATION = /^[0-9a-f]{32}$/i;
const BOOT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROPERTIES = Object.freeze(['ActiveState', 'SubState', 'MainPID', 'ExecMainPID', 'ExecMainCode', 'ExecMainStatus', 'InvocationID', 'ControlGroup', 'ExecMainStartTimestampMonotonic']);
const IDENTITY_KEYS = Object.freeze(['runId', 'sha', 'unit', 'cgroup', 'bootId', 'pid', 'processStartTime']);
const RECEIPT_KEYS = Object.freeze(['schemaVersion', 'identity', 'invocationId', 'execStartMonotonic']);
const MAX_TEXT_BYTES = 8192;
const MAX_CGROUPS = 256;
const MAX_CGROUP_DEPTH = 32;
const WORKER_CGROUP_PREFIX = '/portfolio.slice/portfolio-qa.slice/';

const defaultDeps = {
  execFile(file, args, options) {
    return execFilePromise(file, args, {
      ...options,
      shell: false,
      env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', SYSTEMD_PAGER: 'cat', SYSTEMD_COLORS: '0' },
    });
  },
  readFile: readBounded,
  readdir(directory, options) { return readdir(directory, options); },
  now() { return new Date(); },
};

async function readBounded(file, { maxBytes = MAX_TEXT_BYTES } = {}) {
  let handle;
  try {
    handle = await open(file, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
    const chunks = [];
    let total = 0;
    for (;;) {
      const chunk = Buffer.alloc(Math.min(1024, maxBytes + 1 - total));
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, null);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > maxBytes) throw new Error('Native observation file exceeds bound');
      chunks.push(chunk.subarray(0, bytesRead));
    }
    return Buffer.concat(chunks, total).toString('utf8');
  } finally {
    await handle?.close();
  }
}

function validRequest(request, phase) {
  const keys = ['schemaVersion', 'runId', 'sha', 'profile'];
  return Boolean(request && typeof request === 'object' && !Array.isArray(request)
    && Object.keys(request).length === keys.length && keys.every(key => Object.hasOwn(request, key))
    && request.schemaVersion === 1 && typeof request.runId === 'string' && UUID.test(request.runId)
    && typeof request.sha === 'string' && SHA.test(request.sha) && ['core', 'extended'].includes(request.profile)
    && ['prepare', 'test'].includes(phase));
}

function validIdentity(identity, request, phase) {
  return Boolean(identity && typeof identity === 'object' && !Array.isArray(identity)
    && Object.keys(identity).length === IDENTITY_KEYS.length && IDENTITY_KEYS.every(key => Object.hasOwn(identity, key))
    && identity.runId === request.runId && identity.sha === request.sha
    && identity.unit === `portfolio-qa-${request.runId}-${phase}.service`
    && identity.cgroup === `${WORKER_CGROUP_PREFIX}${identity.unit}`
    && typeof identity.bootId === 'string' && BOOT_ID.test(identity.bootId)
    && Number.isSafeInteger(identity.pid) && identity.pid > 0 && identity.pid <= 2147483647
    && typeof identity.processStartTime === 'string' && /^[1-9]\d*$/.test(identity.processStartTime));
}

function validReceipt(receipt, identity) {
  return Boolean(receipt && typeof receipt === 'object' && !Array.isArray(receipt)
    && Object.keys(receipt).length === RECEIPT_KEYS.length && RECEIPT_KEYS.every(key => Object.hasOwn(receipt, key))
    && receipt.schemaVersion === 1 && sameIdentity(receipt.identity, identity)
    && typeof receipt.invocationId === 'string' && INVOCATION.test(receipt.invocationId)
    && typeof receipt.execStartMonotonic === 'string' && /^[1-9]\d*$/.test(receipt.execStartMonotonic));
}

function sameIdentity(a, b) {
  return Boolean(a && b && IDENTITY_KEYS.every(key => a[key] === b[key]));
}

function parseShow(stdout) {
  if (typeof stdout !== 'string' || Buffer.byteLength(stdout, 'utf8') > 16384) throw new Error('Invalid systemd output');
  const values = new Map();
  for (const line of stdout.trimEnd().split('\n')) {
    const index = line.indexOf('=');
    if (index < 1) throw new Error('Malformed systemd property');
    const key = line.slice(0, index);
    if (!PROPERTIES.includes(key) || values.has(key)) throw new Error('Unexpected or duplicate systemd property');
    values.set(key, line.slice(index + 1).replace(/\r$/, ''));
  }
  if (values.size !== PROPERTIES.length || PROPERTIES.some(key => !values.has(key))) throw new Error('Missing systemd property');
  const pid = value => /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) <= 2147483647;
  if (!['active', 'inactive', 'failed'].includes(values.get('ActiveState')) || !/^[a-z-]{1,32}$/.test(values.get('SubState'))
    || !pid(values.get('MainPID')) || !pid(values.get('ExecMainPID'))
    || !/^[0-3]$/.test(values.get('ExecMainCode')) || !/^(0|[1-9]\d{0,2})$/.test(values.get('ExecMainStatus')) || Number(values.get('ExecMainStatus')) > 255
    || !INVOCATION.test(values.get('InvocationID'))
    || !/^\/portfolio\.slice\/portfolio-qa\.slice\/portfolio-qa-[0-9a-f-]{36}-(?:prepare|test)\.service$/.test(values.get('ControlGroup'))
    || !/^[1-9]\d*$/.test(values.get('ExecMainStartTimestampMonotonic'))) throw new Error('Invalid systemd property value');
  return Object.fromEntries(values);
}

async function showUnit(deps, unit) {
  const { stdout } = await deps.execFile('/usr/bin/systemctl', [
    'show', unit, '--no-pager', `--property=${PROPERTIES.join(',')}`,
  ], {
    encoding: 'utf8', timeout: 2000, maxBuffer: 16384, windowsHide: true, shell: false,
    env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', SYSTEMD_PAGER: 'cat', SYSTEMD_COLORS: '0' },
  });
  return parseShow(stdout);
}

async function readText(deps, file, maxBytes = MAX_TEXT_BYTES) {
  const text = await deps.readFile(file, { maxBytes });
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('Native observation file exceeds bound');
  return text;
}

function parseProcStart(statText, pid) {
  const match = /^(\d+) \((.*)\) (\S) ([\s\S]+)$/.exec(statText);
  if (!match || Number(match[1]) !== pid) throw new Error('Invalid proc stat');
  const fields = match[4].trim().split(/\s+/);
  const startTicks = fields[18];
  if (!/^[1-9]\d*$/.test(startTicks ?? '')) throw new Error('Invalid proc start ticks');
  return startTicks;
}

async function readProcess(deps, pid) {
  const statText = await readText(deps, `/proc/${pid}/stat`, 4096);
  const cgroupText = await readText(deps, `/proc/${pid}/cgroup`, 4096);
  const lines = cgroupText.trim().split('\n');
  if (lines.length !== 1 || !/^0::\/portfolio\.slice\/portfolio-qa\.slice\/portfolio-qa-[0-9a-f-]{36}-(?:prepare|test)\.service$/.test(lines[0])) throw new Error('Invalid process cgroup');
  return { startTicks: parseProcStart(statText, pid), cgroup: lines[0].slice(3) };
}

function parseEvents(text) {
  const seen = new Map();
  for (const line of text.trim().split('\n')) {
    const match = /^(\w+) ([01])$/.exec(line);
    if (!match || seen.has(match[1])) throw new Error('Invalid cgroup.events');
    seen.set(match[1], match[2]);
  }
  if (!seen.has('populated')) throw new Error('Missing populated state');
  return seen.get('populated') === '1';
}

function parseProcs(text) {
  if (!text.trim()) return [];
  const pids = text.trim().split('\n').map(value => {
    if (!/^[1-9]\d*$/.test(value)) throw new Error('Invalid cgroup.procs');
    const pid = Number(value);
    if (!Number.isSafeInteger(pid) || pid > 2147483647) throw new Error('Invalid cgroup.procs');
    return pid;
  });
  if (new Set(pids).size !== pids.length) throw new Error('Duplicate cgroup PID');
  return pids;
}

async function readCgroupTree(deps, cgroup) {
  const root = path.join('/sys/fs/cgroup', cgroup);
  const pending = [{ directory: root, depth: 0 }];
  const pids = [];
  let populated = false;
  let visited = 0;
  while (pending.length) {
    const { directory, depth } = pending.pop();
    if (++visited > MAX_CGROUPS || depth > MAX_CGROUP_DEPTH) throw new Error('Cgroup tree exceeds bound');
    const [events, procs, entries] = await Promise.all([
      readText(deps, path.join(directory, 'cgroup.events'), 4096),
      readText(deps, path.join(directory, 'cgroup.procs'), 4096),
      deps.readdir(directory, { withFileTypes: true }),
    ]);
    populated ||= parseEvents(events);
    pids.push(...parseProcs(procs));
    if (pids.length > 4096) throw new Error('Cgroup process list exceeds bound');
    if (!Array.isArray(entries) || entries.length > MAX_CGROUPS) throw new Error('Invalid cgroup directory listing');
    for (const entry of entries) {
      if (entry.isDirectory()) pending.push({ directory: path.join(directory, entry.name), depth: depth + 1 });
    }
  }
  return { populated, pids };
}

async function withTimeout(operation, timeoutMs = 3000) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Native observation timed out')), timeoutMs); }),
    ]);
  } finally { clearTimeout(timer); }
}

function validBootId(value) {
  const id = value.trim();
  if (!BOOT_ID.test(id)) throw new Error('Invalid boot ID');
  return id.toLowerCase();
}

function makeReceipt(identity, invocationId, execStartMonotonic) {
  return Object.freeze({
    schemaVersion: 1,
    identity: Object.freeze(identity),
    invocationId,
    execStartMonotonic,
  });
}

/** Observe an active worker blocked on its release gate; ambiguity is null. */
export async function captureNativeIdentity({ request, phase } = {}, overrides = {}) {
  if (!validRequest(request, phase)) return null;
  const deps = { ...defaultDeps, ...overrides };
  const unit = `portfolio-qa-${request.runId}-${phase}.service`;
  const cgroup = `${WORKER_CGROUP_PREFIX}${unit}`;
  try {
    return await withTimeout(async () => {
      const before = await showUnit(deps, unit);
      const bootBefore = validBootId(await readText(deps, '/proc/sys/kernel/random/boot_id', 128));
      if (before.ActiveState !== 'active' || !['running', 'start'].includes(before.SubState)
        || Number(before.MainPID) < 1 || before.MainPID !== before.ExecMainPID || before.ControlGroup !== cgroup) return null;
      const pid = Number(before.MainPID);
      const processBefore = await readProcess(deps, pid);
      const tree = await readCgroupTree(deps, cgroup);
      const processAfter = await readProcess(deps, pid);
      const bootAfter = validBootId(await readText(deps, '/proc/sys/kernel/random/boot_id', 128));
      const after = await showUnit(deps, unit);
      if (bootBefore !== bootAfter || JSON.stringify(before) !== JSON.stringify(after)
        || processBefore.cgroup !== cgroup || processAfter.cgroup !== cgroup || processBefore.startTicks !== processAfter.startTicks
        || !tree.populated || !tree.pids.includes(pid)) return null;
      const identity = {
        runId: request.runId, sha: request.sha, unit, cgroup,
        bootId: bootBefore, pid, processStartTime: processBefore.startTicks,
      };
      return makeReceipt(identity, before.InvocationID, before.ExecMainStartTimestampMonotonic);
    });
  } catch { return null; }
}

/** Produce QA08 UnitState only with a matching saved receipt and positive live/quiet evidence. */
export async function observeNativeIdentity({ request, identity, receipt } = {}, overrides = {}) {
  const phase = typeof identity?.unit === 'string' ? identity.unit.match(/-(prepare|test)\.service$/)?.[1] : null;
  if (!validRequest(request, phase) || !validIdentity(identity, request, phase) || !validReceipt(receipt, identity)) return null;
  const deps = { ...defaultDeps, ...overrides };
  try {
    return await withTimeout(async () => {
      const before = await showUnit(deps, identity.unit);
      const bootBefore = validBootId(await readText(deps, '/proc/sys/kernel/random/boot_id', 128));
      if (bootBefore !== identity.bootId || before.ControlGroup !== identity.cgroup
        || before.InvocationID !== receipt.invocationId || before.ExecMainStartTimestampMonotonic !== receipt.execStartMonotonic
        || Number(before.ExecMainPID) !== identity.pid) return null;
      const tree = await readCgroupTree(deps, identity.cgroup);
      let state;
      let observed;
      if (before.ActiveState === 'active' && ['running', 'start'].includes(before.SubState)) {
        if (Number(before.MainPID) !== identity.pid || !tree.populated || !tree.pids.includes(identity.pid)) return null;
        const processBefore = await readProcess(deps, identity.pid);
        const processAfter = await readProcess(deps, identity.pid);
        if (processBefore.cgroup !== identity.cgroup || processAfter.cgroup !== identity.cgroup
          || processBefore.startTicks !== identity.processStartTime || processAfter.startTicks !== identity.processStartTime) return null;
        state = 'active';
        observed = {
          runId: request.runId, sha: request.sha, unit: before.ControlGroup.slice(WORKER_CGROUP_PREFIX.length),
          cgroup: before.ControlGroup, bootId: bootBefore, pid: Number(before.ExecMainPID), processStartTime: processBefore.startTicks,
        };
      } else if ((['inactive', 'failed'].includes(before.ActiveState) && ['dead', 'failed'].includes(before.SubState))
        || (before.ActiveState === 'active' && before.SubState === 'exited')) {
        if (before.MainPID !== '0' || !['1', '2', '3'].includes(before.ExecMainCode) || tree.populated || tree.pids.length !== 0) return null;
        try {
          await readText(deps, `/proc/${identity.pid}/stat`, 4096);
          return null;
        } catch (error) { if (error.code !== 'ENOENT') return null; }
        state = 'dead';
        observed = {
          runId: request.runId, sha: request.sha, unit: before.ControlGroup.slice(WORKER_CGROUP_PREFIX.length),
          cgroup: before.ControlGroup, bootId: bootBefore, pid: Number(before.ExecMainPID),
          processStartTime: receipt.identity.processStartTime,
        };
      } else return null;
      const bootAfter = validBootId(await readText(deps, '/proc/sys/kernel/random/boot_id', 128));
      const after = await showUnit(deps, identity.unit);
      if (bootAfter !== bootBefore || JSON.stringify(before) !== JSON.stringify(after)) return null;
      const observedAt = deps.now().toISOString();
      if (!Number.isFinite(Date.parse(observedAt)) || new Date(observedAt).toISOString() !== observedAt) return null;
      return {
        schemaVersion: 1, trust: 'controller', observedAt, state,
        expected: { ...identity }, observed,
      };
    });
  } catch { return null; }
}
