import { spawn } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import { access, chmod, copyFile, lstat, mkdir, open, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createManifest, finalizeManifest, recordSuite } from '../../../scripts/qa/pipeline/manifest.js';
import { normalizeUnitReport } from '../../../scripts/qa/pipeline/adapters.js';
import { collectSuiteArtifacts, suiteAdapter } from '../../../scripts/qa/pipeline/run.js';
import { suiteDescriptors } from '../../../scripts/qa/pipeline/suites.js';
import { runChild } from '../../../scripts/qa/pipeline/process.js';
import { writeReport } from '../../../scripts/qa/pipeline/report.js';

const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const FORBIDDEN_NAMES = new Set(['.git', 'node_modules', '.dev.vars', '.npmrc', 'wrangler.json', '.aws', '.ssh']);
const FORBIDDEN_CREDENTIAL = /(?:^|[._-])(?:credentials?|secrets?|id_rsa|id_ed25519|service[-_]?account)(?:[._-]|$)|\.(?:pem|p12|pfx|key)$/i;
const BLOCKED_SUITES = Object.freeze(['browser-chromium', 'browser-webkit', 'footer', 'readiness-contract']);
const OPTIONAL_SUITES = Object.freeze([{ id: 'visual', status: 'NOT_RUN' }, { id: 'worker', status: 'NOT_RUN' }]);
const MAX_JOB_MS = 20 * 60 * 1000;
const PROTECTED_PATHS = Object.freeze(['/home', '/root', '/srv/claude', '/data', '/run/docker.sock']);
const now = () => new Date().toISOString();

function validateIdentity(runId, sha) {
  if (typeof runId !== 'string' || !RUN_ID.test(runId)) throw new TypeError('Invalid pilot run ID');
  if (typeof sha !== 'string' || !SHA.test(sha)) throw new TypeError('Invalid pilot SHA');
}

function assertNonRoot(uid = process.getuid?.()) {
  if (!Number.isInteger(uid) || uid < 1) throw new Error('QA05 pilot CLI refuses uid0 or an invalid UID');
  return uid;
}

export function buildChildEnvironment(stateRoot) {
  if (typeof stateRoot !== 'string' || !path.isAbsolute(stateRoot) || path.resolve(stateRoot) !== stateRoot) throw new TypeError('State path must be absolute and canonical');
  return Object.freeze({
    PATH: '/runtime/bin:/usr/bin:/bin',
    HOME: path.join(stateRoot, 'home'),
    TMPDIR: path.join(stateRoot, 'tmp'),
    PUBLIC_SITE_ORIGIN: 'https://qa.invalid',
    ALLOW_PLACEHOLDER_CSP: '1',
    CI: '1',
  });
}

async function assertCanonicalDirectory(directory, { writable = false } = {}) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory) || path.resolve(directory) !== directory) throw new TypeError('Directory path must be absolute and canonical');
  const stat = await lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || await realpath(directory) !== directory) throw new Error(`Expected a canonical directory: ${directory}`);
  if (writable && !(stat.mode & 0o200)) throw new Error(`State directory is not writable: ${directory}`);
  return stat;
}

async function checkTree(sourceRoot, relative = '') {
  const directory = relative ? path.join(sourceRoot, relative) : sourceRoot;
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const itemRelative = relative ? path.join(relative, entry.name) : entry.name;
    const item = path.join(sourceRoot, itemRelative);
    const info = await lstat(item);
    if (info.isSymbolicLink()) throw new Error(`Snapshot contains a symlink: ${itemRelative}`);
    if (!info.isDirectory() && !info.isFile()) throw new Error(`Snapshot contains a special file: ${itemRelative}`);
    if ((info.mode & 0o022) || (info.uid !== 0 && (info.mode & 0o200))) throw new Error(`Snapshot source is not sealed read-only: ${itemRelative}`);
    const base = entry.name;
    const envFile = /^\.env(?:\..+)?$/i.test(base) && !/^\.env\.(?:example|sample|template)$/i.test(base);
    if (FORBIDDEN_NAMES.has(base) || envFile || FORBIDDEN_CREDENTIAL.test(base)) throw new Error(`Snapshot contains a forbidden file or directory: ${itemRelative}`);
    if (entry.isDirectory()) await checkTree(sourceRoot, itemRelative);
  }
}

