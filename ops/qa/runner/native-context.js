import { createHash } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { lstat, open, realpath, opendir } from 'node:fs/promises';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { evaluateReadiness } from '../readiness.js';
import { validOperationalApproval } from '../admin/approval.js';
import { validateRequest } from '../../../scripts/qa/pipeline/manifest.js';
import { buildNativeCommand } from './native-command.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[a-f0-9]{40}$/;
const HASH = /^[a-f0-9]{64}$/;
const MAX_JSON = 64 * 1024;
const nativeContexts = new WeakSet();
export const NATIVE_PATHS = Object.freeze({
  policy: '/etc/portfolio-qa/runner-policy.json', activation: '/etc/portfolio-qa/runner-activation.json',
  readiness: '/etc/portfolio-qa/runner-readiness.json', runtime: '/etc/portfolio-qa/runner-runtime.json',
  cacheProvenance: '/var/cache/portfolio-qa/seed-provenance.json', seed: '/var/cache/portfolio-qa/seed',
  requests: '/var/lib/portfolio-qa/requests', sourceRoot: '/srv/portfolio-qa/source', workspaceRoot: '/srv/portfolio-qa/workspaces',
  controlRoot: '/var/lib/portfolio-qa/control', runsRoot: '/var/lib/portfolio-qa/runs', jailsRoot: '/var/lib/portfolio-qa/jails',
  cacheRoot: '/var/cache/portfolio-qa', controllerRoot: '/opt/portfolio-qa/controller', runtimeRoot: '/opt/portfolio-qa/runtime',
  node: '/opt/portfolio-qa/runtime/bin/node', npm: '/opt/portfolio-qa/runtime/lib/node_modules/npm/bin/npm-cli.js',
});

const execFile = promisify(execFileCallback);
const exact = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
const sha256 = value => createHash('sha256').update(value).digest('hex');
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export function buildNativePlanDigest({ request, policy, runtime, cacheProvenance } = {}) {
  if (!exact(request, ['schemaVersion', 'runId', 'sha', 'profile']) || request.schemaVersion !== 1
    || !UUID.test(request.runId ?? '') || !SHA.test(request.sha ?? '') || !['core', 'extended'].includes(request.profile)
    || !validPolicy(policy) || !validRuntime(runtime) || !validCacheProvenance(cacheProvenance)) throw new TypeError('Invalid native plan digest inputs');
  const prepareArgv = [...buildNativeCommand({ request, phase: 'prepare' })];
  const testArgv = [...buildNativeCommand({ request, phase: 'test' })];
  return sha256(stable({ schemaVersion: 1, request, policy, runtime, cacheProvenance, commands: [prepareArgv, testArgv] }));
}

