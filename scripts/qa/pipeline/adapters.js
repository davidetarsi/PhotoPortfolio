const base = ({ id, exitCode, startedAt, finishedAt, artifacts = [] }) => ({ id, status: 'UNVERIFIED', exitCode, startedAt, finishedAt, durationMs: Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt)), artifacts, reason: null, stats: null });
function parsedJson(report) { if (typeof report === 'string') return JSON.parse(report); return report; }
function error(out, reason) { return { ...out, status: 'UNVERIFIED', reason }; }
function isMissingEngine(report) { return /executable doesn't exist|browser.*not installed|could not find.*browser|failed to launch.*executable|host system is missing dependencies|missing shared librar|could not load.*library/i.test((report?.errors ?? []).join('\n')); }

export function normalizeUnitReport(input, { approvedSkips = [] } = {}) {
  let out = base(input);
  try {
    const report = parsedJson(input.report);
    const tests = report?.testResults?.flatMap(file => (file.assertionResults ?? []).map(assertion => ({ file: file.name, fullName: assertion.fullName, status: assertion.status }))) ?? [];
    const knownStatuses = new Set(['passed', 'failed', 'pending', 'skipped', 'todo']);
    if (!report || !Array.isArray(report.testResults) || tests.some(item => !knownStatuses.has(item.status) || typeof item.file !== 'string' || typeof item.fullName !== 'string')) return error(out, 'Vitest report contains malformed or unknown assertion states');
    const passed = tests.filter(t => t.status === 'passed').length;
    const failed = tests.filter(t => t.status === 'failed').length;
    const skippedTests = tests.filter(t => ['pending', 'skipped', 'todo'].includes(t.status));
    out.stats = { passed, failed, skipped: skippedTests.length };
    if (!tests.length || passed + failed + skippedTests.length === 0) return error(out, 'Vitest report missing or contains zero assertions');
    if ((Number.isInteger(report.numTotalTests) && report.numTotalTests !== tests.length)
      || (Number.isInteger(report.numPassedTests) && report.numPassedTests !== passed)
      || (Number.isInteger(report.numFailedTests) && report.numFailedTests !== failed)
      || (Number.isInteger(report.numPendingTests) && report.numPendingTests !== skippedTests.length)) return error(out, 'Vitest aggregate counts do not match assertion records');
    if (input.exitCode !== 0 || failed || report.numFailedTests > 0) return { ...out, status: 'FAIL', reason: 'Vitest reported failed tests' };
    const unexpected = skippedTests.filter(item => !approvedSkips.some(approved => (item.file === approved.file || item.file.replaceAll('\\', '/').endsWith(`/${approved.file}`)) && approved.fullName === item.fullName));
    if (unexpected.length) return error(out, `Unapproved skips: ${unexpected.map(t => `${t.file} :: ${t.fullName}`).join('; ')}`);
    out.status = 'PASS'; return out;
  } catch (e) { return error(out, `Invalid Vitest JSON: ${e.message}`); }
}

export function normalizeBrowserReport(input, expectedBrowser) {
  const out = base(input);
  try { const r = parsedJson(input.report); if (!r || typeof r !== 'object') throw new Error('missing report');
    if (isMissingEngine(r)) return error(out, 'Browser engine unavailable; no installation attempted');
    if (input.exitCode !== 0 || r.result !== 'PASS') return { ...out, status: 'FAIL', reason: 'Browser suite reported failure' };
    if (typeof r.browser !== 'string' || (expectedBrowser && !r.browser.toLowerCase().includes(expectedBrowser))) return error(out, 'Browser report engine mismatch');
    if (!Array.isArray(r.pages) || !r.pages.length || r.errors?.length) return error(out, 'Browser report has no pages or contains errors');
    return { ...out, status: 'PASS', stats: { passed: r.pages.length, failed: 0, skipped: 0 } };
  } catch (e) { return error(out, `Invalid browser JSON: ${e.message}`); }
}

export function normalizeFooterReport(input) {
  const out = base(input);
  try { const r = parsedJson(input.report); if (isMissingEngine(r)) return error(out, 'Browser engine unavailable; no installation attempted'); if (input.exitCode !== 0 || r?.result !== 'PASS') return { ...out, status: 'FAIL', reason: 'Footer smoke failed' };
    if (!r.browser || !r.viewports?.length || !Object.keys(r.coldRuns ?? {}).length || !Object.keys(r.scenarios ?? {}).length) return error(out, 'Incomplete footer report');
    return { ...out, status: 'PASS', stats: { passed: Object.keys(r.scenarios).length, failed: 0, skipped: 0 } };
  } catch (e) { return error(out, `Invalid footer JSON: ${e.message}`); }
}

export function normalizeReadinessContract(input) {
  const out = base(input);
  try { const r = parsedJson(input.report); const failures = r?.failures ?? [];
    if (isMissingEngine(r)) return error(out, 'Browser engine unavailable; readiness contract not executed');
    const reasons = failures.map(item => item.error ?? '').join('\n');
    if (input.exitCode === 0 && r?.result === 'PASS controlled failure contract' && r.qaResult === 'FAIL' && r.exitCode !== 0 && failures.length === 3
      && /did not stabilize/i.test(reasons) && /readiness timed out/i.test(reasons) && /animation-frame sampling timed out/i.test(reasons)
      && r.previewServerClosed === true && failures.every(item => typeof item.screenshot === 'string' && item.screenshot.length > 0)) return { ...out, status: 'PASS', stats: { passed: 4, failed: 0, skipped: 0 } };
    if (input.exitCode !== 0) return { ...out, status: 'FAIL', reason: 'Readiness contract child failed' };
    return error(out, 'Controlled failure contract evidence incomplete');
  } catch (e) { return error(out, `Invalid readiness JSON: ${e.message}`); }
}
