import { mkdir, readFile, lstat, readdir, realpath, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runChild } from '../pipeline/process.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(import.meta.url);
const engines = ['chromium', 'webkit'];
const EXIT = { PASS: 0, FAIL: 1, UNVERIFIED: 3, CANCELLED: 4 };

async function resolveWithoutSymlinkAncestors(target) {
  const original = path.resolve(target);
  let absolute = original;
  if (process.platform === 'darwin') {
    if (absolute === '/var' || absolute.startsWith('/var/'))
      absolute = absolute.replace(/^\/var(?=\/|$)/, '/private/var');
    else if (absolute === '/tmp' || absolute.startsWith('/tmp/'))
      absolute = absolute.replace(/^\/tmp(?=\/|$)/, '/private/tmp');
    if (absolute !== original) {
      const alias = original.startsWith('/var') ? '/var' : '/tmp';
      const expected = alias === '/var' ? '/private/var' : '/private/tmp';
      if ((await realpath(alias)) !== expected)
        throw new Error('Worker output path has an unexpected system alias');
    }
  }
  let cursor = path.parse(absolute).root;
  for (const part of absolute.slice(cursor.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    try {
      if ((await lstat(cursor)).isSymbolicLink())
        throw new Error('Worker output path cannot contain symlinks');
    } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
  return absolute;
}

export function parseWorkerArgs(args) {
  let outDir;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] !== '--out' || !args[index + 1] || args[index + 1].startsWith('--'))
      throw new Error('Usage: node scripts/qa/worker/run.js --out DIR');
    outDir = args[index + 1];
    index += 1;
  }
  if (!outDir) throw new Error('Usage: node scripts/qa/worker/run.js --out DIR');
  return path.resolve(outDir);
}

async function prepareOutput(outDir) {
  const requested = await resolveWithoutSymlinkAncestors(outDir);
  await mkdir(path.dirname(requested), { recursive: true, mode: 0o700 });
  const parent = await realpath(path.dirname(requested));
  if (parent !== path.dirname(requested)) throw new Error('Worker output path cannot contain symlinks');
  const absolute = path.join(parent, path.basename(requested));
  const internalRoot = path.join(repoRoot, '.superpowers', 'qa');
  const insideRepo = absolute === repoRoot || absolute.startsWith(`${repoRoot}${path.sep}`);
  if (
    (insideRepo && absolute !== internalRoot && !absolute.startsWith(`${internalRoot}${path.sep}`)) ||
    absolute === repoRoot ||
    repoRoot.startsWith(`${absolute}${path.sep}`)
  ) {
    throw new Error('Worker output must be outside source files or under .superpowers/qa');
  }
  try {
    const info = await lstat(absolute);
    if (!info.isDirectory() || info.isSymbolicLink() || (await readdir(absolute)).length)
      throw new Error('Worker output must be an empty directory');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await mkdir(absolute, { mode: 0o700 });
  }
  await resolveWithoutSymlinkAncestors(absolute);
  const canonical = await realpath(absolute);
  if (canonical !== absolute) throw new Error('Worker output path cannot contain symlinks');
  return canonical;
}

function reportStats(report) {
  const stats = { passed: 0, failed: 0, skipped: 0 };
  const errors = [];
  const visit = suite => {
    for (const spec of suite?.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const result = test.results?.at(-1);
        if (!result) {
          stats.skipped += 1;
          continue;
        }
        if (result.status === 'passed') stats.passed += 1;
        else if (result.status === 'skipped') stats.skipped += 1;
        else {
          stats.failed += 1;
          for (const error of result.errors ?? [])
            if (typeof error.message === 'string') errors.push(error.message.slice(0, 500));
        }
      }
    }
    for (const child of suite?.suites ?? []) visit(child);
  };
  for (const suite of report?.suites ?? []) visit(suite);
  return { stats, errors };
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function writeJsonAtomic(file, value) {
  const temporary = `${file}.tmp-${process.pid}`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
  await rename(temporary, file);
}

function childEnv({ engine, outDir }) {
  const environment = {
    PATH: process.env.PATH ?? '',
    TMPDIR: process.env.TMPDIR ?? '/tmp',
    TMP: process.env.TMP ?? '/tmp',
    TEMP: process.env.TEMP ?? '/tmp',
    LANG: process.env.LANG ?? 'C.UTF-8',
    LC_ALL: process.env.LC_ALL ?? 'C.UTF-8',
    CI: '1',
    TZ: 'UTC',
    HOME: outDir,
    XDG_CONFIG_HOME: path.join(outDir, '.config'),
    XDG_DATA_HOME: path.join(outDir, '.local', 'share'),
    WRANGLER_SEND_METRICS: 'false',
    QA_WORKER_BROWSER: engine,
    QA_WORKER_OUT_DIR: outDir,
    QA_WORKER_REPORT_PATH: path.join(outDir, 'playwright-report.json'),
    QA_WORKER_EVIDENCE_PATH: path.join(outDir, 'worker-evidence.json'),
    PLAYWRIGHT_BROWSERS_PATH:
      process.env.PLAYWRIGHT_BROWSERS_PATH ??
      path.join(
        os.homedir(),
        process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright',
      ),
  };
  if (process.env.QA_BROWSER_CHANNEL === 'chrome') environment.QA_BROWSER_CHANNEL = 'chrome';
  if (process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE)
    environment.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE;
  return environment;
}