function validPolicy(value) {
  return exact(value, ['sourceRoot', 'workspaceRoot', 'approvedShas', 'profiles'])
    && value.sourceRoot === NATIVE_PATHS.sourceRoot && value.workspaceRoot === NATIVE_PATHS.workspaceRoot
    && Array.isArray(value.approvedShas) && value.approvedShas.length > 0 && value.approvedShas.every(sha => SHA.test(sha))
    && Array.isArray(value.profiles) && value.profiles.length > 0 && value.profiles.every(profile => ['core', 'extended'].includes(profile));
}
function validRuntime(value) {
  return exact(value, ['schemaVersion', 'node', 'npm', 'versions']) && value.schemaVersion === 1
    && exact(value.node, ['version', 'sha256']) && value.node.version === '24.21.0' && HASH.test(value.node.sha256 ?? '')
    && exact(value.npm, ['sha256']) && HASH.test(value.npm.sha256 ?? '')
    && exact(value.versions, ['node', 'playwright', 'wrangler', 'os', 'arch'])
    && Object.values(value.versions).every(item => typeof item === 'string' && item.length > 0);
}
function validCacheProvenance(value) {
  return exact(value, ['schemaVersion', 'lockSha256', 'treeSha256']) && value.schemaVersion === 1
    && HASH.test(value.lockSha256 ?? '') && HASH.test(value.treeSha256 ?? '');
}
function validActivation(value) {
  return exact(value, ['schemaVersion', 'runId', 'sha', 'profile', 'approvedBy', 'approvedAt', 'nativePlanDigest'])
    && value.schemaVersion === 1 && UUID.test(value.runId ?? '') && SHA.test(value.sha ?? '')
    && ['core', 'extended'].includes(value.profile) && typeof value.approvedBy === 'string' && value.approvedBy.trim()
    && typeof value.approvedAt === 'string' && Number.isFinite(Date.parse(value.approvedAt)) && HASH.test(value.nativePlanDigest ?? '');
}
function validReadinessPacket(value) {
  return exact(value, ['schemaVersion', 'checkedAt', 'approval', 'evidence', 'sourceArchiveSha256', 'registeredDestination'])
    && value.schemaVersion === 1 && typeof value.checkedAt === 'string' && Number.isFinite(Date.parse(value.checkedAt))
    && validOperationalApproval(value.approval) && exact(value.evidence,
      ['offsiteVerifiedAt', 'archiveSha256', 'recoveryConfirmed', 'maintenanceAccepted', 'postBootVerified'])
    && HASH.test(value.sourceArchiveSha256 ?? '') && exact(value.registeredDestination, ['id', 'backend'])
    && typeof value.registeredDestination.id === 'string' && ['s3', 'sftp'].includes(value.registeredDestination.backend);
}
function runtimeVersions(value) { return value.versions; }

async function readBoundedJson(file, expectedUid, fs = { lstat, open, realpath }) {
  let current = path.parse(file).root;
  for (const segment of file.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const item = await fs.lstat(current);
    if (item.isSymbolicLink() || item.uid !== expectedUid || (item.mode & 0o022) !== 0 || await fs.realpath(current) !== current) throw new Error('NATIVE_PATH_INVALID');
  }
  const before = await fs.lstat(file);
  if (!before.isFile() || before.isSymbolicLink() || before.uid !== expectedUid || before.nlink !== 1
    || before.size > MAX_JSON || (before.mode & 0o022) !== 0) throw new Error('NATIVE_FILE_INVALID');
  const handle = await fs.open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.uid !== expectedUid || opened.nlink !== 1 || opened.dev !== before.dev
      || opened.ino !== before.ino || opened.size !== before.size || opened.size > MAX_JSON) throw new Error('NATIVE_FILE_CHANGED');
    const chunks = [];
    let total = 0;
    for (;;) {
      const chunk = Buffer.alloc(Math.min(4096, MAX_JSON + 1 - total));
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, null);
      if (!bytesRead) break;
      total += bytesRead;
      if (total > MAX_JSON) throw new Error('NATIVE_FILE_OVERSIZED');
      chunks.push(chunk.subarray(0, bytesRead));
    }
    const after = await handle.stat(); const currentStat = await fs.lstat(file);
    if (after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size || after.mtimeMs !== before.mtimeMs
      || after.ctimeMs !== before.ctimeMs || currentStat.dev !== before.dev || currentStat.ino !== before.ino
      || currentStat.size !== before.size || currentStat.mtimeMs !== before.mtimeMs || currentStat.ctimeMs !== before.ctimeMs) throw new Error('NATIVE_FILE_CHANGED');
    return JSON.parse(Buffer.concat(chunks, total).toString('utf8'));
  } finally { await handle.close(); }
}

async function hashFile(file, deps, limit = 512 * 1024 * 1024) {
  await verifyAncestors(file, deps);
  const before = await deps.lstat(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > limit || before.uid !== 0 || (before.mode & 0o022) !== 0) throw new Error('NATIVE_FILE_INVALID');
  const handle = await deps.open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
  try {
    const opened = await handle.stat();
    if (opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size) throw new Error('NATIVE_FILE_CHANGED');
    const digest = createHash('sha256'); let total = 0;
    for (;;) {
      const chunk = Buffer.alloc(Math.min(64 * 1024, limit + 1 - total));
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, null);
      if (!bytesRead) break;
      total += bytesRead; if (total > limit) throw new Error('NATIVE_FILE_OVERSIZED'); digest.update(chunk.subarray(0, bytesRead));
    }
    const after = await handle.stat();
    if (after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs) throw new Error('NATIVE_FILE_CHANGED');
    return digest.digest('hex');
  } finally { await handle.close(); }
}

