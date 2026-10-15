import { createHash } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { access, chmod, lstat, mkdir, open, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { USERNS_BROWSER_EXE, USERNS_BROWSER_ROOT, USERNS_CHROMIUM_REVISION, USERNS_EXE_SHA256, USERNS_PLAYWRIGHT_VERSION, USERNS_PROFILE, renderUsernsProfile } from './apparmor-policy.js';
import { launchOptions } from '../../../scripts/qa/browser-launch.js';
import { normalizeBrowserReport } from '../../../scripts/qa/pipeline/adapters.js';
import { runChild } from '../../../scripts/qa/pipeline/process.js';
import { buildChildEnvironment, inspectSnapshot, pilotSpawn, preparePilot, probeIsolation } from './runner.js';
import { collectProcessRoles } from './process-roles.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const INVOCATION_ID = /^[0-9a-f]{32}$/i;
const MODES = ['prepare-chromium', 'canary-chromium', 'run-chromium', 'prepare-chromium-reuse', 'canary-chromium-userns', 'run-chromium-userns'];
const PROTECTED_PATHS = ['/home', '/root', '/srv/claude', '/data', '/run/docker.sock'];
const now = () => new Date().toISOString();
const statePath = runId => `/var/lib/portfolio-qa-pilot-${runId}`;

function identity({ runId, sha, uid = process.getuid?.() }) {
  if (typeof runId !== 'string' || !UUID.test(runId) || typeof sha !== 'string' || !SHA.test(sha)) throw new TypeError('Invalid Chromium pilot identity');
  if (!Number.isInteger(uid) || uid < 1) throw new Error('Chromium pilot refuses uid0 or an invalid UID');
}

export function parseChromiumArgs(argv) {
  if (!Array.isArray(argv) || argv.some(value => typeof value !== 'string')) throw new TypeError('CLI arguments must be strings');
  if (argv.length !== 6 || argv[0] !== '--mode' || argv[2] !== '--run-id' || argv[4] !== '--sha') throw new TypeError('Chromium CLI requires exactly --mode, --run-id, and --sha');
  const request = { mode: argv[1], runId: argv[3], sha: argv[5] };
  if (!MODES.includes(request.mode)) throw new TypeError('Invalid Chromium pilot mode');
  identity(request);
  return request;
}

function privateEnv(stateRoot, browsersRoot) {
  return Object.freeze({ ...buildChildEnvironment(stateRoot), PLAYWRIGHT_BROWSERS_PATH: browsersRoot, QA_BROWSER_CHANNEL: '' });
}

function setPrivatePlaywrightEnvironment(stateRoot, browsersRoot = '/browsers') {
  const values = { HOME: path.join(stateRoot, 'home'), TMPDIR: path.join(stateRoot, 'tmp'), PLAYWRIGHT_BROWSERS_PATH: browsersRoot, QA_BROWSER_CHANNEL: '' };
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  Object.assign(process.env, values);
  return () => { for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value; };
}

async function freshFile(file, contents) {
  const handle = await open(file, 'wx', 0o600);
  try { await handle.writeFile(contents); } finally { await handle.close(); }
  await chmod(file, 0o600);
}

async function writeLog(file, result) {
  await freshFile(file, [`exitCode=${result.exitCode ?? 'null'}`, `timedOut=${Boolean(result.timedOut)}`, '', result.stdout ?? '', result.stderr ?? ''].join('\n'));
}

async function browserManifest(snapshotRoot, runId, sha, status, reason = null) {
  const pw = path.join(snapshotRoot, 'node_modules/playwright/package.json');
  const core = path.join(snapshotRoot, 'node_modules/playwright-core/browsers.json');
  const pkg = JSON.parse(await readFile(pw, 'utf8'));
  const browsers = JSON.parse(await readFile(core, 'utf8'));
  const entries = Array.isArray(browsers.browsers) ? browsers.browsers.filter(item => typeof item.name === 'string' && item.name.startsWith('chromium')) : [];
  if (typeof pkg.version !== 'string' || !pkg.version || entries.length !== 2
    || entries.map(item => item.name).sort().join(',') !== 'chromium,chromium-headless-shell'
    || entries.some(item => typeof item.revision !== 'string' || !/^[0-9]+$/.test(item.revision) || typeof item.installByDefault !== 'boolean')) {
    throw new Error('Playwright Chromium version or exact browser revisions are missing or malformed');
  }
  const chromium = entries.map(({ name, revision, installByDefault }) => ({ name, revision, installByDefault }));
  return { schemaVersion: 1, runId, sha, status, preparedAt: now(), playwrightVersion: pkg.version, chromium, reason };
}

function resolveTestAdapters(testAdapters) {
  if (testAdapters === undefined) return { lstatImpl: lstat, accessImpl: access, readFileImpl: readFile, openImpl: open, readdirImpl: readdir, realpathImpl: realpath, loadChromium: url => import(url), runtimeRoot: USERNS_BROWSER_ROOT, sha256FileImpl: async file => createHash('sha256').update(await readFile(file)).digest('hex') };
  if (!testAdapters || typeof testAdapters !== 'object' || Array.isArray(testAdapters)
    || Object.keys(testAdapters).some(key => !['lstat', 'access', 'realpath', 'readFile', 'open', 'readdir', 'loadChromium', 'runtimeRoot', 'sha256File', 'wait', 'invocationId'].includes(key))) throw new TypeError('Invalid test adapter');
  const pick = (key, fallback) => testAdapters[key] === undefined ? fallback : typeof testAdapters[key] === 'function' ? testAdapters[key] : (() => { throw new TypeError(`Invalid test adapter: ${key}`); })();
  const runtimeRoot = testAdapters.runtimeRoot === undefined ? USERNS_BROWSER_ROOT : testAdapters.runtimeRoot;
  if (typeof runtimeRoot !== 'string' || !path.isAbsolute(runtimeRoot) || path.resolve(runtimeRoot) !== runtimeRoot) throw new TypeError('Invalid test runtime root');
  return { lstatImpl: pick('lstat', lstat), accessImpl: pick('access', access), realpathImpl: pick('realpath', realpath), readFileImpl: pick('readFile', readFile), openImpl: pick('open', open), readdirImpl: pick('readdir', readdir), loadChromium: pick('loadChromium', url => import(url)), runtimeRoot, sha256FileImpl: pick('sha256File', async file => createHash('sha256').update(await readFile(file)).digest('hex')) };
}

async function readRootOwnedChromiumJson(file, { openImpl = open, exactMode = false } = {}) {
  if (!Number.isInteger(fsConstants.O_NOFOLLOW)) throw new Error('Secure marker reads require O_NOFOLLOW');
  const handle = await openImpl(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw new Error(`Sealed marker is not a regular file: ${path.basename(file)}`);
    if (exactMode ? (info.mode & 0o777) !== 0o444 : (info.mode & 0o222) !== 0) throw new Error(`Sealed marker has invalid mode: ${path.basename(file)}`);
    if (info.uid !== 0) throw new Error(`Sealed marker is not root-owned: ${path.basename(file)}`);
    const value = JSON.parse(await handle.readFile('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Malformed marker file: ${path.basename(file)}`);
    return value;
  } finally { await handle.close(); }
}

export async function readSealedChromiumJson(file, options = {}) {
  return readRootOwnedChromiumJson(file, { ...options, exactMode: true });
}

async function readRegularJson(file, { lstatImpl, readFileImpl, openImpl }, { sealed = false, exactMode = false } = {}) {
  if (sealed || exactMode) return readRootOwnedChromiumJson(file, { openImpl, exactMode });
  const info = await lstatImpl(file);
  if (!info.isFile() || info.isSymbolicLink() || sealed && (info.uid !== 0 || (info.mode & 0o222))
    || exactMode && (info.uid !== 0 || (info.mode & 0o777) !== 0o444)) throw new Error(`Unsafe marker file: ${path.basename(file)}`);
  const value = JSON.parse(await readFileImpl(file, 'utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Malformed marker file: ${path.basename(file)}`);
  return value;
}

export async function prepareChromium({ runId, sha, inputRoot = '/input', stateRoot = statePath(runId), runChildImpl = runChild, uid = process.getuid?.() } = {}) {
  identity({ runId, sha, uid });
  const prepared = await preparePilot({ runId, sha, inputRoot, stateRoot, runChildImpl, uid });
  const root = path.join(stateRoot, 'snapshot');
  const browsers = path.join(stateRoot, 'browsers');
  const log = path.join(stateRoot, 'chromium-prepare.log');
  const marker = path.join(stateRoot, 'chromium-prepare.json');
  await mkdir(browsers, { mode: 0o700 });
  await mkdir(path.join(stateRoot, 'home'), { recursive: true, mode: 0o700 });
  await mkdir(path.join(stateRoot, 'tmp'), { recursive: true, mode: 0o700 });
  await freshFile(log, 'Chromium download started\n');
  try {
    const env = privateEnv(stateRoot, browsers);
    const result = await runChildImpl({
      argv: ['/runtime/bin/node', path.join(root, 'node_modules/playwright/cli.js'), 'install', 'chromium', '--no-remove', '--no-progress'],
      cwd: root, env, timeoutMs: 10 * 60 * 1000, spawnImpl: pilotSpawn,
    });
    const output = `exitCode=${result.exitCode ?? 'null'}\ntimedOut=${Boolean(result.timedOut)}\n${result.stdout ?? ''}\n${result.stderr ?? ''}`;
    await writeFile(log, output, { flag: 'w', mode: 0o600 }); await chmod(log, 0o600);
    const status = !result.timedOut && result.exitCode === 0 ? 'PASS' : 'BLOCKED';
    const manifest = await browserManifest(root, runId, sha, status, status === 'PASS' ? null : 'Playwright Chromium download failed or timed out');
    await freshFile(marker, `${JSON.stringify({ ...manifest, preparedPilot: prepared.status }, null, 2)}\n`);
    if (status !== 'PASS') throw Object.assign(new Error(manifest.reason), { pilotStatus: 'BLOCKED' });
    return manifest;
  } catch (error) {
    if (error.pilotStatus) throw error;
    const manifest = { schemaVersion: 1, runId, sha, status: 'BLOCKED', preparedAt: now(), reason: `download/bootstrap: ${error.message}` };
    await freshFile(marker, `${JSON.stringify(manifest, null, 2)}\n`).catch(() => {});
    throw Object.assign(error, { pilotStatus: 'BLOCKED' });
  }
}

async function verifyUsernsRuntime(snapshotRoot, runId, sha, { lstatImpl, realpathImpl, readdirImpl, readFileImpl, accessImpl, runtimeRoot, sha256FileImpl }) {
  const executable = path.join(runtimeRoot, path.relative(USERNS_BROWSER_ROOT, USERNS_BROWSER_EXE));
  const segments = runtimeRoot.split('/').filter(Boolean);
  let current = '';
  for (const segment of segments) {
    current += `/${segment}`;
    const info = await lstatImpl(current);
    if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== 0 || (info.mode & 0o022)
      || await realpathImpl(current) !== current) throw new Error('Pinned Chromium runtime path or ancestor is not root-owned, canonical, and readonly');
  }
  const digest = await checkTree(runtimeRoot, { lstatImpl, readdirImpl, realpathImpl, readFileImpl });
  const manifest = await browserManifest(snapshotRoot, runId, sha, 'PASS');
  if (manifest.playwrightVersion !== USERNS_PLAYWRIGHT_VERSION
    || manifest.chromium.length !== 2
    || manifest.chromium.some(item => item.revision !== USERNS_CHROMIUM_REVISION)
    || manifest.chromium.find(item => item.name === 'chromium')?.installByDefault !== true
    || manifest.chromium.find(item => item.name === 'chromium-headless-shell')?.installByDefault !== true) {
    throw new Error('Playwright snapshot does not match the pinned Chromium runtime revision');
  }
  await assertExecutables(runtimeRoot, manifest.chromium, { lstatImpl, accessImpl, realpathImpl });
  const executableInfo = await lstatImpl(executable);
  const executableHash = await sha256FileImpl(executable);
  if (!executableInfo.isFile() || executableInfo.isSymbolicLink() || executableInfo.uid !== 0
    || (executableInfo.mode & 0o222) || executableHash !== USERNS_EXE_SHA256) throw new Error('Pinned Chromium headless-shell executable hash or metadata does not match');
  return { ...manifest, chromium: manifest.chromium, runtimePath: runtimeRoot, runtimeDigest: digest, executableSha256: executableHash, inventorySource: 'snapshot playwright-core/browsers.json' };
}

export async function prepareChromiumReuse({ runId, sha, inputRoot = '/input', stateRoot = statePath(runId), runChildImpl = runChild, uid = process.getuid?.(), testAdapters } = {}) {
  identity({ runId, sha, uid });
  const prepared = await preparePilot({ runId, sha, inputRoot, stateRoot, runChildImpl, uid });
  const io = resolveTestAdapters(testAdapters);
  try {
    const inventory = await verifyUsernsRuntime(path.join(stateRoot, 'snapshot'), runId, sha, io);
    const manifest = { schemaVersion: 1, runId, sha, status: 'PASS', preparedAt: now(), playwrightVersion: inventory.playwrightVersion,
      chromium: inventory.chromium, runtimePath: inventory.runtimePath, runtimeDigest: inventory.runtimeDigest,
      executableSha256: inventory.executableSha256, inventorySource: inventory.inventorySource, preparedPilot: prepared.status };
    await freshFile(path.join(stateRoot, 'chromium-prepare.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    return manifest;
  } catch (error) {
    const manifest = { schemaVersion: 1, runId, sha, status: 'BLOCKED', preparedAt: now(), reason: error.message, preparedPilot: prepared.status };
    await freshFile(path.join(stateRoot, 'chromium-prepare.json'), `${JSON.stringify(manifest, null, 2)}\n`).catch(() => {});
    throw Object.assign(error, { pilotStatus: 'BLOCKED' });
  }
}

function usernsPolicySha256() { return createHash('sha256').update(renderUsernsProfile()).digest('hex'); }

function validateUsernsCanary(canary, { runId, sha, manifest }) {
  if (!canary || canary.status !== 'PASS' || canary.scope !== 'chromium-render-canary-only'
    || canary.runId !== runId || canary.sha !== sha || canary.treeDigest !== manifest.runtimeDigest
    || canary.executableSha256 !== USERNS_EXE_SHA256 || canary.expectedProfile !== USERNS_PROFILE
    || canary.expectedPolicySha256 !== usernsPolicySha256() || typeof canary.unitInvocationId !== 'string' || !INVOCATION_ID.test(canary.unitInvocationId)
    || canary.schemaVersion !== 1 || canary.engine !== 'chromium' || typeof canary.version !== 'string' || !canary.version
    || canary.runtimePath !== USERNS_BROWSER_ROOT
    || canary.title !== 'QA05 Chromium canary' || canary.heading !== 'Private browser sandbox'
    || canary.observationWindowMs !== 8000 || typeof canary.startedAt !== 'string' || typeof canary.finishedAt !== 'string'
    || !Number.isFinite(Date.parse(canary.startedAt)) || !Number.isFinite(Date.parse(canary.finishedAt))
    || new Date(Date.parse(canary.startedAt)).toISOString() !== canary.startedAt
    || new Date(Date.parse(canary.finishedAt)).toISOString() !== canary.finishedAt
    || Date.parse(canary.finishedAt) < Date.parse(canary.startedAt)) {
    throw new Error('A complete current rendering canary for this pinned runtime is required');
  }
  return canary;
}

export function validateChromiumUsernsEvidence(evidence, canary, { runId, sha }) {
  identity({ runId, sha, uid: 1 });
  validateUsernsCanary(canary, { runId, sha, manifest: { runtimeDigest: canary?.treeDigest } });
  const observedAt = typeof evidence?.observedAt === 'string' ? Date.parse(evidence.observedAt) : NaN;
  const start = Date.parse(canary.startedAt); const finish = Date.parse(canary.finishedAt);
  const expected = { schemaVersion: 1, runId, sha, treeDigest: canary.treeDigest,
    executableSha256: USERNS_EXE_SHA256, profile: USERNS_PROFILE, policySha256: usernsPolicySha256(),
    unitInvocationId: canary.unitInvocationId, browserProfileMatched: true, nodeProfileExcluded: true,
    rendererUsernsSeparated: true, rendererSeccomp: 2, rendererNoNewPrivs: 1,
    privateNetworkVerified: true, protectedPathsVerified: true, profileStillLoaded: true };
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)
    || Object.entries(expected).some(([key, value]) => evidence[key] !== value)
    || typeof evidence.treeDigest !== 'string' || !SHA256.test(evidence.treeDigest)
    || typeof evidence.executableSha256 !== 'string' || !SHA256.test(evidence.executableSha256)
    || typeof evidence.policySha256 !== 'string' || !SHA256.test(evidence.policySha256)
    || typeof evidence.unitInvocationId !== 'string' || !INVOCATION_ID.test(evidence.unitInvocationId)
    || !Number.isFinite(observedAt) || new Date(observedAt).toISOString() !== evidence.observedAt
    || observedAt < start || observedAt > finish) {
    throw new Error('Chromium userns administrative evidence is incomplete or does not match this canary');
  }
  return { status: 'PASS', observedAt: evidence.observedAt, runId, sha, profile: USERNS_PROFILE };
}

async function verifyUsernsPrepared({ runId, sha, inputRoot, stateRoot, uid, testAdapters }) {
  const io = resolveTestAdapters(testAdapters);
  identity({ runId, sha, uid });
  await inspectSnapshot(inputRoot);
  for (const directory of [stateRoot, path.join(stateRoot, 'snapshot')]) {
    const info = await io.lstatImpl(directory);
    if (!info.isDirectory() || info.isSymbolicLink() || await io.realpathImpl(directory) !== directory) throw new Error('Chromium state or snapshot path is not canonical');
  }
  const pilot = await readRegularJson(path.join(stateRoot, 'pilot-prepare.json'), io);
  if (pilot.status !== 'PASS' || pilot.runId !== runId || pilot.sha !== sha) throw new Error('Prepared snapshot marker identity does not match');
  const manifest = await readRegularJson(path.join(stateRoot, 'chromium-prepare.json'), io, { exactMode: true });
  if (manifest.status !== 'PASS' || manifest.runId !== runId || manifest.sha !== sha
    || manifest.runtimePath !== io.runtimeRoot || manifest.executableSha256 !== USERNS_EXE_SHA256
    || manifest.playwrightVersion !== USERNS_PLAYWRIGHT_VERSION || !SHA256.test(manifest.runtimeDigest ?? '')) throw new Error('Pinned Chromium reuse manifest is incomplete or does not match');
  const current = await verifyUsernsRuntime(path.join(stateRoot, 'snapshot'), runId, sha, io);
  if (current.runtimeDigest !== manifest.runtimeDigest || current.executableSha256 !== USERNS_EXE_SHA256
    || JSON.stringify(current.chromium) !== JSON.stringify(manifest.chromium)
    || manifest.inventorySource !== 'snapshot playwright-core/browsers.json') throw new Error('Pinned Chromium runtime or exact browser inventory changed after preparation');
  return { snapshot: path.join(stateRoot, 'snapshot'), manifest };
}

export async function canaryChromiumUserns({ runId, sha, inputRoot = '/input', stateRoot = statePath(runId), uid = process.getuid?.(), runChildImpl = runChild, isolationProbe = probeIsolation, testAdapters } = {}) {
  try {
    const prepared = await verifyUsernsPrepared({ runId, sha, inputRoot, stateRoot, uid, testAdapters });
    const invocationId = testAdapters?.invocationId ?? process.env.INVOCATION_ID;
    if (!INVOCATION_ID.test(invocationId ?? '')) throw new Error('Systemd invocation ID is unavailable or malformed');
    const observation = await isolationProbe(uid);
    if (observation.uid !== uid || uid < 1 || !observation.paths || !observation.metadataVisible
      || observation.method !== 'lstat metadata + access(R_OK|X_OK)' || Object.keys(observation.paths).length !== PROTECTED_PATHS.length
      || PROTECTED_PATHS.some(target => !Object.hasOwn(observation.paths, target) || observation.paths[target] !== false
        || typeof observation.metadataVisible[target] !== 'boolean')) throw new Error('Isolation probe is incomplete or exposes a protected path');
    const out = path.join(stateRoot, 'chromium-canary'); await mkdir(out, { mode: 0o700 });
    const restoreEnvironment = setPrivatePlaywrightEnvironment(stateRoot, USERNS_BROWSER_ROOT);
    const startedAt = now(); let browser;
    try {
      const moduleUrl = pathToFileURL(path.join(prepared.snapshot, 'node_modules/playwright/index.mjs')).href;
      const { chromium } = await resolveTestAdapters(testAdapters).loadChromium(moduleUrl);
      const launch = launchOptions({ engine: 'chromium', platform: 'linux' });
      if (launch.chromiumSandbox !== true) throw new Error('Shared launch policy did not enable Chromium sandbox');
      browser = await chromium.launch({ ...launch, timeout: 10000, env: privateEnv(stateRoot, USERNS_BROWSER_ROOT) });
      const page = await browser.newPage();
      await page.setContent('<!doctype html><title>QA05 Chromium canary</title><main><h1>Private browser sandbox</h1></main>', { waitUntil: 'domcontentloaded', timeout: 10000 });
      const title = await page.title(); const heading = await page.locator('h1').textContent();
      if (title !== 'QA05 Chromium canary' || heading !== 'Private browser sandbox') throw new Error('Synthetic canary page assertions failed');
      await page.screenshot({ path: path.join(out, 'canary.png'), timeout: 10000 });
      const processRoles = { ...(await collectProcessRoles(browser)), runId, sha, unitInvocationId:invocationId };
      await (testAdapters?.wait ?? (ms => new Promise(resolve => setTimeout(resolve, ms))))(8000);
      const finishedAt = now();
      const report = { schemaVersion: 1, runId, sha, status: 'PASS', scope: 'chromium-render-canary-only',
        engine: 'chromium', version: browser.version(), runtimePath: USERNS_BROWSER_ROOT,
        treeDigest: prepared.manifest.runtimeDigest, executableSha256: USERNS_EXE_SHA256,
        expectedProfile: USERNS_PROFILE, expectedPolicySha256: usernsPolicySha256(), unitInvocationId: invocationId,
        observationWindowMs: 8000, startedAt, finishedAt, title, heading, processRoles };
      await freshFile(path.join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
      await freshFile(path.join(stateRoot, 'chromium-canary.json'), `${JSON.stringify(report, null, 2)}\n`);
      return report;
    } finally { await browser?.close().catch(() => {}); restoreEnvironment(); }
  } catch (error) { return blockedReport(stateRoot, runId, sha, 'canary', error); }
}

export async function runChromiumUserns({ runId, sha, inputRoot = '/input', stateRoot = statePath(runId), runChildImpl = runChild, uid = process.getuid?.(), isolationProbe = probeIsolation, testAdapters } = {}) {
  try {
    const io = resolveTestAdapters(testAdapters);
    const prepared = await verifyUsernsPrepared({ runId, sha, inputRoot, stateRoot, uid, testAdapters });
    const canary = validateUsernsCanary(await readRegularJson(path.join(stateRoot, 'chromium-canary.json'), io), { runId, sha, manifest: prepared.manifest });
    const evidence = await readRegularJson(path.join(stateRoot, 'chromium-userns-evidence.json'), io, { exactMode: true });
    validateChromiumUsernsEvidence(evidence, canary, { runId, sha });
    const observation = await isolationProbe(uid);
    if (observation.uid !== uid || uid < 1 || !observation.paths || !observation.metadataVisible
      || observation.method !== 'lstat metadata + access(R_OK|X_OK)' || Object.keys(observation.paths).length !== PROTECTED_PATHS.length
      || PROTECTED_PATHS.some(target => observation.paths[target] !== false || typeof observation.metadataVisible[target] !== 'boolean')) throw new Error('Isolation probe is incomplete or exposes a protected path');
    const out = path.join(stateRoot, 'chromium-site'); await mkdir(out, { mode: 0o700 });
    const env = { ...privateEnv(stateRoot, USERNS_BROWSER_ROOT), QA_BROWSER_CHANNEL: '' };
    const startedAt = now();
    const result = await runChildImpl({ argv: ['/runtime/bin/node', path.join(prepared.snapshot, 'scripts/qa/public-pages-browser.js'), '--engine', 'chromium', '--out', out], cwd: prepared.snapshot, env, timeoutMs: 10 * 60 * 1000, spawnImpl: pilotSpawn });
    const finishedAt = now(); await writeLog(path.join(stateRoot, 'chromium-site.log'), result);
    let raw; try { raw = JSON.parse(await readFile(path.join(out, 'report.json'), 'utf8')); } catch { raw = null; }
    const outcome = normalizeBrowserReport({ report: raw, exitCode: result.exitCode, startedAt, finishedAt, id: 'browser-chromium' }, 'chromium');
    const report = { schemaVersion: 1, runId, sha, status: result.timedOut ? 'UNVERIFIED' : outcome.status,
      reason: result.timedOut ? 'Chromium site child timed out' : outcome.reason, suite: 'browser-chromium', scope: 'chromium-site-only', completeCore: false, startedAt, finishedAt };
    await freshFile(path.join(stateRoot, 'chromium-site-result.json'), `${JSON.stringify(report, null, 2)}\n`);
    return report;
  } catch (error) { return blockedReport(stateRoot, runId, sha, 'site', error); }
}

async function checkTree(root, { lstatImpl, readdirImpl, realpathImpl, readFileImpl }) {
  const rootInfo = await lstatImpl(root);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || rootInfo.uid !== 0 || (rootInfo.mode & 0o222) || await realpathImpl(root) !== root) throw new Error('Chromium browser tree is not a canonical root-owned read-only directory');
  const digest = createHash('sha256');
  async function walk(dir, relative = '') {
    for (const entry of await readdirImpl(dir, { withFileTypes: true })) {
      const rel = relative ? `${relative}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name); const info = await lstatImpl(full);
      if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile()) || info.uid !== 0 || (info.mode & 0o222)) throw new Error(`Chromium browser tree contains an unsafe or unsealed path: ${rel}`);
      if (info.isDirectory()) await walk(full, rel);
      else { digest.update(rel); digest.update(await readFileImpl(full)); }
    }
  }
  await walk(root);
  return digest.digest('hex');
}

async function assertExecutables(root, chromium, { lstatImpl, accessImpl, realpathImpl }) {
  const revisions = chromium.filter(item => item.name.startsWith('chromium'));
  for (const item of revisions) {
    const candidates = item.name === 'chromium-headless-shell'
      ? [`chromium_headless_shell-${item.revision}/chrome-headless-shell-linux64/chrome-headless-shell`]
      : [`chromium-${item.revision}/chrome-linux/chrome`, `chromium-${item.revision}/chrome-linux64/chrome`];
    let found = false;
    for (const candidate of candidates) {
      try {
        const executable = path.join(root, candidate); const info = await lstatImpl(executable);
        const canonical = await realpathImpl(executable);
        if (!info.isFile() || info.isSymbolicLink() || canonical !== executable || !canonical.startsWith(`${root}${path.sep}`)) continue;
        await accessImpl(executable, fsConstants.X_OK); found = true; break;
      }
      catch (error) { if (error.code !== 'ENOENT' && error.code !== 'EACCES') throw error; }
    }
    if (!found) throw new Error(`Chromium executable missing for ${item.name} revision ${item.revision}`);
  }
}

async function verifyPrepared({ runId, sha, inputRoot, stateRoot, uid, isolationProbe, testAdapters }) {
  const io = resolveTestAdapters(testAdapters);
  identity({ runId, sha, uid });
  await inspectSnapshot(inputRoot);
  for (const directory of [stateRoot, path.join(stateRoot, 'snapshot')]) {
    const info = await io.lstatImpl(directory);
    if (!info.isDirectory() || info.isSymbolicLink() || await io.realpathImpl(directory) !== directory) throw new Error('Chromium state or snapshot path is not canonical');
  }
  const pilotMarker = await readRegularJson(path.join(stateRoot, 'pilot-prepare.json'), io);
  if (pilotMarker.status !== 'PASS' || pilotMarker.runId !== runId || pilotMarker.sha !== sha) throw new Error('Prepared snapshot marker identity does not match');
  const snapshot = path.join(stateRoot, 'snapshot');
  const browserPath = path.join(stateRoot, 'browsers');
  const markerFile = path.join(stateRoot, 'chromium-prepare.json');
  const marker = await readRegularJson(markerFile, io, { sealed: true });
  const expected = await browserManifest(snapshot, runId, sha, 'PASS');
  if (marker.status !== 'PASS' || marker.runId !== runId || marker.sha !== sha || marker.playwrightVersion !== expected.playwrightVersion
    || JSON.stringify(marker.chromium) !== JSON.stringify(expected.chromium)) throw new Error('Chromium marker identity or Playwright revisions do not match');
  const digest = await checkTree(browserPath, io);
  await assertExecutables(browserPath, marker.chromium, io);
  for (const target of [browserPath, '/browsers']) {
    try { await io.accessImpl(target, fsConstants.W_OK); throw new Error(`Chromium browser path is writable: ${target}`); }
    catch (error) { if (error.code !== 'EACCES' && error.code !== 'EROFS') throw error; }
  }
  const observation = await isolationProbe(uid);
  if (observation.uid !== uid || uid < 1 || !observation.paths || !observation.metadataVisible
    || observation.method !== 'lstat metadata + access(R_OK|X_OK)'
    || Object.keys(observation.paths).length !== PROTECTED_PATHS.length
    || Object.keys(observation.metadataVisible).length !== PROTECTED_PATHS.length
    || PROTECTED_PATHS.some(target => !Object.hasOwn(observation.paths, target) || observation.paths[target] !== false
      || typeof observation.metadataVisible[target] !== 'boolean')) throw new Error('Isolation probe is incomplete or exposes a protected path');
  return { snapshot, browserPath, marker, digest };
}

async function blockedReport(stateRoot, runId, sha, stage, error) {
  const report = { schemaVersion: 1, runId, sha, status: 'BLOCKED', stage, category: /sandbox|launch|browser|library|apparmor/i.test(error.message) ? 'browser-sandbox' : 'bootstrap', reason: error.message };
  await freshFile(path.join(stateRoot, `chromium-${stage}.log`), `${error?.stack ?? error?.message ?? 'Unknown Chromium error'}\n`).catch(() => {});
  await freshFile(path.join(stateRoot, `chromium-${stage}.json`), `${JSON.stringify(report, null, 2)}\n`).catch(() => {});
  return report;
}

export async function canaryChromium({ runId, sha, inputRoot = '/input', stateRoot = statePath(runId), runChildImpl = runChild, uid = process.getuid?.(), isolationProbe = probeIsolation, testAdapters } = {}) {
  const out = path.join(stateRoot, 'chromium-canary');
  try {
    const prepared = await verifyPrepared({ runId, sha, inputRoot, stateRoot, uid, isolationProbe, testAdapters });
    await mkdir(out, { mode: 0o700 });
    const restoreEnvironment = setPrivatePlaywrightEnvironment(stateRoot);
    let browser;
    try {
      const moduleUrl = pathToFileURL(path.join(prepared.snapshot, 'node_modules/playwright/index.mjs')).href;
      const { chromium } = await resolveTestAdapters(testAdapters).loadChromium(moduleUrl);
      const launch = launchOptions({ engine: 'chromium', platform: 'linux' });
      if (launch.chromiumSandbox !== true) throw new Error('Shared launch policy did not enable Chromium sandbox');
      browser = await chromium.launch({ ...launch, timeout: 10000, env: privateEnv(stateRoot, '/browsers') });
      try {
        const page = await browser.newPage();
        await page.setContent('<!doctype html><title>QA05 Chromium canary</title><main><h1>Private browser sandbox</h1></main>', { waitUntil: 'domcontentloaded', timeout: 10000 });
        const title = await page.title(); const heading = await page.locator('h1').textContent();
        if (title !== 'QA05 Chromium canary' || heading !== 'Private browser sandbox') throw new Error('Synthetic canary page assertions failed');
        await page.screenshot({ path: path.join(out, 'canary.png'), timeout: 10000 });
        const report = { schemaVersion: 1, runId, sha, status: 'PASS', engine: 'chromium', version: browser.version(), browserPath: '/browsers', digest: prepared.digest, title, heading, finishedAt: now() };
        await freshFile(path.join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
        await freshFile(path.join(stateRoot, 'chromium-canary.json'), `${JSON.stringify(report, null, 2)}\n`);
        return report;
      } finally { await browser.close(); }
    } finally { restoreEnvironment(); }
  } catch (error) { return blockedReport(stateRoot, runId, sha, 'canary', error); }
}

export async function runChromium({ runId, sha, inputRoot = '/input', stateRoot = statePath(runId), runChildImpl = runChild, uid = process.getuid?.(), isolationProbe = probeIsolation, testAdapters } = {}) {
  try {
    const io = resolveTestAdapters(testAdapters);
    const prepared = await verifyPrepared({ runId, sha, inputRoot, stateRoot, uid, isolationProbe, testAdapters });
    const canary = await readRegularJson(path.join(stateRoot, 'chromium-canary.json'), io);
    if (canary.status !== 'PASS' || canary.engine !== 'chromium' || canary.browserPath !== '/browsers'
      || canary.runId !== runId || canary.sha !== sha || canary.digest !== prepared.digest
      || canary.title !== 'QA05 Chromium canary' || canary.heading !== 'Private browser sandbox' || typeof canary.version !== 'string' || !canary.version) {
      throw new Error('A complete current PASS canary for the same Chromium tree is required');
    }
    const out = path.join(stateRoot, 'chromium-site'); await mkdir(out, { mode: 0o700 });
    const env = { ...privateEnv(stateRoot, '/browsers'), QA_BROWSER_CHANNEL: '' };
    const startedAt = now();
    const result = await runChildImpl({ argv: ['/runtime/bin/node', path.join(prepared.snapshot, 'scripts/qa/public-pages-browser.js'), '--engine', 'chromium', '--out', out], cwd: prepared.snapshot, env, timeoutMs: 10 * 60 * 1000, spawnImpl: pilotSpawn });
    const finishedAt = now();
    await writeLog(path.join(stateRoot, 'chromium-site.log'), result);
    let raw; try { raw = JSON.parse(await readFile(path.join(out, 'report.json'), 'utf8')); } catch { raw = null; }
    const outcome = normalizeBrowserReport({ report: raw, exitCode: result.exitCode, startedAt, finishedAt, id: 'browser-chromium' }, 'chromium');
    const report = { schemaVersion: 1, runId, sha, status: result.timedOut ? 'UNVERIFIED' : outcome.status,
      reason: result.timedOut ? 'Chromium site child timed out' : outcome.reason, suite: 'browser-chromium', scope: 'chromium-site-only', completeCore: false, startedAt, finishedAt };
    await freshFile(path.join(stateRoot, 'chromium-site-result.json'), `${JSON.stringify(report, null, 2)}\n`);
    return report;
  } catch (error) { return blockedReport(stateRoot, runId, sha, 'site', error); }
}

async function cli(argv = process.argv.slice(2)) {
  let request;
  try { request = parseChromiumArgs(argv); } catch { process.stderr.write('Invalid or privileged Chromium pilot invocation\n'); process.exitCode = 3; return; }
  try {
    const result = request.mode === 'prepare-chromium' ? await prepareChromium(request)
      : request.mode === 'canary-chromium' ? await canaryChromium(request)
        : request.mode === 'run-chromium' ? await runChromium(request)
          : request.mode === 'prepare-chromium-reuse' ? await prepareChromiumReuse(request)
            : request.mode === 'canary-chromium-userns' ? await canaryChromiumUserns(request) : await runChromiumUserns(request);
    process.stdout.write(`${JSON.stringify({ status: result.status, runId: request.runId, sha: request.sha })}\n`);
    process.exitCode = result.status === 'PASS' ? 0 : result.status === 'FAIL' ? 1 : result.status === 'BLOCKED' ? 2 : 3;
  } catch (error) {
    process.stderr.write(`QA05 Chromium ${request.mode} failed (${error.pilotStatus ?? 'UNVERIFIED'})\n`);
    process.exitCode = error.pilotStatus === 'BLOCKED' ? 2 : 3;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) cli().catch(() => { process.stderr.write('QA05 Chromium pilot failed\n'); process.exitCode = 3; });
