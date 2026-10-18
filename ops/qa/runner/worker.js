import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { loadTrustedRequest } from './trusted-input.js';
import { runPipeline } from '../../../scripts/qa/pipeline/run.js';
import { runChild } from '../../../scripts/qa/pipeline/process.js';

const EXIT_CODE = new Map([["PASS", 0], ["FAIL", 1], ["BLOCKED", 2], ["UNVERIFIED", 3], ["CANCELLED", 4]]);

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
    argv: ['/opt/portfolio-qa/runtime/bin/node', '/opt/portfolio-qa/runtime/lib/node_modules/npm/bin/npm-cli.js', 'ci', '--ignore-scripts', '--cache', '/qa-cache', '--userconfig', '/dev/null', '--globalconfig', '/dev/null'],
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