async function verifyAncestors(target, deps) {
  let current = path.parse(target).root;
  for (const segment of target.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const info = await deps.lstat(current);
    if (info.isSymbolicLink() || info.uid !== 0 || (info.mode & 0o022) !== 0 || await deps.realpath(current) !== current) throw new Error('NATIVE_PATH_INVALID');
  }
}

async function treeDigest(root, deps) {
  await verifyAncestors(root, deps);
  const pending = [{ dir: root, prefix: '', depth: 0 }]; const entries = []; let bytes = 0; let visited = 0;
  while (pending.length) {
    const { dir, prefix, depth } = pending.pop();
    if (depth > 128) throw new Error('NATIVE_CACHE_DEPTH_LIMIT');
    const listing = await deps.opendir(dir);
    for await (const item of listing) {
      if (++visited > 20_000) throw new Error('NATIVE_CACHE_ENTRY_LIMIT');
      const name = item.name; if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\')) throw new Error('NATIVE_CACHE_PATH_INVALID');
      const file = path.join(dir, name); const relative = prefix ? `${prefix}/${name}` : name; const info = await deps.lstat(file);
      if (info.isSymbolicLink() || info.uid !== 0 || (info.mode & 0o022) !== 0) throw new Error('NATIVE_CACHE_ENTRY_INVALID');
      if (info.isDirectory()) { pending.push({ dir: file, prefix: relative, depth: depth + 1 }); continue; }
      if (!info.isFile() || info.nlink !== 1) throw new Error('NATIVE_CACHE_ENTRY_INVALID');
      if (entries.length >= 10_000) throw new Error('NATIVE_CACHE_FILE_LIMIT');
      bytes += info.size; if (bytes > 512 * 1024 * 1024) throw new Error('NATIVE_CACHE_SIZE_LIMIT');
      entries.push({ path: relative, size: info.size, sha256: await hashFile(file, deps, 512 * 1024 * 1024) });
    }
  }
  if (entries.length === 0) throw new Error('NATIVE_CACHE_EMPTY');
  entries.sort((a, b) => a.path < b.path ? -1 : (a.path > b.path ? 1 : 0));
  return sha256(stable(entries));
}

async function sourceLockHash(sha, deps) {
  const { stdout } = await deps.execFile('/usr/bin/git', ['-c', 'protocol.allow=never', '-C', NATIVE_PATHS.sourceRoot, 'show', `${sha}:package-lock.json`], {
    encoding: 'buffer', timeout: 5000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, shell: false,
    env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0' },
  });
  return sha256(stdout);
}

