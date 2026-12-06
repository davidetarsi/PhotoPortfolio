import { createHash } from 'node:crypto';
import { runChild } from '../pipeline/process.js';
import { createRequire } from 'node:module';
import { mkdir, readFile, readdir, realpath, rename, lstat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProjectsPreviewServer } from '../../projects-preview-server.js';
import { validateBaselineApproval, verifyBaselineApprovalFiles } from './baseline-policy.js';
import { VISUAL_CASES } from './cases.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(import.meta.url);
const playwrightCoreRoot = path.dirname(require.resolve('playwright-core'));
const playwrightVersion = JSON.parse(
  await readFile(require.resolve('@playwright/test/package.json'), 'utf8'),
).version;
const browserManifest = JSON.parse(await readFile(path.join(playwrightCoreRoot, 'browsers.json'), 'utf8'));
const EXPECTED_ENGINES = ['chromium', 'webkit'];
const MAX_RUN_MS = 15 * 60 * 1000;

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function browserMetadata(name) {
  const item = browserManifest.browsers.find(browser => browser.name === name);
  if (!item?.browserVersion || !item.revision)
    throw new Error(`Pinned ${name} build metadata is unavailable`);
  let hostPlatform = process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE;
  if (!hostPlatform && process.platform === 'darwin') {
    const release = os.release().split('.').map(Number);
    const major =
      release[0] < 18
        ? 10.13
        : release[0] === 18
          ? 10.14
          : release[0] === 19
            ? 10.15
            : release[0] < 25
              ? 11 + (release[0] - 20)
              : Math.min(release[0] + 1, 26);
    hostPlatform = `mac${major}${major >= 11 && os.cpus().some(cpu => cpu.model.includes('Apple')) ? '-arm64' : ''}`;
  }
  return {
    version: item.browserVersion,
    revision: (hostPlatform && item.revisionOverrides?.[hostPlatform]) || item.revision,
  };
}

function browserVersion(name) {
  return browserMetadata(name).version;
}

function browserFingerprint(name, actualVersion = browserVersion(name), channel = '') {
  const revision = browserMetadata(name).revision;
  return `${actualVersion}${channel ? `:channel-${channel}` : `+r${revision}`}`;
}

async function fontFiles(directory, relative = '') {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isSymbolicLink()) continue;
    const childPath = path.join(directory, entry.name);
    const childRelative = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) files.push(...(await fontFiles(childPath, childRelative)));
    else if (entry.isFile() && /\.(?:ttf|otf|ttc|woff2?)$/i.test(entry.name))
      files.push({ path: childPath, relative: childRelative });
  }
  return files;
}

async function localFontDigest() {
  const roots =
    process.platform === 'darwin'
      ? ['/System/Library/Fonts', '/Library/Fonts']
      : process.platform === 'linux'
        ? ['/usr/share/fonts', '/usr/local/share/fonts']
        : [];
  const files = (await Promise.all(roots.map(root => fontFiles(root, root))))
    .flat()
    .sort((a, b) => a.relative.localeCompare(b.relative));
  if (!files.length) throw new Error('No local system font files were found');
  const hash = createHash('sha256');
  for (const file of files) {
    hash
      .update(file.relative)
      .update('\0')
      .update(await readFile(file.path))
      .update('\0');
  }
  return hash.digest('hex');
}

export async function buildVisualEnvironmentId({
  channel = '',
  fontDigest: fonts,
  engineVersions = {},
} = {}) {
  const fontFingerprint = fonts ?? (await localFontDigest());
  const engines = EXPECTED_ENGINES.map(
    engine =>
      `${engine}:${browserFingerprint(engine, engineVersions[engine] ?? browserVersion(engine), engine === 'chromium' ? channel : '')}`,
  ).join(',');
  const viewports = VISUAL_CASES.map(item => `${item.viewport.width}x${item.viewport.height}`).join(',');
  return `qa02-v1-${process.platform}-${process.arch}-${os.release()}-pw${playwrightVersion}-${engines}-vp${digest(viewports).slice(0, 16)}-fonts${fontFingerprint}`;
}

export function expectedVisualBrowserVersions() {
  return Object.fromEntries(EXPECTED_ENGINES.map(engine => [engine, browserVersion(engine)]));
}

export function isExpectedVisualBrowserVersion(engine, actualVersion) {
  return expectedVisualBrowserVersions()[engine] === actualVersion;
}

