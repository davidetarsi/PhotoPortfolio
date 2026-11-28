import { expect, test } from 'vitest';
import { createManifest, recordSuite, finalizeManifest } from './manifest.js';
import {
  normalizeBrowserReport,
  normalizeFooterReport,
  normalizeReadinessContract,
  normalizeUnitReport,
} from './adapters.js';

const request = {
  schemaVersion: 1,
  runId: '00000000-0000-4000-8000-000000000001',
  sha: 'a'.repeat(40),
  profile: 'core',
};
const versions = {
  node: process.version,
  playwright: 'unknown',
  wrangler: 'unknown',
  os: process.platform,
  arch: process.arch,
};
const startedAt = '2026-10-11T00:00:00.000Z';
const outcome = (id = 'unit', stats = { passed: 1, failed: 0, skipped: 0 }) => ({
  id,
  status: 'PASS',
  exitCode: 0,
  startedAt,
  finishedAt: startedAt,
  durationMs: 0,
  artifacts: [],
  reason: null,
  stats,
});

test('coverage missing cannot pass', () => {
  const m = createManifest({ request, versions, startedAt });
  expect(finalizeManifest(recordSuite(m, outcome()), { finishedAt: startedAt }).status).toBe('UNVERIFIED');
});

test('PASS outcome with nonzero exit is rejected instead of passing full coverage', () => {
  const m = createManifest({ request, versions, startedAt });
  const recorded = recordSuite(m, { ...outcome(), exitCode: 1 });
  expect(recorded.suites).toHaveLength(0);
  expect(finalizeManifest(recorded, { finishedAt: startedAt }).status).toBe('UNVERIFIED');
});

test('PASS outcome with failed stats is rejected instead of passing full coverage', () => {
  let m = createManifest({ request, versions, startedAt });
  for (const id of m.requiredSuites)
    m = recordSuite(
      m,
      id === 'unit' ? { ...outcome(id, { passed: 1, failed: 1, skipped: 0 }) } : outcome(id),
    );
  expect(finalizeManifest(m, { finishedAt: startedAt }).status).toBe('UNVERIFIED');
});

test.each([
  ['missing reason key', ({ reason, ...rest }) => rest],
  ['object reason', value => ({ ...value, reason: { message: 'bad' } })],
  ['unexpected key', value => ({ ...value, extra: true })],
])('malformed suite outcome (%s) cannot pass full coverage', (_label, mutate) => {
  const m = createManifest({ request, versions, startedAt });
  const recorded = recordSuite(m, mutate(outcome()));
  expect(recorded.suites).toHaveLength(0);
  expect(finalizeManifest(recorded, { finishedAt: startedAt }).status).toBe('UNVERIFIED');
});

test('explicit cancelled suite aggregates to cancelled', () => {
  let m = createManifest({ request, versions, startedAt });
  for (const id of m.requiredSuites)
    m = recordSuite(
      m,
      id === 'unit'
        ? { ...outcome(id), status: 'CANCELLED', exitCode: null, reason: 'Interrupted' }
        : outcome(id),
    );
  expect(finalizeManifest(m, { finishedAt: startedAt }).status).toBe('CANCELLED');
});

test('duplicate suite IDs make the run unverified without replacing prior evidence', () => {
  const m = createManifest({ request, versions, startedAt });
  const once = recordSuite(m, outcome());
  const twice = recordSuite(once, outcome());
  expect(twice.suites).toHaveLength(1);
  expect(finalizeManifest(twice, { finishedAt: startedAt }).status).toBe('UNVERIFIED');
});

test('unexpected suite IDs cannot extend the fixed profile', () => {
  const m = createManifest({ request, versions, startedAt });
  const result = recordSuite(m, outcome('unapproved-suite'));
  expect(result.suites).toHaveLength(0);
  expect(finalizeManifest(result, { finishedAt: startedAt }).status).toBe('UNVERIFIED');
});

test('new skips make unit suite unverified', () => {
  const result = normalizeUnitReport(
    {
      id: 'unit',
      exitCode: 0,
      startedAt,
      finishedAt: startedAt,
      artifacts: [],
      report: {
        success: true,
        numTotalTestSuites: 1,
        numPassedTestSuites: 1,
        numFailedTestSuites: 0,
        numTotalTests: 2,
        numPassedTests: 1,
        numFailedTests: 0,
        numPendingTests: 1,
        testResults: [
          {
            name: '/repo/a.test.js',
            status: 'passed',
            assertionResults: [
              { fullName: 'a passes', status: 'passed' },
              { fullName: 'new skip', status: 'pending' },
            ],
          },
        ],
      },
    },
    { approvedSkips: [] },
  );
  expect(result.status).toBe('UNVERIFIED');
  expect(result.reason).toMatch(/skip/i);
});

