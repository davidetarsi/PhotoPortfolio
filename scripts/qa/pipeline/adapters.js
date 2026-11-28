import { VISUAL_CASES } from '../visual/cases.js';

const base = ({ id, exitCode, startedAt, finishedAt, artifacts = [] }) => ({
  id,
  status: 'UNVERIFIED',
  exitCode,
  startedAt,
  finishedAt,
  durationMs: Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt)),
  artifacts,
  reason: null,
  stats: null,
});
function parsedJson(report) {
  if (typeof report === 'string') return JSON.parse(report);
  return report;
}
function error(out, reason) {
  return { ...out, status: 'UNVERIFIED', reason };
}
function isMissingEngine(report) {
  return /executable doesn't exist|browser.*not installed|could not find.*browser|failed to launch.*executable|host system is missing dependencies|missing shared librar|could not load.*library/i.test(
    (report?.errors ?? []).join('\n'),
  );
}

export function normalizeUnitReport(input, { approvedSkips = [] } = {}) {
  let out = base(input);
  try {
    const report = parsedJson(input.report);
    if (!report || typeof report.success !== 'boolean' || !Array.isArray(report.testResults))
      return error(out, 'Vitest report is missing required suite status or test results');
    if (
      report.success === false ||
      report.numFailedTestSuites > 0 ||
      report.testResults.some(file => file?.status === 'failed')
    ) {
      return { ...out, status: 'FAIL', reason: 'Vitest reported failed suites' };
    }
    const suiteCounts = ['numTotalTestSuites', 'numPassedTestSuites', 'numFailedTestSuites'];
    const testCounts = ['numTotalTests', 'numPassedTests', 'numFailedTests', 'numPendingTests'];
    const pendingSuites = Object.hasOwn(report, 'numPendingTestSuites') ? report.numPendingTestSuites : 0;
    if (!Number.isInteger(pendingSuites) || pendingSuites < 0)
      return error(out, 'Vitest pending suite count is missing or malformed');
    if (![...suiteCounts, ...testCounts].every(key => Number.isInteger(report[key]) && report[key] >= 0))
      return error(out, 'Vitest aggregate counts are missing or malformed');
    const tests = report.testResults.flatMap(file => {
      if (
        !file ||
        typeof file.name !== 'string' ||
        !['passed', 'failed'].includes(file.status) ||
        !Array.isArray(file.assertionResults)
      )
        throw new Error('malformed suite record');
      return file.assertionResults.map(assertion => ({
        file: file.name,
        fullName: assertion.fullName,
        status: assertion.status,
      }));
    });
    const knownStatuses = new Set(['passed', 'failed', 'pending', 'skipped', 'todo']);
    if (
      tests.some(
        item =>
          !knownStatuses.has(item.status) ||
          typeof item.file !== 'string' ||
          typeof item.fullName !== 'string',
      )
    )
      return error(out, 'Vitest report contains malformed or unknown assertion states');
    const passed = tests.filter(t => t.status === 'passed').length;
    const failed = tests.filter(t => t.status === 'failed').length;
    const skippedTests = tests.filter(t => ['pending', 'skipped', 'todo'].includes(t.status));
    out.stats = { passed, failed, skipped: skippedTests.length };
    if (!tests.length || passed + failed + skippedTests.length === 0)
      return error(out, 'Vitest report missing or contains zero assertions');
    if (passed === 0 && failed === 0)
      return error(out, 'Vitest report contains zero passed or failed assertions');
    if (
      report.numPassedTestSuites + report.numFailedTestSuites + pendingSuites !== report.numTotalTestSuites ||
      report.numTotalTests !== tests.length ||
      report.numPassedTests !== passed ||
      report.numFailedTests !== failed ||
      report.numPendingTests !== skippedTests.length
    )
      return error(out, 'Vitest aggregate counts do not match assertion records');
    if (input.exitCode !== 0 || failed)
      return { ...out, status: 'FAIL', reason: 'Vitest reported failed tests' };
    const unexpected = skippedTests.filter(
      item =>
        !approvedSkips.some(
          approved =>
            (item.file === approved.file || item.file.replaceAll('\\', '/').endsWith(`/${approved.file}`)) &&
            approved.fullName === item.fullName,
        ),
    );
    if (unexpected.length)
      return error(out, `Unapproved skips: ${unexpected.map(t => `${t.file} :: ${t.fullName}`).join('; ')}`);
    out.status = 'PASS';
    return out;
  } catch (e) {
    return error(out, `Invalid Vitest JSON: ${e.message}`);
  }
}
export function normalizeBrowserReport(input, expectedBrowser) {
  const out = base(input);
  try {
    const r = parsedJson(input.report);
    if (!r || typeof r !== 'object') throw new Error('missing report');
    if (isMissingEngine(r)) return error(out, 'Browser engine unavailable; no installation attempted');
    if (r.result === 'FAIL' || input.exitCode !== 0)
      return { ...out, status: 'FAIL', reason: 'Browser suite reported failure' };
    if (
      r.result !== 'PASS' ||
      typeof r.browser !== 'string' ||
      (expectedBrowser && !r.browser.toLowerCase().includes(expectedBrowser))
    )
      return error(out, 'Browser report engine or result is malformed');
    if (!Array.isArray(r.errors) || !Array.isArray(r.pages) || !r.pages.length || r.errors.length)
      return error(out, 'Browser report has no pages or contains errors');
    if (
      r.pages.some(
        page =>
          !page ||
          typeof page.route !== 'string' ||
          !page.route.startsWith('/') ||
          !page.viewport ||
          !Number.isFinite(page.viewport.width) ||
          !Number.isFinite(page.viewport.height) ||
          !Number.isInteger(page.status) ||
          typeof page.heading !== 'string' ||
          !page.heading.trim() ||
          page.smoke !== true,
      )
    )
      return error(out, 'Browser report contains incomplete page evidence');
    return { ...out, status: 'PASS', stats: { passed: r.pages.length, failed: 0, skipped: 0 } };
  } catch (e) {
    return error(out, `Invalid browser JSON: ${e.message}`);
  }
}

