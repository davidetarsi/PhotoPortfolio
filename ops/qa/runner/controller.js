import { randomBytes } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { chmod, lstat, mkdir, open, realpath, rename } from 'node:fs/promises';
import path from 'node:path';
import { validateRequest, createManifest } from '../../../scripts/qa/pipeline/manifest.js';
import { validateRunManifest } from '../agent/manifest.js';
import { recoverRun } from '../recover.js';
import { prepareJob } from '../prepare-job.js';
import { writeReport } from '../../../scripts/qa/pipeline/report.js';
import { acquireRunLock } from './lock.js';
import { sealResults } from './seal-results.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const IDENTITY_KEYS = ['runId', 'sha', 'unit', 'cgroup', 'bootId', 'pid', 'processStartTime'];
const EXIT_STATUS = new Map([[0, 'PASS'], [1, 'FAIL'], [2, 'BLOCKED'], [3, 'UNVERIFIED'], [4, 'CANCELLED']]);
const exact = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function validateOwnRequest(request) {
  if (!exact(request, ['schemaVersion', 'runId', 'sha', 'profile']) || request.schemaVersion !== 1
    || typeof request.runId !== 'string' || !UUID.test(request.runId) || typeof request.sha !== 'string' || !SHA.test(request.sha)
    || typeof request.profile !== 'string' || !['core', 'extended'].includes(request.profile)) throw new TypeError('Invalid controller request');
}
async function trustedRoot(root, label) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || path.resolve(root) !== root) throw new TypeError(`Invalid ${label}`);
  const info = await lstat(root);
  const uid = process.geteuid?.() ?? process.getuid?.();
  if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== uid || (info.mode & 0o022) !== 0 || await realpath(root) !== root) throw new TypeError(`Unsafe ${label}`);
  return root;
}
function overlap(a, b) { return a === b || a.startsWith(`${b}${path.sep}`) || b.startsWith(`${a}${path.sep}`); }
async function protectedJson(file, value, mode = 0o600) {
  const handle = await open(file, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, mode);
  try { await handle.writeFile(`${JSON.stringify(value, null, 2)}\n`); await handle.chmod(mode); } finally { await handle.close(); }
}
async function atomicJson(file, value) {
  const temp = `${file}.${randomBytes(8).toString('hex')}.tmp`;
  const handle = await open(temp, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, 0o600);
  try { await handle.writeFile(`${JSON.stringify(value, null, 2)}\n`); await handle.chmod(0o600); } finally { await handle.close(); }
  await rename(temp, file);
}
function identityValid(identity, request) {
  return exact(identity, IDENTITY_KEYS) && identity.runId === request.runId && identity.sha === request.sha
    && typeof identity.unit === 'string' && identity.unit.length > 0 && typeof identity.cgroup === 'string' && identity.cgroup.length > 0
    && typeof identity.bootId === 'string' && identity.bootId.length > 0 && Number.isSafeInteger(identity.pid) && identity.pid > 0
    && (typeof identity.processStartTime === 'string' || Number.isSafeInteger(identity.processStartTime));
}
function sameIdentity(left, right) { return IDENTITY_KEYS.every(key => String(left?.[key]) === String(right?.[key])); }
function versionsValid(versions) {
  return exact(versions, ['node', 'playwright', 'wrangler', 'os', 'arch']) && Object.values(versions).every(value => typeof value === 'string' && value.length > 0);
}
function phaseNote(phase, exitCode, error) {
  const reason = phase === 'prepare'
    ? `Preparation failed (exit ${Number.isInteger(exitCode) ? exitCode : 'unknown'}); no test suites executed`
    : `Test phase could not be verified (exit ${Number.isInteger(exitCode) ? exitCode : 'unknown'})`;
  return error ? `${reason}; adapter error` : reason;
}
async function publishControllerManifest({ runsRoot, manifest }) {
  const target = path.join(runsRoot, manifest.runId);
  await mkdir(target, { mode: 0o700 });
  await chmod(target, 0o700);
  try { return await writeReport({ manifest, outDir: target }); }
  catch (error) { throw error; }
}
function ambiguousRecovery(manifest, now, gate) {
  const recovered = recoverRun({ manifest, unitState: null, now });
  recovered.gates.push(gate);
  validateRunManifest(recovered);
  return recovered;
}
function confirmedDead(initial, unitState, expectedIdentity, request, now) {
  if (!unitState || !identityValid(expectedIdentity, request) || !sameIdentity(unitState.expected, expectedIdentity) || !sameIdentity(unitState.observed, expectedIdentity)) return false;
  const recovered = recoverRun({ manifest: initial, unitState, now });
  return unitState.state === 'dead' && recovered.status === 'CANCELLED' && recovered.interrupted === true;
}

