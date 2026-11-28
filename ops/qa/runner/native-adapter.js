import { createHash, randomBytes } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { chmod, chown, lstat, mkdir, open, opendir, realpath } from 'node:fs/promises';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { buildNativeCommand } from './native-command.js';
import { captureNativeIdentity, observeNativeIdentity } from './native-observer.js';
import { assertNativeContext, loadNativeContext, NATIVE_PATHS } from './native-context.js';

const execFile = promisify(execFileCallback);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_FILES = 10_000;
const MAX_BYTES = 512 * 1024 * 1024;
const MAX_ENTRIES = 20_000;
const PHASE_MS = 45 * 60 * 1000;
const stableJson = value => Array.isArray(value) ? `[${value.map(stableJson).join(',')}]`
  : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}` : JSON.stringify(value);

function fixedEnvironment() {
  return { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', SYSTEMD_PAGER: 'cat', SYSTEMD_COLORS: '0' };
}
async function checkDirectory(directory, uid = 0, fs = { lstat, realpath }) {
  const info = await fs.lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== uid || (info.mode & 0o022) !== 0 || await fs.realpath(directory) !== directory) throw new Error('NATIVE_DIRECTORY_INVALID');
  return info;
}
async function safeTree(root, action, { source = false, uid = 0, count = { files: 0, bytes: 0, entries: 0 }, directoryAction = async () => {} } = {}, fs = { lstat, opendir, realpath }) {
  count.entries ??= 0;
  await checkDirectory(root, source ? 0 : uid, fs);
  const pending = [{ directory: root, relative: '', depth: 0, after: false }];
  while (pending.length) {
    const current = pending.pop(); const { directory, relative, depth } = current;
    if (depth > 128) throw new Error('NATIVE_TREE_DEPTH_LIMIT');
    if (current.after) { if (relative) await directoryAction({ directory, relative }); continue; }
    const listing = await fs.opendir(directory);
    pending.push({ ...current, after: true });
    for await (const entry of listing) {
      if (!entry.name || entry.name === '.' || entry.name === '..' || entry.name.includes('/') || entry.name.includes('\\')) throw new Error('NATIVE_TREE_PATH_INVALID');
      if (++count.entries > MAX_ENTRIES) throw new Error('NATIVE_TREE_ENTRY_LIMIT');
      const file = path.join(directory, entry.name); const info = await fs.lstat(file);
      if (info.isSymbolicLink() || (source && (info.uid !== 0 || (info.mode & 0o022) !== 0))) throw new Error('NATIVE_TREE_ENTRY_INVALID');
      if (info.isDirectory()) { pending.push({ directory: file, relative: relative ? `${relative}/${entry.name}` : entry.name, depth: depth + 1, after: false }); continue; }
      if (!info.isFile() || info.nlink !== 1) throw new Error('NATIVE_TREE_ENTRY_INVALID');
      if (++count.files > MAX_FILES || (count.bytes += info.size) > MAX_BYTES) throw new Error('NATIVE_TREE_LIMIT');
      await action({ file, relative: relative ? `${relative}/${entry.name}` : entry.name, info });
    }
  }
  return count;
}
async function copySeed(context, deps, target) {
  const copiedEntries = [];
  await deps.mkdir(target, { mode: 0o700 });
  await safeTree(NATIVE_PATHS.seed, async ({ file, relative, info }) => {
    const destination = path.join(target, ...relative.split('/'));
    await deps.mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    const before = await deps.lstat(file);
    if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.uid !== 0 || before.dev !== info.dev || before.ino !== info.ino || before.size !== info.size) throw new Error('NATIVE_CACHE_ENTRY_CHANGED');
    const source = await deps.open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    let output;
    try {
      output = await deps.open(destination, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, 0o600);
      const opened = await source.stat();
      if (opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size || opened.nlink !== 1) throw new Error('NATIVE_CACHE_ENTRY_CHANGED');
      const digest = createHash('sha256'); let total = 0; let position = 0;
      while (total <= before.size) {
        const buffer = Buffer.alloc(Math.min(64 * 1024, before.size + 1 - total));
        if (!buffer.length) throw new Error('NATIVE_CACHE_ENTRY_CHANGED');
        const { bytesRead } = await source.read(buffer, 0, buffer.length, position);
        if (!bytesRead) break;
        total += bytesRead; position += bytesRead;
        if (total > before.size) throw new Error('NATIVE_CACHE_ENTRY_CHANGED');
        digest.update(buffer.subarray(0, bytesRead));
        let written = 0;
        while (written < bytesRead) { const result = await output.write(buffer, written, bytesRead - written, null); if (!result.bytesWritten) throw new Error('NATIVE_CACHE_COPY_FAILED'); written += result.bytesWritten; }
      }
      const after = await source.stat(); const pathAfter = await deps.lstat(file);
      if (total !== before.size || after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size
        || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs || pathAfter.dev !== before.dev || pathAfter.ino !== before.ino
        || pathAfter.size !== before.size || pathAfter.mtimeMs !== before.mtimeMs || pathAfter.ctimeMs !== before.ctimeMs) throw new Error('NATIVE_CACHE_ENTRY_CHANGED');
      copiedEntries.push({ path: relative, size: total, sha256: digest.digest('hex') });
    } finally { await source.close(); if (output) await output.close(); }
    await deps.chmod(destination, info.mode & 0o111 ? 0o700 : 0o600);
    await deps.chown(destination, context.account.uid, context.account.gid);
  }, { source: true, directoryAction: async ({ relative }) => {
    const targetDir = path.join(target, ...relative.split('/'));
    await deps.mkdir(targetDir, { recursive: true, mode: 0o700 }); await deps.chown(targetDir, context.account.uid, context.account.gid); await deps.chmod(targetDir, 0o700);
  } }, deps);
  copiedEntries.sort((a, b) => a.path < b.path ? -1 : (a.path > b.path ? 1 : 0));
  if (!copiedEntries.length || createHash('sha256').update(stableJson(copiedEntries)).digest('hex') !== context.cacheProvenance.treeSha256) {
    throw new Error('NATIVE_CACHE_COPY_DIGEST_MISMATCH');
  }
  await deps.chown(target, context.account.uid, context.account.gid);
}
async function transferWorkspace(context, root, deps = defaults) {
  if (root !== path.join(NATIVE_PATHS.workspaceRoot, context.runId)) throw new Error('NATIVE_WORKSPACE_MISMATCH');
  await safeTree(root, async ({ file, info }) => {
    if (info.uid !== 0 && info.uid !== context.account.uid) throw new Error('NATIVE_WORKSPACE_OWNER_INVALID');
    await deps.chown(file, context.account.uid, context.account.gid);
    await deps.chmod(file, info.mode & 0o111 ? 0o700 : 0o600);
  }, { uid: 0, directoryAction: async ({ directory }) => { await deps.chown(directory, context.account.uid, context.account.gid); await deps.chmod(directory, 0o700); } }, deps);
  await deps.chown(root, context.account.uid, context.account.gid);
  await deps.chmod(root, 0o700);
}
async function ensureTraversableDirectory(jail, target, deps) {
  const relative = path.relative(jail, target);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error('NATIVE_JAIL_PATH_INVALID');
  let current = jail;
  for (const segment of relative.split(path.sep)) {
    current = path.join(current, segment);
    try { await deps.mkdir(current, { mode: 0o755 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; await checkDirectory(current, 0, deps); }
    await deps.chown(current, 0, 0);
    await deps.chmod(current, 0o755);
  }
}
async function createJail(context, phase, deps) {
  const parent = path.join(NATIVE_PATHS.jailsRoot, context.runId);
  try { await deps.mkdir(parent, { mode: 0o700 }); } catch (error) { if (error.code !== 'EEXIST') throw error; await checkDirectory(parent, 0, deps); }
  const jail = path.join(parent, phase);
  await deps.mkdir(jail, { mode: 0o700 });
  await deps.chown(jail, 0, 0);
  await deps.chmod(jail, 0o755);
  for (const mount of ['/usr', '/bin', '/lib', '/lib64', '/opt/portfolio-qa/controller', '/opt/portfolio-qa/runtime', '/workspace', '/qa-cache', '/gate']) {
    const target = path.join(jail, mount.slice(1));
    await ensureTraversableDirectory(jail, target, deps);
  }
  const gate = path.join(jail, 'gate');
  await deps.chown(gate, 0, 0); await deps.chmod(gate, 0o555);
  return { jail, gate };
}
async function writeAtomicGate(gate, value, deps) {
  const target = path.join(gate, 'release.json'); const temp = path.join(gate, `.release-${randomBytes(8).toString('hex')}.tmp`);
  const handle = await deps.open(temp, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, 0o444);
  try { await handle.writeFile(`${JSON.stringify(value)}\n`); await handle.chmod(0o444); } finally { await handle.close(); }
  await deps.rename(temp, target);
}
async function writeReceipt(context, phase, receipt, deps) {
  const directory = path.join(NATIVE_PATHS.controlRoot, context.runId);
  await checkDirectory(directory, 0);
  const target = path.join(directory, `receipt-${phase}.json`);
  const handle = await deps.open(target, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, 0o600);
  try { await handle.writeFile(`${JSON.stringify(receipt)}\n`); await handle.chmod(0o600); } finally { await handle.close(); }
}
async function launch(deps, request, phase) {
  const argv = buildNativeCommand({ request, phase });
  return deps.execFile(argv[0], argv.slice(1), { encoding: 'utf8', timeout: 10_000, maxBuffer: 16_384, windowsHide: true, shell: false, env: fixedEnvironment() });
}
async function pollUnit(deps, request, phase) {
  const unit = `portfolio-qa-${request.runId}-${phase}.service`;
  const deadline = deps.now() + PHASE_MS;
  const fields = ['ActiveState', 'SubState', 'MainPID', 'ExecMainCode', 'ExecMainStatus', 'Result'];
  while (deps.now() < deadline) {
    const { stdout } = await deps.execFile('/usr/bin/systemctl', ['show', unit, '--no-pager', '--property=ActiveState,SubState,MainPID,ExecMainCode,ExecMainStatus,Result'], {
      encoding: 'utf8', timeout: 2000, maxBuffer: 4096, windowsHide: true, shell: false, env: fixedEnvironment(),
    });
    if (typeof stdout !== 'string' || Buffer.byteLength(stdout, 'utf8') > 4096) throw new Error('Invalid native terminal output');
    const values = {};
    for (const line of stdout.trimEnd().split('\n')) {
      const index = line.indexOf('='); const key = line.slice(0, index);
      if (index < 1 || !fields.includes(key) || Object.hasOwn(values, key)) throw new Error('Malformed native terminal properties');
      values[key] = line.slice(index + 1);
    }
    if (Object.keys(values).length !== fields.length || fields.some(key => !Object.hasOwn(values, key))
      || !['active', 'failed', 'inactive'].includes(values.ActiveState) || !/^[a-z-]{1,32}$/.test(values.SubState)
      || !/^(0|[1-9]\d*)$/.test(values.MainPID) || Number(values.MainPID) > 2147483647
      || !/^[0-3]$/.test(values.ExecMainCode) || !/^(0|[1-9]\d{0,2})$/.test(values.ExecMainStatus) || Number(values.ExecMainStatus) > 255
      || !/^[a-z-]{1,32}$/.test(values.Result)) throw new Error('Invalid native terminal properties');
    const exited = values.MainPID === '0' && values.ExecMainCode === '1';
    if (values.Result === 'timeout') return { exitCode: null, timedOut: true };
    if (exited && values.Result === 'success' && values.ExecMainStatus === '0'
      && values.ActiveState === 'active' && values.SubState === 'exited') return { exitCode: 0, timedOut: false };
    if (exited && values.Result === 'exit-code' && values.ActiveState === 'failed') return { exitCode: Number(values.ExecMainStatus), timedOut: false };
    if (values.ActiveState === 'failed' && values.MainPID === '0') return { exitCode: null, timedOut: false };
    await deps.sleep(250);
  }
  return { exitCode: null, timedOut: true };
}

const defaults = { execFile, mkdir, chmod, chown, open, rename: (from, to) => import('node:fs/promises').then(fs => fs.rename(from, to)),
  now: () => Date.now(), sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  capture: captureNativeIdentity, observe: observeNativeIdentity, loadContext: loadNativeContext,
  transferWorkspace, copySeed, createJail, launch, pollUnit, writeReceipt, lstat, opendir, realpath,
  async verifyJobVolumes(context, root, cache, io = defaults) { await checkDirectory(root, context.account.uid, io); await checkDirectory(cache, context.account.uid, io); },
  async releaseGate(gate, value, io = defaults) { return writeAtomicGate(gate, value, io); },
  async readReceipt(context, phase) {
    const file = path.join(NATIVE_PATHS.controlRoot, context.runId, `receipt-${phase}.json`);
    let current = path.parse(file).root;
    for (const part of file.slice(current.length).split(path.sep).filter(Boolean)) {
      current = path.join(current, part); const item = await lstat(current);
      if (item.isSymbolicLink() || item.uid !== 0 || (item.mode & 0o022) !== 0 || await realpath(current) !== current) return null;
    }
    const before = await lstat(file);
    if (!before.isFile() || before.nlink !== 1 || before.size > 8192) return null;
    const handle = await open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.uid !== 0 || stat.nlink !== 1 || stat.dev !== before.dev || stat.ino !== before.ino || stat.size !== before.size) return null;
      const bytes = Buffer.alloc(8193); let total = 0;
      while (total < bytes.length) { const { bytesRead } = await handle.read(bytes, total, bytes.length - total, total); if (!bytesRead) break; total += bytesRead; }
      const after = await handle.stat(); const currentStat = await lstat(file);
      if (total > 8192 || after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs
        || currentStat.dev !== before.dev || currentStat.ino !== before.ino || currentStat.size !== before.size || currentStat.mtimeMs !== before.mtimeMs || currentStat.ctimeMs !== before.ctimeMs) return null;
      return JSON.parse(bytes.subarray(0, total).toString('utf8'));
    }
    finally { await handle.close(); }
  },
};

/** Creates the real native adapter only for an unforgeable loader-issued context. */
export function createNativeAdapter(context, overrides) {
  assertNativeContext(context);
  const deps = { ...defaults, ...overrides };
  const preflight = async () => context.blockers.length
    ? { ready: false, reason: context.blockers.join(', ') }
    : { ready: true, reason: null };
  return Object.freeze({
    preflight,
    async execute({ phase, request, root, requestPath, onIdentity } = {}) {
      const state = await preflight();
      if (!state.ready) throw new Error(state.reason);
      if (!['prepare', 'test'].includes(phase) || request.runId !== context.runId || request.sha !== context.request.sha
        || request.profile !== context.request.profile || root !== path.join(NATIVE_PATHS.workspaceRoot, context.runId)
        || requestPath !== path.join(NATIVE_PATHS.controlRoot, context.runId, 'request.json') || typeof onIdentity !== 'function') throw new Error('NATIVE_EXECUTION_INPUT_INVALID');
      const fresh = await deps.loadContext({ runId: context.runId });
      assertNativeContext(fresh);
      if (fresh.blockers.length || fresh.digest !== context.digest) throw new Error('NATIVE_CONTEXT_CHANGED');
      const cache = path.join(NATIVE_PATHS.cacheRoot, context.runId);
      if (phase === 'prepare') {
        await deps.transferWorkspace(context, root, deps);
        await deps.copySeed(context, deps, cache);
      } else {
        await deps.verifyJobVolumes(context, root, cache, deps);
      }
      const { jail, gate } = await deps.createJail(context, phase, deps);
      buildNativeCommand({ request, phase });
      try { await deps.launch(deps, request, phase); }
      catch (error) { if (error?.code === 'ETIMEDOUT') return { exitCode: null, timedOut: true }; throw error; }
      let receipt = null;
      const identityDeadline = deps.now() + 30_000;
      while (deps.now() < identityDeadline && !receipt) {
        receipt = await deps.capture({ request, phase });
        if (!receipt) await deps.sleep(100);
      }
      const identity = receipt?.identity;
      if (!receipt || Object.keys(receipt).length !== 4 || receipt.schemaVersion !== 1
        || Object.keys(identity ?? {}).length !== 7 || identity.runId !== request.runId || identity.sha !== request.sha
        || identity.unit !== `portfolio-qa-${request.runId}-${phase}.service` || identity.cgroup !== `/portfolio.slice/portfolio-qa.slice/${identity.unit}`
        || !UUID.test(identity.bootId ?? '') || !Number.isSafeInteger(identity.pid) || identity.pid < 1
        || typeof identity.processStartTime !== 'string' || !/^[1-9]\d*$/.test(identity.processStartTime)
        || !/^[a-f0-9]{32}$/i.test(receipt.invocationId ?? '') || !/^[1-9]\d*$/.test(receipt.execStartMonotonic ?? '')) return { exitCode: null, timedOut: true };
      await deps.writeReceipt(context, phase, receipt, deps);
      await onIdentity(receipt.identity);
      await deps.releaseGate(gate, { schemaVersion: 1, runId: request.runId, sha: request.sha, phase }, deps);
      return await deps.pollUnit(deps, request, phase);
    },
    async observe({ request, identity } = {}) {
      const phase = identity?.unit === `portfolio-qa-${request?.runId}-prepare.service` ? 'prepare' : 'test';
      const receipt = await deps.readReceipt(context, phase);
      if (!receipt) return null;
      return deps.observe({ request, identity, receipt });
    },
  });
}