export async function inspectSnapshot(inputRoot) {
  const rootStat = await assertCanonicalDirectory(inputRoot);
  if ((rootStat.mode & 0o022) || (rootStat.uid !== 0 && (rootStat.mode & 0o200))) throw new Error('Snapshot source root is not sealed read-only');
  await checkTree(inputRoot);
  for (const required of ['package.json', 'package-lock.json', 'wrangler.example.json']) {
    const stat = await lstat(path.join(inputRoot, required));
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Snapshot is missing a regular ${required}`);
  }
  return true;
}

async function copySnapshot(source, destination) {
  await mkdir(destination, { mode: 0o700 });
  async function copyDirectory(from, to) {
    for (const entry of await readdir(from, { withFileTypes: true })) {
      const src = path.join(from, entry.name);
      const dest = path.join(to, entry.name);
      const stat = await lstat(src);
      if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile())) throw new Error(`Snapshot changed during copy: ${entry.name}`);
      if (stat.isDirectory()) {
        await mkdir(dest, { mode: 0o700 });
        await copyDirectory(src, dest);
      } else {
        await copyFile(src, dest, fsConstants.COPYFILE_EXCL);
        await chmod(dest, (stat.mode & 0o777) | 0o600);
      }
    }
  }
  await copyDirectory(source, destination);
}

function placeholderWrangler(value) {
  if (Array.isArray(value)) return value.map(placeholderWrangler);
  if (!value || typeof value !== 'object') return value;
  const result = {};
  let bucketIndex = 0;
  for (const [key, item] of Object.entries(value)) {
    if (key === 'bucket_name') result[key] = `qa-placeholder-${String(value.binding ?? ++bucketIndex).toLowerCase()}`;
    else if (key === 'namespace_id') result[key] = '0';
    else if (key === 'ACCESS_TEAM_DOMAIN') result[key] = 'qa.invalid';
    else if (key === 'ACCESS_AUD') result[key] = 'qa-placeholder-aud';
    else if (key === 'R2_PUBLIC_URL') result[key] = 'https://images.qa.invalid';
    else if (key === 'TURNSTILE_SITEKEY') result[key] = 'qa-placeholder-sitekey';
    else result[key] = placeholderWrangler(item);
  }
  return result;
}

async function createPrivateDirectory(directory) {
  await mkdir(directory, { mode: 0o700 });
  await chmod(directory, 0o700);
}

async function assertPathAbsent(target) {
  try { await lstat(target); throw new Error(`Refusing to overwrite existing pilot state: ${path.basename(target)}`); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

async function npmConfig(stateRoot, name) {
  const configPath = path.join(stateRoot, name);
  const handle = await open(configPath, 'wx', 0o600);
  await handle.close();
  return configPath;
}

async function writeChildLog(file, result, closeObservation = null) {
  const body = [
    `exitCode=${Number.isInteger(result.exitCode) ? result.exitCode : 'null'}`,
    `timedOut=${Boolean(result.timedOut)}`,
    ...(closeObservation ? [
      `closeObserved=${Boolean(closeObservation.closeObserved)}`,
      `rawExitCode=${Number.isInteger(closeObservation.rawExitCode) ? closeObservation.rawExitCode : 'null'}`,
      `rawSignal=${typeof closeObservation.rawSignal === 'string' ? closeObservation.rawSignal : 'null'}`,
    ] : []),
    '', '--- stdout ---', String(result.stdout ?? ''), '', '--- stderr ---', String(result.stderr ?? ''), '',
  ].join('\n');
  await writeFile(file, body, { flag: 'wx', mode: 0o600 });
  await chmod(file, 0o600);
}

export function pilotSpawn(command, args, options, spawnImpl = spawn) {
  return spawnImpl(command, args, {
    ...options,
    shell: false,
    env: { ...options.env, PUBLIC_SITE_ORIGIN: 'https://qa.invalid', ALLOW_PLACEHOLDER_CSP: '1' },
  });
}

export async function preparePilot({ runId, sha, inputRoot = '/input', stateRoot = `/var/lib/portfolio-qa-pilot-${runId}`, runChildImpl = runChild, uid = process.getuid?.() } = {}) {
  validateIdentity(runId, sha);
  assertNonRoot(uid);
  await assertCanonicalDirectory(inputRoot);
  await assertCanonicalDirectory(stateRoot, { writable: true });
  await inspectSnapshot(inputRoot);
  const snapshotRoot = path.join(stateRoot, 'snapshot');
  await assertPathAbsent(path.join(stateRoot, 'pilot-prepare.log'));
  await assertPathAbsent(path.join(stateRoot, 'pilot-prepare.json'));
  try {
    await copySnapshot(inputRoot, snapshotRoot);
    const example = JSON.parse(await readFile(path.join(snapshotRoot, 'wrangler.example.json'), 'utf8'));
    await writeFile(path.join(snapshotRoot, 'wrangler.json'), `${JSON.stringify(placeholderWrangler(example), null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    const cacheRoot = path.join(stateRoot, 'npm-cache');
    const home = path.join(stateRoot, 'home');
    const tmp = path.join(stateRoot, 'tmp');
    await Promise.all([cacheRoot, home, tmp].map(createPrivateDirectory));
    const userConfig = await npmConfig(stateRoot, 'npm-userconfig');
    const globalConfig = await npmConfig(stateRoot, 'npm-globalconfig');
    const environment = buildChildEnvironment(stateRoot);
    const result = await runChildImpl({
      argv: ['/runtime/bin/node', '/runtime/lib/node_modules/npm/bin/npm-cli.js', 'ci', '--ignore-scripts', '--no-audit', '--no-fund', `--cache=${cacheRoot}`, `--userconfig=${userConfig}`, `--globalconfig=${globalConfig}`],
      cwd: snapshotRoot, env: environment, timeoutMs: 10 * 60 * 1000, spawnImpl: pilotSpawn,
    });
    await writeChildLog(path.join(stateRoot, 'pilot-prepare.log'), result);
    const status = result.timedOut ? 'BLOCKED' : result.exitCode === 0 ? 'PASS' : 'FAIL';
    const reason = status === 'PASS' ? null : result.timedOut ? 'npm ci exceeded preparation timeout' : `npm ci failed with exit ${result.exitCode}: ${result.stderr}`;
    const prepared = { schemaVersion: 1, runId, sha, status, preparedAt: now(), snapshot: 'snapshot', reason };
    await writeFile(path.join(stateRoot, 'pilot-prepare.json'), `${JSON.stringify(prepared, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    if (status !== 'PASS') throw Object.assign(new Error(reason), { pilotStatus: status });
    return prepared;
  } catch (error) { throw error; }
}

export async function probeIsolation(uid, protectedPaths = PROTECTED_PATHS, { lstatImpl = lstat, accessImpl = access } = {}) {
  const paths = {};
  const metadataVisible = {};
  for (const target of protectedPaths) {
    let info;
    try {
      info = await lstatImpl(target);
      metadataVisible[target] = true;
    } catch (error) {
      if (!['ENOENT', 'EACCES'].includes(error.code)) throw error;
      metadataVisible[target] = false;
    }
    if (info) {
      const anomalous = info.isSymbolicLink()
        || (target === '/run/docker.sock' ? !info.isSocket() : !info.isDirectory());
      if (anomalous) throw new Error(`Protected path has anomalous type: ${target}`);
    }
    let accessible = false;
    for (const mode of [fsConstants.R_OK, fsConstants.X_OK]) {
      try { await accessImpl(target, mode); accessible = true; }
      catch (error) { if (!['ENOENT', 'EACCES'].includes(error.code)) throw error; }
    }
    paths[target] = accessible;
  }
  return { uid, paths, metadataVisible, checkedAt: now(), method: 'lstat metadata + access(R_OK|X_OK)' };
}

const defaultIsolationProbe = probeIsolation;

function validateIsolation(observation, uid) {
  if (!observation || observation.uid !== uid || uid < 1 || !observation.paths
    || observation.method !== 'lstat metadata + access(R_OK|X_OK)' || !observation.metadataVisible
    || PROTECTED_PATHS.some(target => !Object.hasOwn(observation.paths, target) || observation.paths[target] !== false
      || typeof observation.metadataVisible[target] !== 'boolean')) {
    throw new Error('Isolation probe is incomplete, uid is root, or a protected host path is accessible');
  }
}

async function assertFreshOutput(directory) {
  try { await lstat(directory); throw new Error(`Pilot output already exists; refusing overwrite: ${directory}`); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  await mkdir(directory, { mode: 0o700 });
}

async function readPrepared(stateRoot, runId, sha) {
  const markerPath = path.join(stateRoot, 'pilot-prepare.json');
  const markerInfo = await lstat(markerPath);
  if (!markerInfo.isFile() || markerInfo.isSymbolicLink()) throw new Error('Prepared marker is not a regular state file');
  const marker = JSON.parse(await readFile(markerPath, 'utf8'));
  if (marker.runId !== runId || marker.sha !== sha || marker.status !== 'PASS') throw new Error('Prepared snapshot does not match requested run ID, SHA, or PASS state');
  const snapshotRoot = path.join(stateRoot, 'snapshot');
  await assertCanonicalDirectory(snapshotRoot);
  return snapshotRoot;
}

async function runOne(descriptor, { root, outDir, logDir, manifest, approvedSkips, deadline, runChildImpl }) {
  const startedAt = now();
  const timeoutMs = Math.max(1, Math.min(descriptor.timeoutMs, MAX_JOB_MS, deadline - Date.now()));
  const closeObservation = { closeObserved: false, rawExitCode: null, rawSignal: null };
  const result = await runChildImpl({
    argv: descriptor.argv, cwd: root, env: buildChildEnvironment(path.dirname(outDir)), timeoutMs, spawnImpl: pilotSpawn,
    onChildClose: close => {
      if (closeObservation.closeObserved) return;
      closeObservation.closeObserved = true;
      closeObservation.rawExitCode = Number.isInteger(close?.code) ? close.code : null;
      closeObservation.rawSignal = typeof close?.signal === 'string' ? close.signal : null;
    },
  });
  const logPath = path.join(logDir, `${descriptor.id}.log`);
  await writeChildLog(logPath, result, closeObservation);
  const finishedAt = now();
  let report = null;
  if (descriptor.reportPath) {
    try { report = JSON.parse(await readFile(descriptor.reportPath, 'utf8')); } catch { report = null; }
  }
  const artifacts = [...new Set([...(await collectSuiteArtifacts(descriptor, outDir)), path.relative(outDir, logPath).split(path.sep).join('/')])].sort();
  let outcome = suiteAdapter(descriptor, result, { startedAt, finishedAt }, report, artifacts);
  if (descriptor.id === 'unit') outcome = normalizeUnitReport({ id: descriptor.id, exitCode: result.exitCode, report, startedAt, finishedAt, artifacts }, { approvedSkips });
  if (result.timedOut) outcome = { ...outcome, status: 'UNVERIFIED', reason: `Suite timed out within the ${MAX_JOB_MS}ms pilot limit` };
  return recordSuite(manifest, outcome);
}

export async function runPilot({ runId, sha, inputRoot = '/input', stateRoot = `/var/lib/portfolio-qa-pilot-${runId}`, runChildImpl = runChild, uid = process.getuid?.(), isolationProbe = defaultIsolationProbe } = {}) {
  validateIdentity(runId, sha);
  assertNonRoot(uid);
  await inspectSnapshot(inputRoot);
  await assertCanonicalDirectory(stateRoot, { writable: true });
  const snapshotRoot = await readPrepared(stateRoot, runId, sha);
  const markerPath = path.join(stateRoot, 'pilot-run.lock');
  const lock = await open(markerPath, 'wx', 0o600);
  await lock.close();
  const outDir = path.join(stateRoot, 'qa');
  await assertFreshOutput(outDir);
  const logDir = path.join(outDir, 'logs');
  await createPrivateDirectory(logDir);
  const startedAt = now();
  const request = { schemaVersion: 1, runId, sha, profile: 'core' };
  const versions = {
    node: process.version,
    playwright: await packageVersion(snapshotRoot, 'playwright'),
    wrangler: await packageVersion(snapshotRoot, 'wrangler'),
    os: os.platform(), arch: os.arch(),
  };
  let manifest = createManifest({ request, versions, startedAt });
  let observation;
  try {
    observation = await isolationProbe(uid);
    validateIsolation(observation, uid);
  } catch (error) {
    const reason = `Isolation blocked before child execution: ${error.message}`;
    for (const id of manifest.requiredSuites) {
      const at = now();
      manifest = recordSuite(manifest, { id, status: 'BLOCKED', exitCode: null, startedAt: at, finishedAt: at, durationMs: 0, artifacts: [], reason, stats: null });
    }
    manifest = finalizeManifest(manifest, { finishedAt: now() });
    await writeReport({ manifest, outDir });
    const pilotReport = {
      schemaVersion: 1, runId, sha, status: manifest.status, startedAt, finishedAt: manifest.finishedAt,
      isolation: observation ?? { uid, error: error.message }, childEnvironment: buildChildEnvironment(stateRoot),
      childEnvironmentSupplement: { PUBLIC_SITE_ORIGIN: 'https://qa.invalid', ALLOW_PLACEHOLDER_CSP: '1', source: 'fixed spawn wrapper after runChild allowlist' },
      suites: manifest.suites.map(({ id, status, exitCode, reason: suiteReason, stats }) => ({ id, status, exitCode, reason: suiteReason, stats })),
      optionalSuites: OPTIONAL_SUITES, gates: manifest.gates,
    };
    await writeFile(path.join(stateRoot, 'pilot-run.json'), `${JSON.stringify(pilotReport, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    return manifest;
  }
  const skipAllowlist = await readApprovedSkips(snapshotRoot);
  if (!skipAllowlist.available) manifest.gates.push('Skip allowlist unavailable');
  const descriptors = suiteDescriptors({ root: snapshotRoot, outDir }).filter(item => manifest.requiredSuites.includes(item.id));
  const deadline = Date.now() + MAX_JOB_MS;
  for (const descriptor of descriptors) {
    if (BLOCKED_SUITES.includes(descriptor.id)) {
      const at = now();
      manifest = recordSuite(manifest, { id: descriptor.id, status: 'BLOCKED', exitCode: null, startedAt: at, finishedAt: at, durationMs: 0, artifacts: [], reason: 'Browser runtime is not provisioned in this temporary pilot', stats: null });
      continue;
    }
    if (!['unit', 'build'].includes(descriptor.id)) continue;
    manifest = await runOne(descriptor, { root: snapshotRoot, outDir, logDir, manifest, approvedSkips: skipAllowlist.skips, deadline, runChildImpl });
  }
  manifest = finalizeManifest(manifest, { finishedAt: now() });
  await writeReport({ manifest, outDir });
  const pilotReport = {
    schemaVersion: 1,
    runId,
    sha,
    status: manifest.status,
    startedAt,
    finishedAt: manifest.finishedAt,
    isolation: observation,
    childEnvironment: buildChildEnvironment(stateRoot),
    childEnvironmentSupplement: { PUBLIC_SITE_ORIGIN: 'https://qa.invalid', ALLOW_PLACEHOLDER_CSP: '1', source: 'fixed spawn wrapper after runChild allowlist' },
    suites: manifest.suites.map(({ id, status, exitCode, reason, stats }) => ({ id, status, exitCode, reason, stats })),
    optionalSuites: OPTIONAL_SUITES,
    gates: manifest.gates,
  };
  await writeFile(path.join(stateRoot, 'pilot-run.json'), `${JSON.stringify(pilotReport, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  return manifest;
}

async function packageVersion(root, name) {
  try { return JSON.parse(await readFile(path.join(root, 'node_modules', name, 'package.json'), 'utf8')).version; }
  catch { return 'unavailable'; }
}

async function readApprovedSkips(root) {
  try {
    const parsed = JSON.parse(await readFile(path.join(root, 'config/qa/approved-skips.json'), 'utf8'));
    return Array.isArray(parsed.skips) ? { skips: parsed.skips, available: true } : { skips: [], available: false };
  } catch { return { skips: [], available: false }; }
}

export async function writePrivateCliDiagnostic(runId, mode, error, { stateRoot = `/var/lib/portfolio-qa-pilot-${runId}` } = {}) {
  if (typeof runId !== 'string' || !RUN_ID.test(runId) || !['prepare', 'run'].includes(mode)) return null;
  const target = path.join(stateRoot, `pilot-cli-${mode}-error.log`);
  try {
    await assertCanonicalDirectory(stateRoot, { writable: true });
    const handle = await open(target, 'wx', 0o600);
    try { await handle.writeFile(`${error?.stack ?? error?.message ?? 'Unknown pilot error'}\n`); }
    finally { await handle.close(); }
    await chmod(target, 0o600);
    return path.basename(target);
  } catch { return null; }
}

export function parseArgs(argv) {
  if (!Array.isArray(argv) || argv.some(value => typeof value !== 'string')) throw new TypeError('CLI arguments must be strings');
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!['--mode', '--run-id', '--sha'].includes(key) || parsed[key]) throw new TypeError(`Invalid or duplicate argument: ${key}`);
    const value = argv[index + 1];
    if (typeof value !== 'string' || value.startsWith('--')) throw new TypeError(`Missing value for ${key}`);
    parsed[key] = value;
    index += 1;
  }
  if (Object.keys(parsed).length !== 3) throw new TypeError('CLI requires --mode, --run-id, and --sha');
  const result = { mode: parsed['--mode'], runId: parsed['--run-id'], sha: parsed['--sha'] };
  if (!['prepare', 'run'].includes(result.mode)) throw new TypeError('Invalid pilot mode');
  validateIdentity(result.runId, result.sha);
  return result;
}

async function cli(argv = process.argv.slice(2)) {
  let request;
  try {
    request = parseArgs(argv);
    assertNonRoot();
  } catch {
    process.stderr.write('Invalid or privileged QA05 pilot invocation\n');
    process.exitCode = 3;
    return;
  }
  try {
    const result = request.mode === 'prepare' ? await preparePilot(request) : await runPilot(request);
    const status = result.status;
    process.stdout.write(`${JSON.stringify({ status, runId: request.runId, sha: request.sha })}\n`);
    process.exitCode = status === 'PASS' ? 0 : status === 'FAIL' ? 1 : status === 'BLOCKED' ? 2 : 3;
  } catch (error) {
    const log = await writePrivateCliDiagnostic(request.runId, request.mode, error);
    process.stderr.write(`QA05 pilot ${request.mode} failed${log ? `; private diagnostic: ${log}` : ''}\n`);
    process.exitCode = error.pilotStatus === 'BLOCKED' ? 2 : error.pilotStatus === 'FAIL' ? 1 : 3;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  cli().catch(() => { process.stderr.write('QA05 pilot failed\n'); process.exitCode = 3; });
}
