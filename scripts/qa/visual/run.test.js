import { expect, test } from 'vitest';
import { access, mkdtemp, mkdir, realpath, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { normalizeVisualReport } from '../pipeline/adapters.js';
import { VISUAL_CASES } from './cases.js';
import { buildVisualEnvironmentId, expectedVisualBrowserVersions, runVisual, sanitizedEnvironment, summarizeCases } from './run.js';

const startedAt = '2026-10-12T00:00:00.000Z';
const expected = ['chromium', 'webkit'].flatMap(engine => VISUAL_CASES.map(visualCase => ({
  engine,
  name: visualCase.name,
  status: 'PASS',
  reason: null,
})));
const outcome = (report, exitCode = 0) => normalizeVisualReport({
  id: 'visual', exitCode, startedAt, finishedAt: startedAt, artifacts: [], report,
});
const comparePass = { schemaVersion: 1, mode: 'compare', result: 'PASS', environmentId: 'env-v1', expectedCases: 20,
  cases: expected, stats: { passed: 20, failed: 0, skipped: 0 }, diffFailures: 0 };

test('only complete comparison evidence with a zero exit can pass visual suite', () => {
  expect(outcome(comparePass).status).toBe('PASS');
  expect(outcome({ ...comparePass, cases: expected.slice(0, 19), expectedCases: 19 }).status).toBe('UNVERIFIED');
  expect(outcome(comparePass, 1).status).toBe('UNVERIFIED');
});

test('candidate captures and unavailable engines remain unverified', () => {
  expect(outcome({ ...comparePass, mode: 'capture', result: 'CAPTURED' }).status).toBe('UNVERIFIED');
  const unavailable = expected.map((item, index) => index < 10 ? { ...item, status: 'UNVERIFIED', reason: 'browser executable unavailable' } : item);
  expect(outcome({ ...comparePass, result: 'UNVERIFIED', cases: unavailable,
    stats: { passed: 10, failed: 0, skipped: 10 }, missingEngines: ['chromium'] }, 3).status).toBe('UNVERIFIED');
});

test('a verified screenshot difference is a visual failure', () => {
  const cases = expected.map((item, index) => index === 0 ? { ...item, status: 'FAIL', reason: 'screenshot diff' } : item);
  expect(outcome({ ...comparePass, result: 'FAIL', cases, stats: { passed: 19, failed: 1, skipped: 0 }, diffFailures: 1 }, 1).status).toBe('FAIL');
});

test('missing or incoherent visual reports cannot pass', () => {
  expect(outcome(null).status).toBe('UNVERIFIED');
  expect(outcome({ ...comparePass, stats: { passed: 20, failed: 1, skipped: 0 } }).status).toBe('UNVERIFIED');
  expect(outcome({ ...comparePass, diffFailures: 1 }).status).toBe('UNVERIFIED');
  expect(outcome({ ...comparePass, schemaVersion: 2 }).status).toBe('UNVERIFIED');
});

test('capture and compare use one platform-aware engine fingerprint', async () => {
  const fontDigest = 'f'.repeat(64);
  const pinnedRuntimeVersions = expectedVisualBrowserVersions();
  const preflight = await buildVisualEnvironmentId({ fontDigest });
  const captured = await buildVisualEnvironmentId({ fontDigest, engineVersions: pinnedRuntimeVersions });
  const systemChrome = await buildVisualEnvironmentId({ channel: 'chrome', fontDigest,
    engineVersions: { ...pinnedRuntimeVersions, chromium: '155.0.8059.39' } });
  expect(captured).toBe(preflight);
  expect(systemChrome).not.toBe(preflight);
  expect(pinnedRuntimeVersions.chromium).not.toContain('+r');
});

test('coordinator browser cache is preserved by the visual child environment', () => {
  const previous = process.env.PLAYWRIGHT_BROWSERS_PATH;
  process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/qa02/browsers';
  try {
    expect(sanitizedEnvironment({ mode: 'capture', outDir: '/tmp/visual-run', origin: 'http://127.0.0.1:4173' })
      .PLAYWRIGHT_BROWSERS_PATH).toBe('/opt/qa02/browsers');
  } finally {
    if (previous === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    else process.env.PLAYWRIGHT_BROWSERS_PATH = previous;
  }
});

test('duplicate engine/case entries cannot hide a screenshot failure', () => {
  const summary = summarizeCases([
    { engine: 'chromium', name: VISUAL_CASES[0].name, status: 'FAIL', reason: 'pixel diff', diff: true },
    { engine: 'chromium', name: VISUAL_CASES[0].name, status: 'PASS', reason: null, diff: false },
  ]);
  expect(summary.cases[0]).toMatchObject({ status: 'FAIL' });
  expect(summary.stats.failed).toBe(1);
  expect(summary.diffFailures).toBe(1);
});

test('missing owner approval is unverified before Playwright can start', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa02-run-'));
  const outDir = path.join(root, 'visual');
  await mkdir(outDir);
  const previousApproval = process.env.QA_VISUAL_APPROVAL_PATH;
  const previousBaseline = process.env.QA_VISUAL_BASELINE_ROOT;
  delete process.env.QA_VISUAL_APPROVAL_PATH;
  delete process.env.QA_VISUAL_BASELINE_ROOT;
  let spawned = false;
  try {
    const result = await runVisual({ mode: 'compare', outDir, spawnImpl: async () => {
      spawned = true;
      return { exitCode: 0, timedOut: false, log: '' };
    } });
    expect(result.report.result).toBe('UNVERIFIED');
    expect(result.exitCode).toBe(3);
    expect(spawned).toBe(false);
  } finally {
    if (previousApproval === undefined) delete process.env.QA_VISUAL_APPROVAL_PATH;
    else process.env.QA_VISUAL_APPROVAL_PATH = previousApproval;
    if (previousBaseline === undefined) delete process.env.QA_VISUAL_BASELINE_ROOT;
    else process.env.QA_VISUAL_BASELINE_ROOT = previousBaseline;
    await rm(root, { recursive: true, force: true });
  }
});

test('symlinked output ancestors are rejected without creating the target leaf', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa02-output-')));
  const alias = path.join(root, 'alias');
  await symlink(root, alias);
  let spawned = false;
  try {
    const result = await runVisual({ mode: 'capture', outDir: path.join(alias, 'visual'), spawnImpl: async () => {
      spawned = true;
      return { exitCode: 0, timedOut: false, log: '' };
    } });
    expect(result.report.result).toBe('UNVERIFIED');
    expect(result.exitCode).toBe(3);
    expect(spawned).toBe(false);
    await expect(access(path.join(root, 'visual'))).rejects.toThrow();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