const historicalSkipFixture = () => {
  const fullName = 'historical skip';
  const report = {
    success: true,
    numTotalTestSuites: 3,
    numPassedTestSuites: 1,
    numFailedTestSuites: 0,
    numPendingTestSuites: 2,
    numTotalTests: 2,
    numPassedTests: 1,
    numFailedTests: 0,
    numPendingTests: 1,
    testResults: [
      {
        name: '/repo/a.test.js',
        status: 'passed',
        assertionResults: [
          { fullName: 'passes', status: 'passed' },
          { fullName, status: 'skipped' },
        ],
      },
    ],
  };
  const input = {
    id: 'unit',
    exitCode: 0,
    startedAt: '2026-10-16T12:00:00Z',
    finishedAt: '2026-10-16T12:00:01Z',
    artifacts: [],
    report,
  };
  return { input, report, approvedSkips: [{ file: 'a.test.js', fullName }] };
};

test('pending suites and an approved assertion skip can pass, while nonzero exit fails', () => {
  const { input, approvedSkips } = historicalSkipFixture();
  expect(normalizeUnitReport(input, { approvedSkips }).status).toBe('PASS');
  expect(normalizeUnitReport({ ...input, exitCode: 1 }, { approvedSkips }).status).toBe('FAIL');
});

test.each([-1, null, '2', 1.5])('malformed pending suite count %s is unverified', pendingSuites => {
  const { input, report, approvedSkips } = historicalSkipFixture();
  expect(
    normalizeUnitReport(
      { ...input, report: { ...report, numPendingTestSuites: pendingSuites } },
      { approvedSkips },
    ).status,
  ).toBe('UNVERIFIED');
});

test('missing pending suite count is unverified when suite totals require it', () => {
  const { input, report, approvedSkips } = historicalSkipFixture();
  const { numPendingTestSuites: _ignored, ...legacyReport } = report;
  expect(normalizeUnitReport({ ...input, report: legacyReport }, { approvedSkips }).status).toBe(
    'UNVERIFIED',
  );
});

test('legacy pending suite count defaults to zero when suite totals match', () => {
  const { input, report } = historicalSkipFixture();
  const { numPendingTestSuites: _ignored, ...legacyReport } = report;
  const noPending = { ...legacyReport, numTotalTestSuites: 1, numPassedTestSuites: 1 };
  expect(
    normalizeUnitReport(
      { ...input, report: noPending },
      { approvedSkips: [{ file: 'a.test.js', fullName: 'historical skip' }] },
    ).status,
  ).toBe('PASS');
});

test('pending suite aggregate must match total suites', () => {
  const { input, report, approvedSkips } = historicalSkipFixture();
  expect(
    normalizeUnitReport({ ...input, report: { ...report, numPendingTestSuites: 1 } }, { approvedSkips })
      .status,
  ).toBe('UNVERIFIED');
});

test('pending suites do not authorize assertion skips outside the file and fullName allowlist', () => {
  const { input } = historicalSkipFixture();
  expect(normalizeUnitReport(input, { approvedSkips: [] }).status).toBe('UNVERIFIED');
});

test('zero assertion Vitest report is not a pass', () => {
  const result = normalizeUnitReport(
    {
      id: 'unit',
      exitCode: 0,
      startedAt,
      finishedAt: startedAt,
      artifacts: [],
      report: {
        success: true,
        numTotalTestSuites: 0,
        numPassedTestSuites: 0,
        numFailedTestSuites: 0,
        numTotalTests: 0,
        numPassedTests: 0,
        numFailedTests: 0,
        numPendingTests: 0,
        testResults: [],
      },
    },
    { approvedSkips: [] },
  );
  expect(result.status).toBe('UNVERIFIED');
});

test('malformed Vitest report is unverified', () => {
  const result = normalizeUnitReport(
    { id: 'unit', exitCode: 0, startedAt, finishedAt: startedAt, artifacts: [], report: '{broken' },
    { approvedSkips: [] },
  );
  expect(result.status).toBe('UNVERIFIED');
});