function engineStatus({ execution, stats, evidence, errors, cancelled }) {
  if (cancelled || execution.timedOut) return cancelled ? 'CANCELLED' : 'UNVERIFIED';
  if (execution.exitCode !== 0 && stats.failed > 0) return 'FAIL';
  if (
    execution.exitCode !== 0 ||
    stats.passed === 0 ||
    stats.failed ||
    stats.skipped ||
    errors.length ||
    !evidence ||
    evidence.contactPost !== true ||
    evidence.contactPostHasQaToken !== true ||
    evidence.publicApi !== true ||
    !Number.isInteger(evidence.siteverifyMockHits) ||
    evidence.siteverifyMockHits < 1 ||
    !Number.isInteger(evidence.notificationMockHits) ||
    evidence.notificationMockHits < 1 ||
    evidence.privateMessageStored !== true ||
    evidence.publicBucketClean !== true ||
    evidence.harnessClosed !== true ||
    evidence.portClosed !== true ||
    evidence.nativeHttpsOrigin !== true ||
    evidence.browserWorkerRequestsHttps !== true ||
    evidence.browserWorkerOriginMatches !== true ||
    !Array.isArray(evidence.cspUpgradedWorkerRequests) ||
    evidence.cspUpgradedWorkerRequests.length !== 0
  )
    return 'UNVERIFIED';
  return 'PASS';
}

export async function runWorker({ outDir, runChildImpl = runChild, signal, timeoutMs = 600000 } = {}) {
  const startedAt = new Date().toISOString();
  let output = null;
  const results = [];
  const errors = [];
  try {
    if (!outDir) throw new Error('--out DIR is required');
    output = await prepareOutput(path.resolve(outDir));
    for (const engine of engines) {
      if (signal?.aborted) break;
      const engineOut = path.join(output, engine);
      await mkdir(engineOut, { mode: 0o700 });
      const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
      const started = new Date().toISOString();
      let execution;
      try {
        execution = await runChildImpl({
          argv: [
            process.execPath,
            cli,
            'test',
            '--config',
            path.join(repoRoot, 'playwright.config.js'),
            '--project=worker',
          ],
          cwd: repoRoot,
          env: childEnv({ engine, outDir: engineOut }),
          timeoutMs,
          killGraceMs: 250,
          signal,
        });
      } catch (error) {
        execution = { exitCode: null, stdout: '', stderr: error.message, timedOut: false };
      }
      const finished = new Date().toISOString();
      const raw = await readJson(path.join(engineOut, 'playwright-report.json'));
      const { stats, errors: testErrors } = reportStats(raw);
      const evidence = await readJson(path.join(engineOut, 'worker-evidence.json'));
      const cancelled = Boolean(signal?.aborted);
      const status = engineStatus({ execution, stats, evidence, errors: testErrors, cancelled });
      if (status === 'FAIL') errors.push(...testErrors);
      if (execution.timedOut || execution.stderr || (execution.stdout && status !== 'PASS')) {
        await writeFile(
          path.join(engineOut, 'runner.log'),
          [execution.stdout, execution.stderr].filter(Boolean).join('\n').slice(-12000),
          { mode: 0o600 },
        );
      }
      results.push({
        engine,
        status,
        exitCode: execution.exitCode,
        startedAt: started,
        finishedAt: finished,
        durationMs: Math.max(0, Date.parse(finished) - Date.parse(started)),
        stats,
        evidence: evidence ?? null,
        reason:
          status === 'PASS'
            ? null
            : (testErrors[0] ??
              (execution.timedOut
                ? 'Browser run timed out'
                : execution.stderr || 'Browser evidence incomplete')),
      });
    }
  } catch (error) {
    errors.push(`Runner error: ${error.message}`);
  }

  const cancelled = Boolean(signal?.aborted);
  const failed = results.some(item => item.status === 'FAIL');
  const complete = results.length === engines.length && results.every(item => item.status === 'PASS');
  const result = cancelled ? 'CANCELLED' : failed ? 'FAIL' : complete ? 'PASS' : 'UNVERIFIED';
  const report = {
    schemaVersion: 1,
    result,
    startedAt,
    finishedAt: new Date().toISOString(),
    engines: results,
    errors,
    reason: cancelled ? 'Worker run cancelled' : null,
  };
  if (output) await writeJsonAtomic(path.join(output, 'report.json'), report);
  return { exitCode: EXIT[result], report, reportPath: output ? path.join(output, 'report.json') : null };
}

export async function runWorkerCli(args = process.argv.slice(2), { signalSource = process } = {}) {
  let outDir;
  try {
    outDir = parseWorkerArgs(args);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return EXIT.UNVERIFIED;
  }
  const controller = new AbortController();
  const abort = () => controller.abort(new Error('Worker runner interrupted'));
  signalSource.once('SIGINT', abort);
  signalSource.once('SIGTERM', abort);
  try {
    const result = await runWorker({ outDir, signal: controller.signal });
    process.stdout.write(
      `${JSON.stringify({ status: result.report.result, reportPath: result.reportPath })}\n`,
    );
    return result.exitCode;
  } finally {
    signalSource.removeListener('SIGINT', abort);
    signalSource.removeListener('SIGTERM', abort);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runWorkerCli()
    .then(code => {
      process.exitCode = code;
    })
    .catch(error => {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = EXIT.UNVERIFIED;
    });
}
