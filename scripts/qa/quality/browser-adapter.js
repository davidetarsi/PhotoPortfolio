const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/') && !value.split(/[\\/]/).includes('..');
const isBrowserCheck = (check, engine) => check.engines?.includes(engine) && typeof check.sourceSuite === 'string'
  && (check.sourceSuite === `browser-${engine}` || check.sourceSuite.split('/').includes(`browser-${engine}`));
const pageViewport = page => `${page.viewport?.width}x${page.viewport?.height}`;

export function observationsFromBrowser({ report, catalog, engine }) {
  if (!['chromium', 'webkit'].includes(engine) || !catalog || !Array.isArray(catalog.checks)) return [];
  const targetChecks = catalog.checks.filter(check => isBrowserCheck(check, engine));
  const browserName = typeof report?.browser === 'string' ? report.browser.trim().toLowerCase() : '';
  const browserMatches = browserName === engine || (engine === 'chromium' && browserName.startsWith('chromium ('));
  const validEnvelope = report && typeof report === 'object' && ['PASS', 'FAIL'].includes(report.result) && browserMatches
    && Array.isArray(report.pages) && report.pages.length > 0 && Array.isArray(report.errors);
  const observations = [];
  for (const check of targetChecks) {
    const match = /^baseline@(\d+)x(\d+)$/.exec(check.sourceCase);
    if (!match || !['functional', 'accessibility', 'performance'].includes(check.area)) continue;
    const [, width, height] = match;
    const pages = validEnvelope ? report.pages.filter(item => item?.route === check.route && pageViewport(item) === `${width}x${height}` && item.scenario === 'baseline') : [];
    if (pages.length !== 1) continue;
    const page = pages[0];
    const evidencePaths = [`browser-${engine}/report.json`];
    if (typeof page.screenshot === 'string' && safePath(page.screenshot) && !page.screenshot.includes('/') && !page.screenshot.includes('\\')) evidencePaths.push(`browser-${engine}/${page.screenshot}`);
    if (check.area === 'functional' && check.state === 'normal') {
      const status = page.smoke === false ? 'FAIL' : page.smoke === true && report.result === 'PASS' && report.errors.length === 0 ? 'PASS' : 'UNVERIFIED';
      observations.push({ checkId: check.id, engine, status, reason: status === 'PASS' ? null : status === 'FAIL' ? 'Page smoke evidence failed' : 'Page or browser report is incomplete or failed elsewhere', evidencePaths, metrics: null });
    } else if (check.area === 'accessibility') {
      const violations = Array.isArray(page.axeViolations) ? page.axeViolations.length : null;
      const keyboard = page.keyboard;
      const focusEvidence = keyboard && typeof keyboard.operable === 'boolean' && typeof keyboard.focusVisible === 'boolean' && typeof keyboard.inViewport === 'boolean';
      const failed = violations > 0 || Boolean(keyboard && ['operable', 'focusVisible', 'inViewport'].some(key => keyboard[key] === false));
      const passed = violations === 0 && focusEvidence && keyboard.operable && keyboard.focusVisible && keyboard.inViewport && report.result === 'PASS' && report.errors.length === 0;
      const status = failed ? 'FAIL' : passed ? 'PASS' : 'UNVERIFIED';
      const reason = status === 'PASS' ? null : failed ? 'Automated accessibility or keyboard focus evidence failed' : 'Axe and keyboard focus evidence is incomplete or browser report failed elsewhere';
      observations.push({ checkId: check.id, engine, status, reason, evidencePaths, metrics: violations === null ? null : { violationCount: violations } });
    } else if (check.area === 'performance') {
      const value = page.performance?.layoutShiftScore;
      const metric = Number.isFinite(value) ? value : null;
      observations.push({ checkId: check.id, engine, status: 'UNVERIFIED', reason: metric === null ? 'Performance metric unavailable' : 'Signal collected; no reviewed threshold or production attribution', evidencePaths, metrics: metric === null ? null : { layoutShiftScore: metric } });
    }
  }
  return observations;
}