function readArgs(args) {
  let mode;
  let outDir;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--update-snapshots' || arg.startsWith('--update-snapshots='))
      throw new Error('Snapshot updates are forbidden');
    if (arg === '--mode' || arg === '--out') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a value`);
      if (arg === '--mode') mode = value;
      else outDir = value;
      index += 1;
    } else if (arg.startsWith('--mode=')) mode = arg.slice('--mode='.length);
    else if (arg.startsWith('--out=')) outDir = arg.slice('--out='.length);
    else throw new Error(`Unsupported visual runner argument: ${arg}`);
  }
  if (!['capture', 'compare'].includes(mode)) throw new Error('--mode must be capture or compare');
  if (!outDir) throw new Error('--out DIR is required');
  return { mode, outDir: path.resolve(outDir) };
}

async function prepareOutput(outDir) {
  let current = path.parse(outDir).root;
  for (const part of outDir.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try {
      if ((await lstat(current)).isSymbolicLink())
        throw new Error('Visual output path ancestors must not use symlinks');
    } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
  const internalOutputRoot = path.join(repoRoot, '.superpowers', 'qa');
  const internalOutput =
    outDir === internalOutputRoot || outDir.startsWith(`${internalOutputRoot}${path.sep}`);
  const insideCheckout = outDir === repoRoot || outDir.startsWith(`${repoRoot}${path.sep}`);
  if ((insideCheckout && !internalOutput) || repoRoot.startsWith(`${outDir}${path.sep}`)) {
    throw new Error('Visual output must be a separate leaf directory outside source files');
  }
  const parent = await realpath(path.dirname(outDir));
  const allowedInternalParent =
    parent === internalOutputRoot || parent.startsWith(`${internalOutputRoot}${path.sep}`);
  if (parent === repoRoot || (parent.startsWith(`${repoRoot}${path.sep}`) && !allowedInternalParent))
    throw new Error('Visual output parent must be outside source files');
  try {
    const current = await lstat(outDir);
    if (current.isSymbolicLink() || !current.isDirectory())
      throw new Error('Visual output must be a real directory leaf');
    if ((await readdir(outDir)).length)
      throw new Error('Visual output directory must be empty before the run');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await mkdir(outDir);
  }
  return realpath(outDir);
}

function expectedFiles() {
  return EXPECTED_ENGINES.flatMap(engine =>
    VISUAL_CASES.map(item => ({ path: `${engine}/${item.name}.png` })),
  );
}

export function sanitizedEnvironment({ mode, outDir, origin }) {
  const environment = {
    PATH: process.env.PATH ?? '',
    TMPDIR: process.env.TMPDIR ?? '/tmp',
    LANG: process.env.LANG ?? 'C.UTF-8',
    LC_ALL: process.env.LC_ALL ?? 'C.UTF-8',
    CI: '1',
    TZ: 'UTC',
    QA_VISUAL_MODE: mode,
    QA_VISUAL_OUT_DIR: outDir,
    QA_VISUAL_ORIGIN: origin,
    QA_VISUAL_EXPECTED_BROWSER_VERSIONS: JSON.stringify(expectedVisualBrowserVersions()),
    PLAYWRIGHT_BROWSERS_PATH:
      process.env.PLAYWRIGHT_BROWSERS_PATH ??
      path.join(
        os.homedir(),
        process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright',
      ),
  };
  if (process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE)
    environment.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE;
  if (mode === 'compare') environment.QA_VISUAL_BASELINE_ROOT = process.env.QA_VISUAL_BASELINE_ROOT;
  if (process.env.QA_BROWSER_CHANNEL === 'chrome') environment.QA_BROWSER_CHANNEL = 'chrome';
  return environment;
}

function collectCases(report) {
  const collected = [];
  const knownNames = new Set(VISUAL_CASES.map(item => item.name));
  const visit = (suite, inheritedEngine = null) => {
    const engine = EXPECTED_ENGINES.includes(suite.title) ? suite.title : inheritedEngine;
    for (const spec of suite.specs ?? []) {
      const name = spec.title;
      if (!knownNames.has(name)) continue;
      for (const test of spec.tests ?? []) {
        const selectedEngine = EXPECTED_ENGINES.includes(test.projectName) ? test.projectName : engine;
        if (!selectedEngine) continue;
        const results = test.results ?? [];
        const failedResult = results.find(result => result.status === 'failed');
        const errorText = (failedResult?.errors ?? []).map(error => error.message ?? '').join('\n');
        const unavailable =
          /executable doesn't exist|browser.*not installed|could not find.*browser|host system is missing dependencies|failed to launch.*executable|version did not match the preflight fingerprint/i.test(
            errorText,
          );
        const diff =
          /screenshot comparison failed|pixel difference|expected an image|received an image/i.test(
            errorText,
          );
        const status = failedResult
          ? unavailable
            ? 'UNVERIFIED'
            : 'FAIL'
          : results.some(result => result.status === 'passed')
            ? 'PASS'
            : 'UNVERIFIED';
        collected.push({
          engine: selectedEngine,
          name,
          status,
          reason: errorText.slice(0, 500) || null,
          diff,
        });
      }
    }
    for (const child of suite.suites ?? []) visit(child, engine);
  };
  for (const suite of report?.suites ?? []) visit(suite);
  return collected;
}

export function summarizeCases(items) {
  const grouped = new Map();
  for (const item of items) {
    const key = `${item.engine}/${item.name}`;
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  const cases = EXPECTED_ENGINES.flatMap(engine =>
    VISUAL_CASES.map(visualCase => {
      const matches = grouped.get(`${engine}/${visualCase.name}`) ?? [];
      if (!matches.length)
        return {
          engine,
          name: visualCase.name,
          status: 'UNVERIFIED',
          reason: 'Case did not execute',
          diff: false,
        };
      if (matches.length > 1)
        return {
          engine,
          name: visualCase.name,
          status: matches.some(item => item.status === 'FAIL') ? 'FAIL' : 'UNVERIFIED',
          reason: 'Duplicate engine/case results in Playwright report',
          diff: matches.some(item => item.diff),
        };
      return matches[0];
    }),
  );
  return {
    cases: cases.map(({ engine, name, status, reason }) => ({ engine, name, status, reason })),
    stats: {
      passed: cases.filter(item => item.status === 'PASS').length,
      failed: cases.filter(item => item.status === 'FAIL').length,
      skipped: cases.filter(item => item.status === 'UNVERIFIED').length,
    },
    diffFailures: cases.filter(item => item.diff).length,
    missingEngines: EXPECTED_ENGINES.filter(engine =>
      cases.some(item => item.engine === engine && item.status === 'UNVERIFIED'),
    ),
  };
}

async function writeJsonAtomic(filePath, value) {
  const temporaryPath = `${filePath}.tmp-${process.pid}`;
  await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
  await rename(temporaryPath, filePath);
}

async function capturedCandidates(output, cases) {
  const files = [];
  for (const item of cases.filter(candidate => candidate.status === 'PASS')) {
    const relative = `candidate/${item.engine}/${item.name}.png`;
    const absolute = path.join(output, ...relative.split('/'));
    try {
      const real = await realpath(absolute);
      if (real !== absolute || !real.startsWith(`${output}${path.sep}`) || !(await lstat(real)).isFile())
        continue;
      files.push({
        path: relative,
        approvalPath: `${item.engine}/${item.name}.png`,
        sha256: digest(await readFile(real)),
      });
    } catch {
      /* A failed engine/case has no candidate image to approve. */
    }
  }
  return files;
}

async function runPlaywright({
  outDir,
  mode,
  origin,
  signal,
  runChildImpl = runChild,
  timeoutMs = MAX_RUN_MS,
}) {
  const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
  const execution = await runChildImpl({
    argv: [process.execPath, cli, 'test', '--config', path.join(repoRoot, 'playwright.config.js')],
    cwd: repoRoot,
    env: sanitizedEnvironment({ mode, outDir, origin }),
    timeoutMs,
    killGraceMs: 250,
    signal,
  });
  const log = [execution.stdout, execution.stderr].filter(Boolean).join('\n');
  await writeFile(path.join(outDir, 'runner.log'), log, { mode: 0o600 });
  return { exitCode: execution.exitCode, timedOut: execution.timedOut, log };
}

export async function runVisual({
  mode,
  outDir,
  spawnImpl,
  runChildImpl = runChild,
  playwrightTimeoutMs = MAX_RUN_MS,
  signal,
} = {}) {
  const startedAt = new Date().toISOString();
  let output;
  let server;
  let exitCode = 1;
  let baselineApproval;
  let baselineBefore;
  let environmentId = '';
  let rawCases = [];
  let reportJson;
  let topLevelReason = null;
  let integrityFailure = false;
  let timedOutRun = false;
  let fontsDigest = '';
  let engineVersions = {};
  try {
    output = await prepareOutput(path.resolve(outDir));
    fontsDigest = await localFontDigest();
    environmentId = await buildVisualEnvironmentId({
      channel: process.env.QA_BROWSER_CHANNEL ?? '',
      fontDigest: fontsDigest,
    });
    if (process.env.QA_BROWSER_CHANNEL && process.env.QA_BROWSER_CHANNEL !== 'chrome')
      throw new Error('Only QA_BROWSER_CHANNEL=chrome is supported for explicit system Chrome capture');
    if (mode === 'compare') {
      if (process.env.QA_BROWSER_CHANNEL)
        throw new Error('System Chrome comparison requires a versioned owner environment and is unverified');
      const approvalPath = process.env.QA_VISUAL_APPROVAL_PATH;
      const baselineRoot = process.env.QA_VISUAL_BASELINE_ROOT;
      if (!approvalPath || !baselineRoot)
        throw new Error('Owner supplied QA_VISUAL_APPROVAL_PATH and QA_VISUAL_BASELINE_ROOT are required');
      baselineApproval = JSON.parse(await readFile(approvalPath, 'utf8'));
      baselineBefore = validateBaselineApproval({
        approval: baselineApproval,
        files: expectedFiles(),
        environmentId,
        mode,
        updateSnapshots: 'none',
      });
      verifyBaselineApprovalFiles({
        approval: baselineApproval,
        approvalPath,
        baselineRoot,
        repositoryRoot: repoRoot,
        outDir: output,
        validated: baselineBefore,
      });
    }
    server = await createProjectsPreviewServer({ root: repoRoot, port: 0 });
    await server.listen();
    const urls = server.resolvedUrls.local;
    const origin = new URL(Array.isArray(urls) ? urls[0] : urls).origin;
    const executor =
      spawnImpl ??
      (options => runPlaywright({ ...options, signal, runChildImpl, timeoutMs: playwrightTimeoutMs }));
    const execution = await executor({ outDir: output, mode, origin, signal });
    exitCode = execution.exitCode;
    timedOutRun = execution.timedOut === true;
    try {
      reportJson = JSON.parse(await readFile(path.join(output, 'playwright-report.json'), 'utf8'));
    } catch {
      topLevelReason = execution.timedOut
        ? 'Visual Playwright run timed out'
        : 'Playwright JSON report is missing or malformed';
    }
    if (execution.timedOut) {
      topLevelReason = 'Visual Playwright run timed out';
      exitCode = 3;
    }
    rawCases = collectCases(reportJson);
    for (const engine of EXPECTED_ENGINES) {
      try {
        engineVersions[engine] = JSON.parse(
          await readFile(path.join(output, 'environment', `${engine}.json`), 'utf8'),
        ).version;
      } catch {
        /* An unavailable engine has no browser version stamp. */
      }
    }
    if (Object.keys(engineVersions).length === EXPECTED_ENGINES.length) {
      if (mode === 'capture')
        environmentId = await buildVisualEnvironmentId({
          channel: process.env.QA_BROWSER_CHANNEL ?? '',
          fontDigest: fontsDigest,
          engineVersions,
        });
      else if (
        EXPECTED_ENGINES.some(engine => !isExpectedVisualBrowserVersion(engine, engineVersions[engine]))
      ) {
        topLevelReason = 'Runtime browser engine version did not match the preflight fingerprint';
        exitCode = 3;
        rawCases = rawCases.map(item => ({
          ...item,
          status: 'UNVERIFIED',
          reason: topLevelReason,
          diff: false,
        }));
      }
    }
    if (mode === 'compare') {
      let baselineAfter;
      try {
        baselineAfter = validateBaselineApproval({
          approval: baselineApproval,
          files: expectedFiles(),
          environmentId,
          mode,
          updateSnapshots: 'none',
        });
        verifyBaselineApprovalFiles({
          approval: baselineApproval,
          approvalPath: process.env.QA_VISUAL_APPROVAL_PATH,
          baselineRoot: process.env.QA_VISUAL_BASELINE_ROOT,
          repositoryRoot: repoRoot,
          outDir: output,
          validated: baselineAfter,
        });
      } catch (error) {
        error.baselineIntegrityFailure = true;
        throw error;
      }
      if (JSON.stringify(baselineBefore.files) !== JSON.stringify(baselineAfter.files))
        throw new Error('Baseline digest changed during comparison');
    }
  } catch (error) {
    topLevelReason = signal?.aborted
      ? `Visual run cancelled by ${signal.reason?.message ?? 'signal'}`
      : error.message;
    integrityFailure =
      error.baselineIntegrityFailure === true ||
      /baseline digest changed|loaded approval does not match the owner approval file/i.test(error.message);
    exitCode =
      integrityFailure || (error.message.includes('screenshot') && rawCases.some(item => item.diff)) ? 1 : 3;
  } finally {
    if (server)
      await server.close().catch(error => {
        topLevelReason ??= `Preview server cleanup failed: ${error.message}`;
        exitCode = 1;
        integrityFailure = true;
      });
  }
  if (signal?.aborted) {
    topLevelReason = `Visual run cancelled by ${signal.reason?.message ?? 'signal'}`;
    exitCode = 3;
    integrityFailure = false;
    rawCases = rawCases.map(item => ({ ...item, status: 'UNVERIFIED', reason: topLevelReason, diff: false }));
  }
  const finishedAt = new Date().toISOString();
  const summary = summarizeCases(rawCases);
  const geometry = [];
  if (output) {
    for (const engine of EXPECTED_ENGINES)
      for (const visualCase of VISUAL_CASES) {
        try {
          const measurement = JSON.parse(
            await readFile(path.join(output, 'geometry', engine, `${visualCase.name}.json`), 'utf8'),
          );
          geometry.push(measurement);
        } catch {
          /* Missing or malformed browser measurements remain absent and cannot pass geometry cells. */
        }
      }
  }
  const diffFailures = summary.diffFailures;
  const hasRealFailures = summary.stats.failed > 0;
  const result =
    signal?.aborted || timedOutRun
      ? 'UNVERIFIED'
      : integrityFailure || diffFailures > 0 || (hasRealFailures && exitCode !== 3)
        ? 'FAIL'
        : mode === 'capture' && rawCases.length > 0 && summary.stats.failed === 0
          ? 'CAPTURED'
          : summary.stats.skipped > 0 || exitCode !== 0 || topLevelReason
            ? 'UNVERIFIED'
            : 'PASS';
  const report = {
    schemaVersion: 1,
    mode,
    result,
    environmentId,
    baselineApproved: mode === 'compare' && Boolean(baselineApproval),
    baselineEnvironmentId: baselineApproval?.environmentId ?? null,
    browserBuilds: Object.fromEntries(
      EXPECTED_ENGINES.map(engine => [engine, engineVersions[engine] ?? null]),
    ),
    fonts: {
      digest: fontsDigest,
      source: 'local system fonts; Google Fonts blocked; fallback rendering is not final design approval',
    },
    expectedCases: VISUAL_CASES.length * EXPECTED_ENGINES.length,
    ...summary,
    geometry,
    candidateFiles: mode === 'capture' && output ? await capturedCandidates(output, rawCases) : [],
    startedAt,
    finishedAt,
    reason: topLevelReason,
    artifacts: ['report.json', 'playwright-report.json', 'runner.log', 'html-report/index.html'],
  };
  if (output) {
    const existingArtifacts = [];
    for (const artifact of report.artifacts.slice(1)) {
      try {
        await lstat(path.join(output, artifact));
        existingArtifacts.push(artifact);
      } catch {
        /* Not written: left out of the list. */
      }
    }
    report.artifacts = ['report.json', ...existingArtifacts];
    await writeJsonAtomic(path.join(output, 'report.json'), report);
  }
  process.stdout.write(
    `${JSON.stringify({ result, mode, passed: summary.stats.passed, failed: summary.stats.failed, skipped: summary.stats.skipped, diffFailures, reason: topLevelReason }, null, 2)}\n`,
  );
  return { report, exitCode: result === 'PASS' ? 0 : result === 'FAIL' ? 1 : 3 };
}

export async function runCli(
  args = process.argv.slice(2),
  { runImpl = runVisual, signalSource = process } = {},
) {
  const options = readArgs(args);
  const controller = new AbortController();
  const handlers = new Map();
  for (const signalName of ['SIGINT', 'SIGTERM']) {
    const handler = () => controller.abort(new Error(signalName));
    handlers.set(signalName, handler);
    signalSource.once(signalName, handler);
  }
  try {
    const result = await runImpl({ ...options, signal: controller.signal });
    return result.exitCode;
  } finally {
    for (const [signalName, handler] of handlers) signalSource.removeListener(signalName, handler);
  }
}

export async function main(args = process.argv.slice(2)) {
  return runCli(args);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main();
  } catch (error) {
    process.stderr.write(`Visual runner blocked: ${error.message}\n`);
    process.exitCode = 3;
  }
}