export function normalizeFooterReport(input) {
  const out = base(input);
  try {
    const r = parsedJson(input.report);
    if (!r || typeof r !== 'object') return error(out, 'Footer report is missing or malformed');
    if (isMissingEngine(r)) return error(out, 'Browser engine unavailable; no installation attempted');
    if (r.result === 'FAIL' || input.exitCode !== 0)
      return { ...out, status: 'FAIL', reason: 'Footer smoke failed' };
    if (
      r.result !== 'PASS' ||
      typeof r.browser !== 'string' ||
      !Array.isArray(r.errors) ||
      r.errors.length ||
      !Array.isArray(r.viewports) ||
      r.viewports.length < 2 ||
      !r.viewports.every(v => v && Number.isFinite(v.width) && Number.isFinite(v.height)) ||
      !r.coldRuns ||
      !r.scenarios ||
      !Object.keys(r.scenarios).length ||
      Object.values(r.scenarios).some(s => !s || typeof s !== 'object' || !Number.isInteger(s.httpStatus))
    )
      return error(out, 'Incomplete footer report');
    if (
      !r.viewports.every(
        v =>
          Array.isArray(r.coldRuns[`${v.width}x${v.height}`]) &&
          r.coldRuns[`${v.width}x${v.height}`].length === 3 &&
          r.coldRuns[`${v.width}x${v.height}`].every(run => run && Number.isInteger(run.httpStatus)),
      )
    )
      return error(out, 'Footer report lacks three cold runs per viewport');
    return {
      ...out,
      status: 'PASS',
      stats: { passed: Object.keys(r.scenarios).length, failed: 0, skipped: 0 },
    };
  } catch (e) {
    return error(out, `Invalid footer JSON: ${e.message}`);
  }
}

export function normalizeReadinessContract(input) {
  const out = base(input);
  try {
    const r = parsedJson(input.report);
    if (!r || typeof r !== 'object') return error(out, 'Readiness report is missing or malformed');
    const failures = r.failures;
    if (isMissingEngine(r)) return error(out, 'Browser engine unavailable; readiness contract not executed');
    if (!Array.isArray(failures) || typeof r.result !== 'string')
      return error(out, 'Readiness report has incomplete status or failures');
    const reasons = failures.map(item => item.error ?? '').join('\n');
    if (
      input.exitCode === 0 &&
      r?.result === 'PASS controlled failure contract' &&
      r.qaResult === 'FAIL' &&
      r.exitCode !== 0 &&
      failures.length === 3 &&
      /did not stabilize/i.test(reasons) &&
      /readiness timed out/i.test(reasons) &&
      /animation-frame sampling timed out/i.test(reasons) &&
      r.previewServerClosed === true &&
      failures.every(item => typeof item.screenshot === 'string' && item.screenshot.length > 0)
    )
      return { ...out, status: 'PASS', stats: { passed: 4, failed: 0, skipped: 0 } };
    if (input.exitCode !== 0) return { ...out, status: 'FAIL', reason: 'Readiness contract child failed' };
    return error(out, 'Controlled failure contract evidence incomplete');
  } catch (e) {
    return error(out, `Invalid readiness JSON: ${e.message}`);
  }
}

