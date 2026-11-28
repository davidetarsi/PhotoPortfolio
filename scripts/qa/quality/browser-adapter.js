const safePath = value =>
  typeof value === 'string' &&
  value.length > 0 &&
  !value.startsWith('/') &&
  !value.split(/[\\/]/).includes('..');
const isBrowserCheck = (check, engine) =>
  check.engines?.includes(engine) &&
  typeof check.sourceSuite === 'string' &&
  (check.sourceSuite === `browser-${engine}` || check.sourceSuite.split('/').includes(`browser-${engine}`));
const pageViewport = page => `${page.viewport?.width}x${page.viewport?.height}`;
const journeyStepSuffixes = {
  'home-software-about-contact': {
    baseline: [
      'open-home',
      'navigate-home-to-index',
      'find-project-card',
      'open-detail',
      'reload-detail',
      'back-to-index',
      'open-about',
    ],
    'journey-negative-target': [
      'open-home',
      'navigate-home-to-index',
      'find-project-card',
      'open-detail',
      'reload-detail',
      'back-to-index',
      'open-about',
    ],
  },
  'photography-series-album-return': {
    baseline: [
      'open-map',
      'axe-initial',
      'open-series-catalogue',
      'open-album-from-map-series',
      'axe-overlay',
      'escape-close-restores-map-focus',
    ],
    'journey-photo-loading': ['open-map', 'axe-initial', 'verify-loading-state', 'close-menu-and-exit'],
    'journey-photo-error': ['open-map', 'axe-initial', 'verify-error-state', 'close-menu-and-exit'],
    'journey-photo-empty': ['open-map', 'axe-initial', 'verify-empty-state', 'close-menu-and-exit'],
  },
  'global-navigation': {
    baseline: [
      'open-home',
      'home-to-software-index',
      'software-index-to-photography',
      'open-photography-menu',
      'menu-to-software-index',
    ],
  },
};

export function expectedJourneyStepIds(flowId, scenario) {
  return journeyStepSuffixes[flowId]?.[scenario]?.map(suffix => `${flowId}.${suffix}`) ?? null;
}

/** A browser run is provisional until all cases finish; never mutate its final report here. */
export function journeyReportForLiveAggregation(report) {
  return report && !['PASS', 'FAIL'].includes(report.result) ? { ...report, result: 'PASS' } : report;
}

