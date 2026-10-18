import { constants as fsConstants } from 'node:fs';
import { lstat, mkdir, open, realpath } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { loadTrustedRequest } from './trusted-input.js';
import { runPipeline } from '../../../scripts/qa/pipeline/run.js';
import { runChild } from '../../../scripts/qa/pipeline/process.js';

const EXIT_CODE = new Map([["PASS", 0], ["FAIL", 1], ["BLOCKED", 2], ["UNVERIFIED", 3], ["CANCELLED", 4]]);
const GATE_FILE = '/gate/release.json';
const GATE_TIMEOUT_MS = 30_000;
const GATE_MAX_BYTES = 4096;
const GATE_KEYS = Object.freeze(['schemaVersion', 'runId', 'sha', 'phase']);
const GATE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const gateFileSystem = Object.freeze({ lstat, open, realpath });

function parseRelease(text, request, phase) {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > GATE_MAX_BYTES) throw new TypeError('Invalid release barrier size');
  let release;
  try { release = JSON.parse(text); } catch { throw new TypeError('Invalid release barrier JSON'); }
  if (!release || typeof release !== 'object' || Array.isArray(release)
    || Object.keys(release).length !== GATE_KEYS.length || !GATE_KEYS.every(key => Object.hasOwn(release, key))
    || release.schemaVersion !== 1 || release.runId !== request.runId || release.sha !== request.sha || release.phase !== phase) {
    throw new TypeError('Release barrier identity mismatch');
  }
  return release;
}

async function verifyGateAncestors(directory, fs) {
  let current = directory;
  while (true) {
    const stat = await fs.lstat(current);
    if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== 0 || (stat.mode & 0o022) !== 0 || await fs.realpath(current) !== current) {
      throw new TypeError('Unsafe release barrier ancestry');
    }
    if (current === path.dirname(current)) break;
    current = path.dirname(current);
  }
}

/** Fixed-path reader; filesystem injection exists for local tests only, never for CLI input. */
export async function readProtectedRelease(fs = gateFileSystem) {
  if (!fs || typeof fs.lstat !== 'function' || typeof fs.open !== 'function' || typeof fs.realpath !== 'function') throw new TypeError('Invalid release reader filesystem');
  const file = GATE_FILE;
  await verifyGateAncestors(path.dirname(file), fs);
  const before = await fs.lstat(file);
  if (!before.isFile() || before.isSymbolicLink() || before.uid !== 0 || before.nlink !== 1
    || before.size > GATE_MAX_BYTES || (before.mode & 0o222) !== 0 || await fs.realpath(file) !== file) {
    throw new TypeError('Unsafe release barrier file');
  }
  const handle = await fs.open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.uid !== 0 || opened.nlink !== 1 || opened.dev !== before.dev || opened.ino !== before.ino
      || opened.size !== before.size || opened.size > GATE_MAX_BYTES || (opened.mode & 0o222) !== 0) throw new TypeError('Release barrier changed before read');
    const buffer = Buffer.alloc(GATE_MAX_BYTES + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    const after = await handle.stat();
    const current = await fs.lstat(file);
    if (length > GATE_MAX_BYTES || after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size
      || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs || current.dev !== before.dev || current.ino !== before.ino
      || current.size !== before.size || current.mtimeMs !== before.mtimeMs || current.ctimeMs !== before.ctimeMs) throw new TypeError('Release barrier changed during read');
    return buffer.subarray(0, length).toString('utf8');
  } finally { await handle.close(); }
}

/** Waits for a root-published exact phase identity; absent publication never releases project code. */
export async function waitForReleaseBarrier({ request, phase } = {}, overrides = {}) {
  const requestKeys = ['schemaVersion', 'runId', 'sha', 'profile'];
  if (!request || typeof request !== 'object' || Array.isArray(request)
    || Object.keys(request).length !== requestKeys.length || !requestKeys.every(key => Object.hasOwn(request, key))
    || request.schemaVersion !== 1 || typeof request.runId !== 'string' || !GATE_UUID.test(request.runId)
    || typeof request.sha !== 'string' || !/^[0-9a-f]{40}$/.test(request.sha) || !['core', 'extended'].includes(request.profile)
    || !['prepare', 'test'].includes(phase)) throw new TypeError('Invalid release barrier input');
  const deps = { fs: gateFileSystem, now: () => performance.now(), sleep: ms => new Promise(resolve => setTimeout(resolve, ms)), ...overrides };
  const deadline = deps.now() + GATE_TIMEOUT_MS;
  while (deps.now() < deadline) {
    try {
      const text = await readProtectedRelease(deps.fs);
      parseRelease(text, request, phase);
      return;
    } catch (error) {
      if (error?.code !== 'ENOENT' && error?.code !== 'EAGAIN') throw error;
    }
    await deps.sleep(Math.min(100, Math.max(1, deadline - deps.now())));
  }
  throw new Error('QA release barrier timed out');
}

export function parseWorkerArgs(args) {
  if (!Array.isArray(args) || args.length !== 2 || args[0] !== '--phase' || !['prepare', 'test'].includes(args[1])) throw new TypeError('Worker accepts only --phase prepare|test');
  return args[1];
}

export function assertWorkerBoundary({ uid = process.geteuid?.() ?? 0, cwd = process.cwd() } = {}) {
  if (uid === 0) throw new Error('QA worker refuses UID 0');
  if (cwd !== '/workspace') throw new Error('QA worker requires fixed /workspace cwd');
}

export function buildPrepareCommand() {
  const home = '/workspace/.qa-home';
  const temp = '/workspace/.qa-tmp';
  return Object.freeze({
    argv: ['/opt/portfolio-qa/runtime/bin/node', '/opt/portfolio-qa/runtime/lib/node_modules/npm/bin/npm-cli.js', 'ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--cache', '/qa-cache', '--userconfig', '/dev/null', '--globalconfig', '/dev/null'],
    cwd: '/workspace',
    env: { PATH: '/opt/portfolio-qa/runtime/bin:/usr/bin:/bin', HOME: home, TMPDIR: temp, TMP: temp, TEMP: temp, CI: '1', LANG: 'C', LC_ALL: 'C' },
    timeoutMs: 20 * 60 * 1000,
  });
}

async function prepareDependencies() {
  const command = buildPrepareCommand();
  await mkdir(command.env.HOME, { mode: 0o700 });
  await mkdir(command.env.TMPDIR, { mode: 0o700 });
  const result = await runChild(command);
  return { exitCode: result.exitCode, timedOut: result.timedOut };
}

/** Fixed mount and cwd entrypoint. Host paths and authorization are never request-controlled. */
export async function runWorker() {
  const phase = parseWorkerArgs(process.argv.slice(2));
  assertWorkerBoundary();
  const request = await loadTrustedRequest({ file: '/request.json', ownerUid: 0 });
  await waitForReleaseBarrier({ request, phase });
  if (phase === 'prepare') {
    const result = await prepareDependencies();
    process.stdout.write(`${JSON.stringify({ phase, ...result })}\n`);
    process.exitCode = result.timedOut ? 3 : (result.exitCode ?? 3);
    return result;
  }
  const outDir = path.join('/workspace', '.qa-results');
  const manifest = await runPipeline({ request, root: '/workspace', outDir });
  process.stdout.write(`${JSON.stringify({ phase, status: manifest.status, runId: manifest.runId, outDir })}\n`);
  process.exitCode = EXIT_CODE.get(manifest.status) ?? 3;
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) runWorker().catch(error => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 3;
});