export function normalizeVisualReport(input) {
  const out = base(input);
  try {
    const report = parsedJson(input.report);
    if (
      !report ||
      typeof report !== 'object' ||
      report.schemaVersion !== 1 ||
      !['capture', 'compare'].includes(report.mode) ||
      !['PASS', 'FAIL', 'UNVERIFIED', 'CAPTURED'].includes(report.result) ||
      typeof report.environmentId !== 'string' ||
      !report.environmentId.trim() ||
      report.expectedCases !== VISUAL_CASES.length * 2 ||
      !Array.isArray(report.cases) ||
      !report.stats ||
      !Number.isInteger(report.diffFailures) ||
      report.diffFailures < 0 ||
      report.diffFailures > report.expectedCases
    )
      return error(out, 'Visual report is missing required mode, environment, case, or count evidence');
    const expected = new Set(
      ['chromium', 'webkit'].flatMap(engine => VISUAL_CASES.map(item => `${engine}/${item.name}`)),
    );
    const seen = new Set();
    for (const item of report.cases) {
      if (
        !item ||
        !['chromium', 'webkit'].includes(item.engine) ||
        typeof item.name !== 'string' ||
        !expected.has(`${item.engine}/${item.name}`) ||
        seen.has(`${item.engine}/${item.name}`) ||
        !['PASS', 'FAIL', 'UNVERIFIED'].includes(item.status) ||
        (item.reason !== null && typeof item.reason !== 'string')
      )
        return error(out, 'Visual report contains malformed or unexpected cases');
      seen.add(`${item.engine}/${item.name}`);
    }
    const passed = report.cases.filter(item => item.status === 'PASS').length;
    const failed = report.cases.filter(item => item.status === 'FAIL').length;
    const skipped = report.cases.filter(item => item.status === 'UNVERIFIED').length;
    out.stats = { passed, failed, skipped };
    if (
      ![report.stats.passed, report.stats.failed, report.stats.skipped].every(Number.isInteger) ||
      report.stats.passed !== passed ||
      report.stats.failed !== failed ||
      report.stats.skipped !== skipped
    ) {
      return error(out, 'Visual report aggregate counts do not match case records');
    }
    if (failed > 0 && report.result === 'FAIL' && input.exitCode !== 0 && report.diffFailures <= failed) {
      return {
        ...out,
        status: 'FAIL',
        reason:
          report.diffFailures > 0
            ? 'Approved visual baseline comparison failed'
            : 'Visual browser case failed',
      };
    }
    if (
      input.exitCode !== 0 ||
      report.mode === 'capture' ||
      report.result !== 'PASS' ||
      report.cases.length !== report.expectedCases ||
      skipped > 0 ||
      failed > 0 ||
      passed !== report.expectedCases ||
      report.diffFailures !== 0
    ) {
      return error(
        out,
        report.mode === 'capture'
          ? 'Candidate screenshots are unverified until owner approval'
          : 'Visual comparison is incomplete or unverified',
      );
    }
    out.status = 'PASS';
    return out;
  } catch (e) {
    return error(out, `Invalid visual JSON: ${e.message}`);
  }
}

export function normalizeWorkerReport(input) {
  const out = base({ ...input, id: 'worker' });
  try {
    const report = parsedJson(input.report);
    const names = ['chromium', 'webkit'];
    if (
      !report ||
      report.schemaVersion !== 1 ||
      !['PASS', 'FAIL', 'UNVERIFIED', 'CANCELLED'].includes(report.result) ||
      !Array.isArray(report.engines) ||
      report.engines.length !== names.length ||
      !Array.isArray(report.errors)
    ) {
      return error(out, 'Worker report is missing status, engine results, or errors');
    }
    const results = new Map();
    for (const item of report.engines) {
      if (
        !item ||
        !names.includes(item.engine) ||
        results.has(item.engine) ||
        !['PASS', 'FAIL', 'UNVERIFIED', 'CANCELLED'].includes(item.status) ||
        !Number.isInteger(item.exitCode) ||
        !item.stats ||
        !['passed', 'failed', 'skipped'].every(
          key => Number.isInteger(item.stats[key]) && item.stats[key] >= 0,
        )
      ) {
        return error(out, 'Worker report contains malformed or duplicate engine results');
      }
      results.set(item.engine, item);
    }
    if (names.some(name => !results.has(name)))
      return error(out, 'Worker report is missing a required browser engine');
    out.stats = names.reduce(
      (sum, name) => {
        const stats = results.get(name).stats;
        return {
          passed: sum.passed + stats.passed,
          failed: sum.failed + stats.failed,
          skipped: sum.skipped + stats.skipped,
        };
      },
      { passed: 0, failed: 0, skipped: 0 },
    );
    if (report.result === 'CANCELLED')
      return { ...out, status: 'CANCELLED', reason: report.reason || 'Worker browser run cancelled' };
    if (report.result === 'FAIL' && input.exitCode !== 0 && out.stats.failed > 0)
      return { ...out, status: 'FAIL', reason: 'Worker browser integration failed' };
    if (
      input.exitCode !== 0 ||
      report.result !== 'PASS' ||
      out.stats.passed === 0 ||
      out.stats.failed ||
      out.stats.skipped ||
      report.errors.length ||
      names.some(name => {
        const item = results.get(name);
        const evidence = item.evidence;
        return (
          item.status !== 'PASS' ||
          item.exitCode !== 0 ||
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
        );
      })
    )
      return error(out, 'Worker browser evidence is incomplete or unverified');
    return { ...out, status: 'PASS' };
  } catch (e) {
    return error(out, `Invalid Worker JSON: ${e.message}`);
  }
}