const defaults = {
  platform: process.platform, uid: process.geteuid?.() ?? process.getuid?.(), now: () => new Date(),
  readProtectedJson(file) { return readBoundedJson(file, 0); },
  lstat, open, realpath, opendir,
  execFile(file, args, options) { return execFile(file, args, { ...options, shell: false }); },
  async account() {
    const { stdout: passwd } = await execFile('/usr/bin/getent', ['passwd', 'portfolio-qa'], { encoding: 'utf8', timeout: 2000, maxBuffer: 2048, windowsHide: true, shell: false, env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C' } });
    const fields = passwd.trim().split(':');
    if (fields.length !== 7 || fields[0] !== 'portfolio-qa' || !['/usr/sbin/nologin', '/sbin/nologin', '/usr/bin/nologin', '/bin/false'].includes(fields[6])) throw new Error('NATIVE_ACCOUNT_INVALID');
    const uid = Number(fields[2]); const gid = Number(fields[3]);
    const { stdout: groups } = await execFile('/usr/bin/id', ['-Gn', 'portfolio-qa'], { encoding: 'utf8', timeout: 2000, maxBuffer: 2048, windowsHide: true, shell: false, env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C' } });
    if (!Number.isSafeInteger(uid) || uid < 1 || !Number.isSafeInteger(gid) || gid < 1 || /(^|\s)(root|sudo|docker)(\s|$)/.test(groups.trim())) throw new Error('NATIVE_ACCOUNT_INVALID');
    return { uid, gid, groups: groups.trim().split(/\s+/) };
  },
};

function contextResult(fields) {
  const context = Object.freeze(fields);
  nativeContexts.add(context);
  return context;
}
export function assertNativeContext(context) {
  if (!context || !nativeContexts.has(context)) throw new TypeError('Untrusted native context');
}

/** Reads fixed, administrator-owned state only. Missing evidence is a blocked context, never implicit approval. */
export async function loadNativeContext(input, overrides) {
  if (!exact(input, ['runId']) || typeof input.runId !== 'string' || !UUID.test(input.runId)) throw new TypeError('Invalid native controller runId');
  const deps = { ...defaults, ...overrides };
  if (!overrides?.readProtectedJson) {
    const fs = overrides?.fs ?? { lstat: deps.lstat, open: deps.open, realpath: deps.realpath };
    deps.readProtectedJson = file => readBoundedJson(file, 0, fs);
  }
  const blockers = []; const reasons = [];
  if (deps.platform !== 'linux' || deps.uid !== 0) blockers.push('NATIVE_ROOT_LINUX_REQUIRED');
  let request = null; let policy = null; let activation = null; let readinessPacket = null; let runtime = null; let cacheProvenance = null;
  const requestFile = path.join(NATIVE_PATHS.requests, `${input.runId}.json`);
  const sources = [
    ['request', requestFile, value => exact(value, ['schemaVersion', 'runId', 'sha', 'profile']) && value.schemaVersion === 1 && value.runId === input.runId
      && SHA.test(value.sha ?? '') && ['core', 'extended'].includes(value.profile)],
    ['policy', NATIVE_PATHS.policy, validPolicy], ['activation', NATIVE_PATHS.activation, validActivation],
    ['readiness', NATIVE_PATHS.readiness, validReadinessPacket], ['runtime', NATIVE_PATHS.runtime, validRuntime],
    ['cache', NATIVE_PATHS.cacheProvenance, validCacheProvenance],
  ];
  const loaded = {};
  for (const [key, file, validator] of sources) {
    try {
      const value = await deps.readProtectedJson(file);
      if (!validator(value)) throw new Error(`NATIVE_${key.toUpperCase()}_SCHEMA_INVALID`);
      loaded[key] = value;
    } catch (error) { blockers.push(error?.code === 'ENOENT' || /missing/i.test(error?.message ?? '') ? 'NATIVE_ADMIN_INPUT_MISSING' : (error?.message?.startsWith('NATIVE_') ? error.message : 'NATIVE_PROTECTED_INPUT_INVALID')); }
  }
  request = loaded.request ?? null; policy = loaded.policy ?? null; activation = loaded.activation ?? null;
  readinessPacket = loaded.readiness ?? null; runtime = loaded.runtime ?? null; cacheProvenance = loaded.cache ?? null;
  if (request && policy) {
    try { request = validateRequest(request, { approvedShas: policy.approvedShas, profiles: policy.profiles }); }
    catch (error) { blockers.push(error.message.includes('profile') ? 'NATIVE_PROFILE_NOT_APPROVED' : 'NATIVE_REQUEST_NOT_APPROVED'); }
  }
  let account = null;
  try { account = await deps.account(); if (!account || !Number.isSafeInteger(account.uid) || account.uid < 1 || !Number.isSafeInteger(account.gid) || account.gid < 1
    || !Array.isArray(account.groups) || account.groups.some(group => ['root', 'sudo', 'docker'].includes(group))) throw new Error(); }
  catch { blockers.push('NATIVE_WORKER_ACCOUNT_INVALID'); }
  for (const directory of [NATIVE_PATHS.sourceRoot, NATIVE_PATHS.workspaceRoot, NATIVE_PATHS.controlRoot,
    NATIVE_PATHS.runsRoot, NATIVE_PATHS.jailsRoot, NATIVE_PATHS.cacheRoot, NATIVE_PATHS.controllerRoot, NATIVE_PATHS.runtimeRoot]) {
    try { await verifyAncestors(directory, deps); } catch { blockers.push('NATIVE_ROOT_PATH_INVALID'); }
  }
  let versions = runtime ? runtimeVersions(runtime) : { node: '', playwright: '', wrangler: '', os: '', arch: '' };
  let digest = null;
  if (request && policy && runtime && cacheProvenance) {
    try {
      const paths = [NATIVE_PATHS.node, NATIVE_PATHS.npm];
      const [nodeHash, npmHash] = await Promise.all(paths.map(file => hashFile(file, deps, 256 * 1024 * 1024)));
      if (nodeHash !== runtime.node.sha256 || npmHash !== runtime.npm.sha256) blockers.push('NATIVE_RUNTIME_PIN_MISMATCH');
      const lockSha256 = await sourceLockHash(request.sha, deps);
      if (lockSha256 !== cacheProvenance.lockSha256) blockers.push('NATIVE_CACHE_LOCK_MISMATCH');
      if (await treeDigest(NATIVE_PATHS.seed, deps) !== cacheProvenance.treeSha256) blockers.push('NATIVE_CACHE_TREE_MISMATCH');
      digest = buildNativePlanDigest({ request, policy, runtime, cacheProvenance });
    } catch (error) { blockers.push(error?.message?.startsWith('NATIVE_') ? error.message : 'NATIVE_RUNTIME_OR_CACHE_INVALID'); }
  }
  if (readinessPacket) {
    const now = deps.now(); const age = now instanceof Date ? now.getTime() - Date.parse(readinessPacket.checkedAt) : NaN;
    if (!Number.isFinite(age) || age < 0 || age > 5 * 60 * 1000) blockers.push('NATIVE_READINESS_STALE');
    const readiness = evaluateReadiness({ approval: readinessPacket.approval, evidence: readinessPacket.evidence, now,
      sourceArchiveSha256: readinessPacket.sourceArchiveSha256, registeredDestination: readinessPacket.registeredDestination, approvalSource: 'operator' });
    if (readiness.status !== 'PASS' || readiness.reasons.length) {
      blockers.push('NATIVE_QA04_NOT_PASS'); reasons.push(...readiness.reasons);
    }
  }
  if (activation && request && digest) {
    if (activation.runId !== request.runId || activation.sha !== request.sha || activation.profile !== request.profile) blockers.push('NATIVE_ACTIVATION_IDENTITY_MISMATCH');
    if (activation.nativePlanDigest !== digest) blockers.push('NATIVE_ACTIVATION_DIGEST_MISMATCH');
  }
  if (!request || !policy || !activation || !runtime || !cacheProvenance || !readinessPacket || !digest || !account) blockers.push('NATIVE_ACTIVATION_INCOMPLETE');
  return contextResult({ runId: input.runId, request: deepFreeze(request), policy: deepFreeze(policy), activation: deepFreeze(activation),
    readinessPacket: deepFreeze(readinessPacket), runtime: deepFreeze(runtime), versions: deepFreeze(versions),
    cacheProvenance: deepFreeze(cacheProvenance), account: deepFreeze(account), digest, blockers: Object.freeze([...new Set(blockers)]), reasons: Object.freeze(reasons),
    paths: Object.freeze({ sourceRoot: NATIVE_PATHS.sourceRoot, workspaceRoot: NATIVE_PATHS.workspaceRoot,
      controlRoot: NATIVE_PATHS.controlRoot, runsRoot: NATIVE_PATHS.runsRoot }), requestFile });
}