async function readJobManifest(jobOutDir, root) {
  const maxBytes = 1024 * 1024;
  const dir = await lstat(jobOutDir);
  if (!dir.isDirectory() || dir.isSymbolicLink() || await realpath(jobOutDir) !== jobOutDir || path.dirname(jobOutDir) !== root) throw new TypeError('Unsafe job output directory');
  const file = path.join(jobOutDir, 'manifest.json');
  const before = await lstat(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > maxBytes || await realpath(file) !== file) throw new TypeError('Unsafe or oversized job manifest');
  const handle = await open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.nlink !== 1 || opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size) throw new TypeError('Job manifest changed before read');
    const bytes = Buffer.alloc(maxBytes + 1);
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    const after = await handle.stat();
    const current = await lstat(file);
    if (bytesRead > maxBytes || after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs
      || current.dev !== before.dev || current.ino !== before.ino || current.size !== before.size || current.mtimeMs !== before.mtimeMs || current.ctimeMs !== before.ctimeMs) throw new TypeError('Job manifest changed or exceeded size limit');
    return JSON.parse(bytes.subarray(0, bytesRead).toString('utf8'));
  } finally { await handle.close(); }
}

/** Controller-only serial lifecycle. The adapter is trusted outer-controller code, never request data. */
export async function coordinateRun({ request, policy, paths, versions, adapter, now = () => new Date() } = {}) {
  validateOwnRequest(request);
  if (!exact(paths, ['sourceRoot', 'workspaceRoot', 'controlRoot', 'runsRoot']) || !versionsValid(versions)
    || !adapter || typeof adapter.preflight !== 'function' || typeof adapter.execute !== 'function' || typeof adapter.observe !== 'function'
    || typeof now !== 'function') throw new TypeError('Invalid controller dependencies');
  const checkedPaths = {};
  for (const [key, value] of Object.entries(paths)) checkedPaths[key] = await trustedRoot(value, key);
  const entries = Object.entries(checkedPaths);
  for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) if (overlap(entries[i][1], entries[j][1])) throw new TypeError('Controller roots overlap');
  if (!exact(policy, ['sourceRoot', 'workspaceRoot', 'approvedShas', 'profiles'])
    || policy.sourceRoot !== checkedPaths.sourceRoot || policy.workspaceRoot !== checkedPaths.workspaceRoot
    || !Array.isArray(policy.approvedShas)) throw new TypeError('Invalid controller policy');
  if (!Array.isArray(policy.profiles) || !policy.profiles.every(value => ['core', 'extended'].includes(value))) throw new TypeError('Invalid controller policy profiles');
  const normalized = validateRequest(request, { approvedShas: policy.approvedShas, profiles: policy.profiles });
  const preflight = await adapter.preflight({ request: normalized });
  if (!exact(preflight, ['ready', 'reason']) || typeof preflight.ready !== 'boolean'
    || !(preflight.reason === null || (typeof preflight.reason === 'string' && preflight.reason.trim()))) throw new TypeError('Invalid adapter preflight');
  if (!preflight.ready) return { status: 'BLOCKED', manifest: null, reportPath: null, lockRetained: false, reason: preflight.reason };
  if (preflight.reason !== null) throw new TypeError('Contradictory ready preflight');

  let lock = await acquireRunLock({ controlRoot: checkedPaths.controlRoot, request: normalized });
  let lockRetained = false;
  let allocated = false;
  let phaseLaunched = false;
  const nowDate = now();
  if (!(nowDate instanceof Date) || !Number.isFinite(nowDate.getTime())) { await lock.release(); throw new TypeError('Invalid controller clock'); }
  const stamp = nowDate.toISOString();
  const initial = createManifest({ request: normalized, versions, startedAt: stamp });
  const controlRun = path.join(checkedPaths.controlRoot, normalized.runId);
  const finalRun = path.join(checkedPaths.runsRoot, normalized.runId);
  try {
    try { await lstat(finalRun); throw new Error('Final run already exists'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await mkdir(controlRun, { mode: 0o700 });
    await chmod(controlRun, 0o700);
    allocated = true;
    await protectedJson(path.join(controlRun, 'request.json'), normalized, 0o444);
    await protectedJson(path.join(controlRun, 'manifest.json'), initial);
    let activePhase = 'prepare';
    let expectedIdentity = null;
    const persistIdentity = async identity => {
      if (!identityValid(identity, normalized)) throw new TypeError('Adapter supplied an invalid unit identity');
      expectedIdentity = structuredClone(identity);
      await protectedJson(path.join(controlRun, `identity-${activePhase}.json`), expectedIdentity);
    };
    const writePhase = async state => atomicJson(path.join(controlRun, 'phase-state.json'), state);
    const getUnitState = async () => expectedIdentity ? await adapter.observe({ request: normalized, identity: structuredClone(expectedIdentity) }) : null;
    const recoverPhase = async ({ phase, exitCode, error, timedOut = false, observed } = {}) => {
      await writePhase({ phase, state: 'FAILED', exitCode: Number.isInteger(exitCode) ? exitCode : null, timedOut: timedOut === true, reason: phaseNote(phase, exitCode, error) });
      const state = observed ?? await getUnitState().catch(() => null);
      const confirmed = identityValid(expectedIdentity, normalized) && sameIdentity(state?.expected, expectedIdentity)
        && sameIdentity(state?.observed, expectedIdentity) && confirmedDead(initial, state, expectedIdentity, normalized, now());
      if (!confirmed) {
        lockRetained = phaseLaunched;
        const manifest = ambiguousRecovery(initial, now(), `${phaseNote(phase, exitCode, error)}; recovery identity was not confirmed dead`);
        const report = await publishControllerManifest({ runsRoot: checkedPaths.runsRoot, manifest });
        return { status: manifest.status, manifest, reportPath: report.reportPath, lockRetained };
      }
      phaseLaunched = false;
      lockRetained = false;
      const cancelled = recoverRun({ manifest: initial, unitState: state, now: now() });
      cancelled.gates.push(phaseNote(phase, exitCode, error));
      validateRunManifest(cancelled);
      const report = await publishControllerManifest({ runsRoot: checkedPaths.runsRoot, manifest: cancelled });
      return { status: cancelled.status, manifest: cancelled, reportPath: report.reportPath, lockRetained: false };
    };

    let prepared;
    try { prepared = await prepareJob({ request: normalized, sourceRoot: checkedPaths.sourceRoot, workspaceRoot: checkedPaths.workspaceRoot, policy }); }
    catch (error) { return await recoverPhase({ phase: 'prepare', error }); }
    activePhase = 'prepare'; expectedIdentity = null;
    let result;
    try { phaseLaunched = true; lockRetained = true; result = await adapter.execute({ phase: 'prepare', request: normalized, root: prepared.root, requestPath: path.join(controlRun, 'request.json'), onIdentity: persistIdentity }); }
    catch (error) { return await recoverPhase({ phase: 'prepare', error }); }
    let observed = await getUnitState().catch(() => null);
    if (result?.timedOut || result?.exitCode !== 0) return await recoverPhase({ phase: 'prepare', exitCode: result?.exitCode, error: result?.timedOut, timedOut: result?.timedOut === true, observed });
    if (!identityValid(expectedIdentity, normalized) || !confirmedDead(initial, observed, expectedIdentity, normalized, now())) {
      const manifest = ambiguousRecovery(initial, now(), 'Preparation phase completion lacks fresh matching dead-unit evidence');
      const report = await publishControllerManifest({ runsRoot: checkedPaths.runsRoot, manifest });
      lockRetained = true;
      return { status: manifest.status, manifest, reportPath: report.reportPath, lockRetained };
    }
    phaseLaunched = false; lockRetained = false;

    activePhase = 'test'; expectedIdentity = null;
    const jobOutDir = path.join(prepared.root, '.qa-results');
    try { await lstat(jobOutDir); throw new Error('Test output directory already exists'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    try { phaseLaunched = true; lockRetained = true; result = await adapter.execute({ phase: 'test', request: normalized, root: prepared.root, requestPath: path.join(controlRun, 'request.json'), onIdentity: persistIdentity }); }
    catch (error) { return await recoverPhase({ phase: 'test', error }); }
    observed = await getUnitState().catch(() => null);
    if (!identityValid(expectedIdentity, normalized) || !confirmedDead(initial, observed, expectedIdentity, normalized, now())) {
      const manifest = ambiguousRecovery(initial, now(), 'Test phase completion lacks fresh matching dead-unit evidence');
      const report = await publishControllerManifest({ runsRoot: checkedPaths.runsRoot, manifest });
      lockRetained = true;
      return { status: manifest.status, manifest, reportPath: report.reportPath, lockRetained };
    }
    phaseLaunched = false; lockRetained = false;
    if (result?.timedOut || !Number.isInteger(result?.exitCode) || !EXIT_STATUS.has(result.exitCode)) return await recoverPhase({ phase: 'test', exitCode: result?.exitCode, error: result?.timedOut, timedOut: result?.timedOut === true, observed });

    let terminal;
    try {
      terminal = await readJobManifest(jobOutDir, prepared.root);
      validateRunManifest(terminal);
      if (terminal.runId !== normalized.runId || terminal.sha !== normalized.sha || terminal.profile !== normalized.profile || terminal.status !== EXIT_STATUS.get(result.exitCode)) throw new TypeError('Test report identity or exit mapping mismatch');
    } catch (error) { return await recoverPhase({ phase: 'test', exitCode: result.exitCode, error, observed }); }
    try {
      const sealed = await sealResults({ request: normalized, manifest: terminal, jobOutDir, runsRoot: checkedPaths.runsRoot });
      const published = sealed.manifest;
      validateRunManifest(published);
      return { status: published.status, manifest: published, reportPath: sealed.reportPath, manifestPath: sealed.manifestPath, lockRetained: false };
    } catch (error) {
      const safe = structuredClone(terminal);
      safe.gates.push(`Artifact sealing failed: ${error.code ?? 'validation'}`);
      for (const suite of safe.suites) suite.artifacts = [];
      if (safe.status === 'PASS') safe.status = 'UNVERIFIED';
      validateRunManifest(safe);
      const report = await publishControllerManifest({ runsRoot: checkedPaths.runsRoot, manifest: safe });
      return { status: safe.status, manifest: safe, reportPath: report.reportPath, lockRetained: false };
    }
  } catch (error) {
    if (phaseLaunched) lockRetained = true;
    throw error;
  } finally {
    if (!lockRetained) await lock.release();
  }
}