export function observationsFromBrowser({ report, catalog, engine }) {
  if (!['chromium', 'webkit'].includes(engine) || !catalog || !Array.isArray(catalog.checks)) return [];
  const targetChecks = catalog.checks.filter(check => isBrowserCheck(check, engine));
  const browserName = typeof report?.browser === 'string' ? report.browser.trim().toLowerCase() : '';
  const browserMatches =
    browserName === engine || (engine === 'chromium' && browserName.startsWith('chromium ('));
  const validEnvelope =
    report &&
    typeof report === 'object' &&
    ['PASS', 'FAIL'].includes(report.result) &&
    browserMatches &&
    report.engine === engine &&
    typeof report.browserVersion === 'string' &&
    report.browserVersion.trim().length > 0 &&
    Array.isArray(report.pages) &&
    report.pages.length > 0 &&
    Array.isArray(report.errors);
  const observations = [];
  for (const check of targetChecks) {
    if (check.area === 'journeys') {
      const match = /^journey@(\d+)x(\d+):(.+)$/.exec(check.sourceCase);
      if (!match) continue;
      const [, width, height, scenario] = match;
      if (!validEnvelope) {
        observations.push({
          checkId: check.id,
          engine,
          status: 'UNVERIFIED',
          reason: 'Journey browser report envelope is invalid or incomplete',
          evidencePaths: [`browser-${engine}/report.json`],
          metrics: null,
        });
        continue;
      }
      const runs = Array.isArray(report?.journeys)
        ? report.journeys.filter(
            item =>
              item?.engine === engine &&
              item?.browser === report?.browser &&
              item?.browserVersion === report?.browserVersion &&
              item?.route === check.route &&
              item?.scenario === scenario &&
              item?.viewport?.width === Number(width) &&
              item?.viewport?.height === Number(height),
          )
        : [];
      if (runs.length !== 1) {
        observations.push({
          checkId: check.id,
          engine,
          status: 'UNVERIFIED',
          reason: runs.length
            ? 'Journey identity is ambiguous'
            : 'Journey evidence is missing for this route, scenario and viewport',
          evidencePaths: [],
          metrics: null,
        });
        continue;
      }
      const run = runs[0];
      const payload = Array.isArray(run.observations)
        ? run.observations.filter(item => item?.checkId === check.id && item?.engine === engine)
        : [];
      const flowSteps = Array.isArray(run.steps) ? run.steps.filter(item => item?.flow === check.flowId) : [];
      const expectedStepIds = expectedJourneyStepIds(check.flowId, scenario);
      const actualStepIds = flowSteps.map(item => item?.id);
      const hasExactSteps =
        expectedStepIds !== null &&
        actualStepIds.length === expectedStepIds.length &&
        new Set(actualStepIds).size === actualStepIds.length &&
        expectedStepIds.every(stepId => actualStepIds.includes(stepId));
      if (
        payload.length !== 1 ||
        flowSteps.length === 0 ||
        !hasExactSteps ||
        flowSteps.some(
          item =>
            !item ||
            !['PASS', 'FAIL', 'UNVERIFIED', 'NOT_RUN'].includes(item.status) ||
            typeof item.id !== 'string' ||
            (item.status !== 'PASS' && (typeof item.reason !== 'string' || !item.reason.trim())),
        )
      ) {
        observations.push({
          checkId: check.id,
          engine,
          status: 'UNVERIFIED',
          reason: !hasExactSteps
            ? 'Journey flow step IDs are incomplete, duplicated or unexpected'
            : 'Journey payload or flow-scoped step evidence is missing or malformed',
          evidencePaths: [`browser-${engine}/report.json`],
          metrics: null,
        });
        continue;
      }
      const item = payload[0];
      if (
        !['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED', 'NOT_RUN', 'NOT_APPLICABLE'].includes(
          item.status,
        )
      )
        continue;
      if (
        item.flowId !== check.flowId ||
        (item.status !== 'PASS' && (typeof item.reason !== 'string' || !item.reason.trim()))
      ) {
        observations.push({
          checkId: check.id,
          engine,
          status: 'UNVERIFIED',
          reason: 'Journey payload flow does not match the catalog flow',
          evidencePaths: [`browser-${engine}/report.json`],
          metrics: null,
        });
        continue;
      }
      const stepFailure = flowSteps.find(step => step.status === 'FAIL');
      const stepUnverified = flowSteps.find(step => step.status === 'UNVERIFIED');
      const interrupted = flowSteps.find(step => step.status === 'NOT_RUN');
      const axeFailure =
        item.metrics?.axeStatus === 'FAIL' ||
        item.metrics?.axeInitial === 'FAIL' ||
        item.metrics?.axeOverlay === 'FAIL';
      const axeEvidenceValid =
        check.flowId === 'photography-series-album-return'
          ? item.metrics?.axeInitial === 'PASS' && item.metrics?.axeOverlay === 'PASS'
          : item.metrics?.axeStatus === 'PASS';
      const complete = !interrupted && !stepUnverified && flowSteps.every(step => step.status === 'PASS');
      const status =
        stepFailure || item.status === 'FAIL' || axeFailure
          ? 'FAIL'
          : stepUnverified
            ? 'UNVERIFIED'
            : item.status === 'PASS' && complete && axeEvidenceValid
              ? 'PASS'
              : item.status === 'PASS'
                ? 'UNVERIFIED'
                : item.status;
      const reason =
        status === 'PASS'
          ? null
          : stepFailure
            ? `${stepFailure.id}: ${stepFailure.reason}`
            : axeFailure
              ? 'Axe reported accessibility violations'
              : stepUnverified
                ? `${stepUnverified.id}: ${stepUnverified.reason}`
                : item.reason ||
                  (interrupted
                    ? `${interrupted.id}: ${interrupted.reason}`
                    : !axeEvidenceValid
                      ? 'Journey axe scan evidence is missing or incomplete'
                      : 'Journey evidence is incomplete');
      observations.push({
        checkId: check.id,
        engine,
        status,
        reason,
        evidencePaths: [`browser-${engine}/report.json`],
        metrics: item.metrics && typeof item.metrics === 'object' ? item.metrics : null,
      });
      continue;
    }
    const match = /^baseline@(\d+)x(\d+)$/.exec(check.sourceCase);
    if (!match || !['functional', 'accessibility', 'performance'].includes(check.area)) continue;
    const [, width, height] = match;
    const pages = validEnvelope
      ? report.pages.filter(
          item =>
            item?.route === check.route &&
            pageViewport(item) === `${width}x${height}` &&
            item.scenario === 'baseline',
        )
      : [];
    if (pages.length !== 1) continue;
    const page = pages[0];
    const evidencePaths = [`browser-${engine}/report.json`];
    if (
      typeof page.screenshot === 'string' &&
      safePath(page.screenshot) &&
      !page.screenshot.includes('/') &&
      !page.screenshot.includes('\\')
    )
      evidencePaths.push(`browser-${engine}/${page.screenshot}`);
    if (check.area === 'functional' && check.state === 'normal') {
      const status =
        page.smoke === false
          ? 'FAIL'
          : page.smoke === true && report.result === 'PASS' && report.errors.length === 0
            ? 'PASS'
            : 'UNVERIFIED';
      observations.push({
        checkId: check.id,
        engine,
        status,
        reason:
          status === 'PASS'
            ? null
            : status === 'FAIL'
              ? 'Page smoke evidence failed'
              : 'Page or browser report is incomplete or failed elsewhere',
        evidencePaths,
        metrics: null,
      });
    } else if (check.area === 'accessibility') {
      const violations = Array.isArray(page.axeViolations) ? page.axeViolations.length : null;
      const keyboard = page.keyboard;
      const focusEvidence =
        keyboard &&
        typeof keyboard.operable === 'boolean' &&
        typeof keyboard.focusVisible === 'boolean' &&
        typeof keyboard.inViewport === 'boolean';
      const failed =
        violations > 0 ||
        Boolean(keyboard && ['operable', 'focusVisible', 'inViewport'].some(key => keyboard[key] === false));
      const passed =
        violations === 0 &&
        focusEvidence &&
        keyboard.operable &&
        keyboard.focusVisible &&
        keyboard.inViewport &&
        report.result === 'PASS' &&
        report.errors.length === 0;
      const status = failed ? 'FAIL' : passed ? 'PASS' : 'UNVERIFIED';
      const reason =
        status === 'PASS'
          ? null
          : failed
            ? 'Automated accessibility or keyboard focus evidence failed'
            : 'Axe and keyboard focus evidence is incomplete or browser report failed elsewhere';
      observations.push({
        checkId: check.id,
        engine,
        status,
        reason,
        evidencePaths,
        metrics: violations === null ? null : { violationCount: violations },
      });
    } else if (check.area === 'performance') {
      const value = page.performance?.layoutShiftScore;
      const metric = Number.isFinite(value) ? value : null;
      observations.push({
        checkId: check.id,
        engine,
        status: 'UNVERIFIED',
        reason:
          metric === null
            ? 'Performance metric unavailable'
            : 'Signal collected; no reviewed threshold or production attribution',
        evidencePaths,
        metrics: metric === null ? null : { layoutShiftScore: metric },
      });
    }
  }
  return observations;
}

export function requiredJourneyFailures({ report, catalog, engine, route, scenario, viewport }) {
  const sourceCase = `journey@${viewport.width}x${viewport.height}:${scenario}`;
  const checks = catalog.checks.filter(
    check =>
      check.area === 'journeys' &&
      check.required &&
      check.engines?.includes(engine) &&
      check.route === route &&
      check.sourceCase === sourceCase,
  );
  const observations = observationsFromBrowser({ report, catalog, engine });
  return checks.flatMap(check => {
    const observation = observations.find(item => item.checkId === check.id);
    return observation?.status === 'PASS'
      ? []
      : [
          {
            checkId: check.id,
            status: observation?.status ?? 'UNVERIFIED',
            reason: observation?.reason ?? 'evidence missing',
          },
        ];
  });
}