test('inconsistent Vitest aggregate counts are unverified', () => {
  const result = normalizeUnitReport(
    {
      id: 'unit',
      exitCode: 0,
      startedAt,
      finishedAt: startedAt,
      artifacts: [],
      report: {
        success: true,
        numTotalTestSuites: 1,
        numPassedTestSuites: 1,
        numFailedTestSuites: 0,
        numTotalTests: 2,
        numPassedTests: 1,
        numFailedTests: 0,
        numPendingTests: 0,
        testResults: [
          {
            name: '/repo/a.test.js',
            status: 'passed',
            assertionResults: [{ fullName: 'a passes', status: 'passed' }],
          },
        ],
      },
    },
    { approvedSkips: [] },
  );
  expect(result.status).toBe('UNVERIFIED');
});

test('readiness contract cannot pass without all three distinct failures and cleanup', () => {
  const result = normalizeReadinessContract({
    id: 'readiness-contract',
    exitCode: 0,
    startedAt,
    finishedAt: startedAt,
    artifacts: [],
    report: {
      result: 'PASS controlled failure contract',
      qaResult: 'FAIL',
      exitCode: 1,
      failures: [{ error: 'did not stabilize', screenshot: 'a.png' }],
      previewServerClosed: true,
    },
  });
  expect(result.status).toBe('UNVERIFIED');
});

test('unavailable browser engine is unverified instead of failed or installed', () => {
  const result = normalizeBrowserReport(
    {
      id: 'browser-chromium',
      exitCode: 1,
      startedAt,
      finishedAt: startedAt,
      artifacts: [],
      report: { result: 'FAIL', errors: ["browserType.launch: Executable doesn't exist at /local/chromium"] },
    },
    'chromium',
  );
  expect(result.status).toBe('UNVERIFIED');
  expect(result.reason).toMatch(/unavailable/i);
});

test('readiness child missing its browser is unverified, not a contract failure', () => {
  const result = normalizeReadinessContract({
    id: 'readiness-contract',
    exitCode: 1,
    startedAt,
    finishedAt: startedAt,
    artifacts: [],
    report: { result: 'FAIL', errors: ["browserType.launch: Executable doesn't exist at /local/chromium"] },
  });
  expect(result.status).toBe('UNVERIFIED');
});

test('Vitest suite failures cannot pass because assertions happen to pass', () => {
  const result = normalizeUnitReport({
    id: 'unit',
    exitCode: 0,
    startedAt,
    finishedAt: startedAt,
    artifacts: [],
    report: {
      success: false,
      numFailedTestSuites: 1,
      testResults: [
        { name: 'a.test.js', status: 'failed', assertionResults: [{ fullName: 'a', status: 'passed' }] },
      ],
    },
  });
  expect(result.status).toBe('FAIL');
});

test('browser report with no real page records is unverified', () => {
  const result = normalizeBrowserReport(
    {
      id: 'browser-webkit',
      exitCode: 0,
      startedAt,
      finishedAt: startedAt,
      artifacts: [],
      report: { result: 'PASS', browser: 'webkit', pages: [{}] },
    },
    'webkit',
  );
  expect(result.status).toBe('UNVERIFIED');
});

test('missing footer report is unverified', () => {
  expect(
    normalizeFooterReport({
      id: 'footer',
      exitCode: 0,
      startedAt,
      finishedAt: startedAt,
      artifacts: [],
      report: null,
    }).status,
  ).toBe('UNVERIFIED');
});

test('Vitest report with only approved skips is unverified because no assertion passed', () => {
  const fullNames = ['historical one', 'historical two', 'historical three'];
  const file = '/repo/history.test.js';
  const report = {
    success: true,
    numTotalTestSuites: 1,
    numPassedTestSuites: 1,
    numFailedTestSuites: 0,
    numTotalTests: 3,
    numPassedTests: 0,
    numFailedTests: 0,
    numPendingTests: 3,
    testResults: [
      {
        name: file,
        status: 'passed',
        assertionResults: fullNames.map(fullName => ({ fullName, status: 'skipped' })),
      },
    ],
  };
  const approvedSkips = fullNames.map(fullName => ({ file: 'history.test.js', fullName }));
  const result = normalizeUnitReport(
    { id: 'unit', exitCode: 0, startedAt, finishedAt: startedAt, artifacts: [], report },
    { approvedSkips },
  );
  expect(result.status).toBe('UNVERIFIED');
  expect(result.reason).toMatch(/zero|passed|assertions/i);
});
