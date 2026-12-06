import { expect, test } from 'vitest';
import {
  expectedJourneyStepIds,
  journeyReportForLiveAggregation,
  observationsFromBrowser,
  requiredJourneyFailures,
} from './browser-adapter.js';

const catalog = {
  schemaVersion: 1,
  checks: [
    {
      id: 'functional',
      area: 'functional',
      route: '/',
      flowId: 'home',
      state: 'normal',
      engines: ['chromium'],
      sourceSuite: 'browser-chromium',
      sourceCase: 'baseline@390x844',
      required: true,
      manual: false,
    },
    {
      id: 'a11y',
      area: 'accessibility',
      route: '/',
      flowId: 'home',
      state: 'normal',
      engines: ['chromium'],
      sourceSuite: 'browser-chromium',
      sourceCase: 'baseline@390x844',
      required: true,
      manual: false,
    },
    {
      id: 'perf',
      area: 'performance',
      route: '/',
      flowId: 'home',
      state: 'normal',
      engines: ['chromium'],
      sourceSuite: 'browser-chromium',
      sourceCase: 'baseline@390x844',
      required: true,
      manual: false,
    },
    {
      id: 'journey',
      area: 'journeys',
      route: '/',
      flowId: 'home',
      state: 'normal',
      engines: ['chromium'],
      sourceSuite: 'browser-chromium',
      sourceCase: 'baseline@390x844',
      required: true,
      manual: false,
    },
  ],
};
const report = {
  result: 'PASS',
  engine: 'chromium',
  browser: 'chromium',
  browserVersion: 'test-version',
  errors: [],
  pages: [
    {
      route: '/',
      scenario: 'baseline',
      viewport: { width: 390, height: 844 },
      screenshot: 'home-390x844.png',
      smoke: true,
      axeViolations: [],
      keyboard: { operable: true, focusVisible: true, inViewport: true },
      performance: { layoutShiftScore: 0.1 },
    },
  ],
};
const stepsFor = (flowId, scenario = 'baseline', status = 'PASS') =>
  expectedJourneyStepIds(flowId, scenario).map(id => ({
    id,
    flow: flowId,
    status,
    reason: status === 'PASS' ? null : 'test evidence failure',
  }));

test('maps only exact page evidence and never infers a journey pass', () => {
  const observations = observationsFromBrowser({ report, catalog, engine: 'chromium' });
  expect(observations.find(item => item.checkId === 'functional').status).toBe('PASS');
  expect(observations.find(item => item.checkId === 'functional').evidencePaths).toEqual([
    'browser-chromium/report.json',
    'browser-chromium/home-390x844.png',
  ]);
  expect(observations.find(item => item.checkId === 'a11y').status).toBe('PASS');
  expect(observations.find(item => item.checkId === 'perf').metrics).toEqual({ layoutShiftScore: 0.1 });
  expect(observations.find(item => item.checkId === 'perf').status).toBe('UNVERIFIED');
  expect(observations.find(item => item.checkId === 'journey')).toBeUndefined();
});

test('empty or truncated pages and unexpected engines cannot produce PASS', () => {
  for (const input of [
    { report: { result: 'PASS', browser: 'chromium', errors: [], pages: [] }, catalog, engine: 'chromium' },
    {
      report: { result: 'UNVERIFIED', browser: 'chromium', errors: [], pages: report.pages },
      catalog,
      engine: 'chromium',
    },
    { report, catalog, engine: 'webkit' },
  ])
    expect(observationsFromBrowser(input).every(item => item.status !== 'PASS')).toBe(true);
});

test('missing performance metric remains null', () => {
  const noMetric = { ...report, pages: [{ ...report.pages[0], performance: {} }] };
  expect(
    observationsFromBrowser({ report: noMetric, catalog, engine: 'chromium' }).find(
      item => item.checkId === 'perf',
    ).metrics,
  ).toBeNull();
});

test('keeps explicit page failures when another page fails the browser report', () => {
  const failedReport = {
    ...report,
    result: 'FAIL',
    errors: ['a different page failed'],
    pages: [{ ...report.pages[0], smoke: false }],
  };
  expect(
    observationsFromBrowser({ report: failedReport, catalog, engine: 'chromium' }).find(
      item => item.checkId === 'functional',
    ).status,
  ).toBe('FAIL');
});

test('accessibility PASS needs both axe and keyboard focus evidence', () => {
  const noFocusEvidence = { ...report, pages: [{ ...report.pages[0], keyboard: undefined }] };
  const noFocus = observationsFromBrowser({ report: noFocusEvidence, catalog, engine: 'chromium' });
  expect(noFocus.find(item => item.checkId === 'a11y').status).toBe('UNVERIFIED');
  const failedFocus = {
    ...report,
    pages: [{ ...report.pages[0], keyboard: { operable: true, focusVisible: false, inViewport: true } }],
  };
  expect(
    observationsFromBrowser({ report: failedFocus, catalog, engine: 'chromium' }).find(
      item => item.checkId === 'a11y',
    ).status,
  ).toBe('FAIL');
  const inoperable = { ...report, pages: [{ ...report.pages[0], keyboard: { operable: false } }] };
  expect(
    observationsFromBrowser({ report: inoperable, catalog, engine: 'chromium' }).find(
      item => item.checkId === 'a11y',
    ).status,
  ).toBe('FAIL');
});

test('duplicate route and viewport pages are ambiguous and cannot pass', () => {
  const duplicate = { ...report, pages: [...report.pages, { ...report.pages[0], smoke: false }] };
  expect(observationsFromBrowser({ report: duplicate, catalog, engine: 'chromium' })).toEqual([]);
});

test('maps journey payloads only for exact route, engine, scenario and viewport', () => {
  const journeyCheck = {
    id: 'journey',
    area: 'journeys',
    route: '/software',
    flowId: 'photography-series-album-return',
    state: 'normal',
    engines: ['chromium'],
    sourceSuite: 'browser-chromium',
    sourceCase: 'journey@390x844:baseline',
    required: true,
    manual: false,
  };
  const journeyReport = {
    ...report,
    journeys: [
      {
        engine: 'chromium',
        browser: 'chromium',
        browserVersion: 'test-version',
        route: '/software',
        scenario: 'baseline',
        viewport: { width: 390, height: 844 },
        steps: stepsFor('photography-series-album-return'),
        observations: [
          {
            checkId: 'journey',
            engine: 'chromium',
            flowId: 'photography-series-album-return',
            status: 'PASS',
            reason: null,
            metrics: { axeInitial: 'PASS', axeOverlay: 'PASS' },
          },
        ],
      },
    ],
  };
  const input = { report: journeyReport, catalog: { checks: [journeyCheck] }, engine: 'chromium' };
  expect(observationsFromBrowser(input)).toMatchObject([{ checkId: 'journey', status: 'PASS' }]);
  for (const override of [
    { scenario: 'journey-photo-error' },
    { viewport: { width: 1440, height: 900 } },
    { engine: 'webkit' },
    { steps: [] },
    {
      steps: [
        { id: 'open', status: 'PASS' },
        { id: 'target', status: 'NOT_RUN', reason: 'Previous step failed' },
      ],
    },
    {
      observations: [
        {
          checkId: 'journey',
          engine: 'chromium',
          flowId: 'photography-series-album-return',
          status: 'PASS',
          reason: null,
          metrics: { axeInitial: null, axeOverlay: [] },
        },
      ],
    },
  ]) {
    const changed = { ...journeyReport, journeys: [{ ...journeyReport.journeys[0], ...override }] };
    const result = observationsFromBrowser({ ...input, report: changed });
    expect(result.every(item => item.status !== 'PASS')).toBe(true);
  }
});

test('journeys require a valid browser result, exact engine and non-empty browser version', () => {
  const check = {
    id: 'journey',
    area: 'journeys',
    route: '/software',
    flowId: 'global-navigation',
    state: 'normal',
    engines: ['chromium'],
    sourceSuite: 'browser-chromium',
    sourceCase: 'journey@390x844:baseline',
    required: true,
    manual: false,
  };
  const validRun = {
    engine: 'chromium',
    browser: 'chromium (chrome)',
    browserVersion: '155.0',
    route: '/software',
    scenario: 'baseline',
    viewport: { width: 390, height: 844 },
    steps: stepsFor(check.flowId),
    observations: [
      {
        checkId: check.id,
        engine: 'chromium',
        flowId: check.flowId,
        status: 'PASS',
        metrics: { axeStatus: 'PASS' },
      },
    ],
  };
  const valid = { ...report, browser: 'chromium (chrome)', browserVersion: '155.0', journeys: [validRun] };
  expect(
    observationsFromBrowser({ report: valid, catalog: { checks: [check] }, engine: 'chromium' })[0].status,
  ).toBe('PASS');
  for (const override of [
    { result: 'UNKNOWN' },
    { engine: 'webkit' },
    { browser: 'firefox' },
    { browserVersion: '' },
    { browserVersion: undefined },
    { pages: [] },
    { errors: undefined },
  ]) {
    const result = observationsFromBrowser({
      report: { ...valid, ...override },
      catalog: { checks: [check] },
      engine: 'chromium',
    });
    expect(result).toMatchObject([{ status: 'UNVERIFIED', reason: expect.stringContaining('envelope') }]);
  }
});

test('live aggregation marks only the temporary envelope PASS and preserves the final report unchanged', () => {
  const running = { ...report, result: undefined };
  const live = journeyReportForLiveAggregation(running);
  expect(live.result).toBe('PASS');
  expect(running.result).toBeUndefined();
  const completedFailure = { ...report, result: 'FAIL' };
  expect(journeyReportForLiveAggregation(completedFailure)).toBe(completedFailure);
});

test('keeps explicit journey failure and scanner uncertainty distinct', () => {
  const journeyCheck = {
    id: 'journey',
    area: 'journeys',
    route: '/software',
    flowId: 'photography-series-album-return',
    state: 'normal',
    engines: ['chromium'],
    sourceSuite: 'browser-chromium',
    sourceCase: 'journey@390x844:baseline',
    required: true,
    manual: false,
  };
  const base = {
    engine: 'chromium',
    browser: 'chromium',
    browserVersion: 'test-version',
    route: '/software',
    scenario: 'baseline',
    viewport: { width: 390, height: 844 },
    steps: stepsFor('photography-series-album-return'),
    observations: [
      {
        checkId: 'journey',
        engine: 'chromium',
        flowId: 'photography-series-album-return',
        status: 'FAIL',
        reason: 'target missing',
      },
    ],
  };
  base.steps[0] = { ...base.steps[0], status: 'FAIL', reason: 'target missing' };
  expect(
    observationsFromBrowser({
      report: { ...report, journeys: [base] },
      catalog: { checks: [journeyCheck] },
      engine: 'chromium',
    })[0].status,
  ).toBe('FAIL');
  const unknownSteps = stepsFor('photography-series-album-return');
  unknownSteps[1] = { ...unknownSteps[1], status: 'UNVERIFIED', reason: 'scanner unavailable' };
  const unknown = {
    ...base,
    steps: unknownSteps,
    observations: [
      {
        checkId: 'journey',
        engine: 'chromium',
        flowId: 'photography-series-album-return',
        status: 'UNVERIFIED',
        reason: 'scanner unavailable',
        metrics: { axeInitial: 'UNVERIFIED', axeOverlay: 'UNVERIFIED' },
      },
    ],
  };
  expect(
    observationsFromBrowser({
      report: { ...report, journeys: [unknown] },
      catalog: { checks: [journeyCheck] },
      engine: 'chromium',
    })[0].status,
  ).toBe('UNVERIFIED');
});

test('axe violations fail software and global journeys while scanner errors stay unverified', () => {
  const checks = ['home-software-about-contact', 'global-navigation'].map(flowId => ({
    id: flowId,
    area: 'journeys',
    route: '/software',
    flowId,
    state: 'normal',
    engines: ['chromium'],
    sourceSuite: 'browser-chromium',
    sourceCase: 'journey@390x844:baseline',
    required: true,
    manual: false,
  }));
  for (const check of checks) {
    const run = {
      engine: 'chromium',
      browser: 'chromium',
      browserVersion: 'test-version',
      route: '/software',
      scenario: 'baseline',
      viewport: { width: 390, height: 844 },
      steps: stepsFor(check.flowId),
      observations: [
        {
          checkId: check.id,
          engine: 'chromium',
          flowId: check.flowId,
          status: 'UNVERIFIED',
          reason: 'Journey axe scan evidence is incomplete',
          metrics: { axeStatus: 'FAIL' },
        },
      ],
    };
    expect(
      observationsFromBrowser({
        report: { ...report, journeys: [run] },
        catalog: { checks: [check] },
        engine: 'chromium',
      })[0].status,
    ).toBe('FAIL');
    const unknown = {
      ...run,
      observations: [{ ...run.observations[0], metrics: { axeStatus: 'UNVERIFIED' } }],
    };
    expect(
      observationsFromBrowser({
        report: { ...report, journeys: [unknown] },
        catalog: { checks: [check] },
        engine: 'chromium',
      })[0].status,
    ).toBe('UNVERIFIED');
  }
});

test('required exact journey cells make missing or incomplete evidence fail runner aggregation', () => {
  const check = {
    id: 'journey',
    area: 'journeys',
    route: '/software',
    flowId: 'photography-series-album-return',
    state: 'normal',
    engines: ['chromium'],
    sourceSuite: 'browser-chromium',
    sourceCase: 'journey@390x844:baseline',
    required: true,
    manual: false,
  };
  const catalog = { checks: [check] };
  const identity = {
    engine: 'chromium',
    browser: 'chromium',
    browserVersion: 'test-version',
    route: '/software',
    scenario: 'baseline',
    viewport: { width: 390, height: 844 },
  };
  const pass = {
    ...identity,
    steps: stepsFor(check.flowId),
    observations: [
      {
        checkId: check.id,
        engine: 'chromium',
        flowId: check.flowId,
        status: 'PASS',
        metrics: { axeInitial: 'PASS', axeOverlay: 'PASS' },
      },
    ],
  };
  const completeReport = { ...report, journeys: [pass] };
  expect(
    requiredJourneyFailures({
      report: completeReport,
      catalog,
      engine: 'chromium',
      route: '/software',
      scenario: 'baseline',
      viewport: identity.viewport,
    }),
  ).toEqual([]);
  expect(
    observationsFromBrowser({
      report: {
        ...completeReport,
        journeys: [{ ...pass, steps: [{ id: 'open', flow: check.flowId, status: 'PASS' }] }],
      },
      catalog,
      engine: 'chromium',
    })[0],
  ).toMatchObject({ status: 'UNVERIFIED', reason: expect.stringContaining('step IDs') });
  const incompleteSteps = stepsFor(check.flowId);
  incompleteSteps[incompleteSteps.length - 1] = {
    ...incompleteSteps.at(-1),
    status: 'NOT_RUN',
    reason: 'prior step failed',
  };
  const incomplete = { ...pass, steps: incompleteSteps };
  expect(
    requiredJourneyFailures({
      report: { ...report, journeys: [incomplete] },
      catalog,
      engine: 'chromium',
      route: '/software',
      scenario: 'baseline',
      viewport: identity.viewport,
    }),
  ).toMatchObject([{ checkId: 'journey', status: 'UNVERIFIED' }]);
  expect(
    requiredJourneyFailures({
      report: { ...report, journeys: [] },
      catalog,
      engine: 'chromium',
      route: '/software',
      scenario: 'baseline',
      viewport: identity.viewport,
    }),
  ).toMatchObject([{ checkId: 'journey', status: 'UNVERIFIED' }]);
  expect(
    observationsFromBrowser({
      report: { ...completeReport, journeys: [{ ...pass, steps: pass.steps.slice(0, -1) }] },
      catalog,
      engine: 'chromium',
    })[0],
  ).toMatchObject({ status: 'UNVERIFIED', reason: expect.stringContaining('step IDs') });
  expect(
    observationsFromBrowser({
      report: {
        ...completeReport,
        journeys: [{ ...pass, steps: [...pass.steps.slice(0, -1), pass.steps[0]] }],
      },
      catalog,
      engine: 'chromium',
    })[0],
  ).toMatchObject({ status: 'UNVERIFIED', reason: expect.stringContaining('step IDs') });
});

test('a failure in one flow does not poison independent flows in the same browser run', () => {
  const software = {
    id: 'software-flow',
    area: 'journeys',
    route: '/software',
    flowId: 'home-software-about-contact',
    state: 'normal',
    engines: ['chromium'],
    sourceSuite: 'browser-chromium',
    sourceCase: 'journey@390x844:baseline',
    required: true,
    manual: false,
  };
  const photo = { ...software, id: 'photo-flow', flowId: 'photography-series-album-return' };
  const softwareSteps = stepsFor(software.flowId);
  softwareSteps[2] = { ...softwareSteps[2], status: 'FAIL', reason: 'missing target' };
  const run = {
    engine: 'chromium',
    browser: 'chromium',
    browserVersion: 'test-version',
    route: '/software',
    scenario: 'baseline',
    viewport: { width: 390, height: 844 },
    steps: [...softwareSteps, ...stepsFor(photo.flowId), ...stepsFor('global-navigation')],
    observations: [
      {
        checkId: software.id,
        engine: 'chromium',
        flowId: software.flowId,
        status: 'FAIL',
        reason: 'missing target',
      },
      {
        checkId: photo.id,
        engine: 'chromium',
        flowId: photo.flowId,
        status: 'PASS',
        reason: null,
        metrics: { axeInitial: 'PASS', axeOverlay: 'PASS' },
      },
    ],
  };
  const result = observationsFromBrowser({
    report: { ...report, journeys: [run] },
    catalog: { checks: [software, photo] },
    engine: 'chromium',
  });
  expect(result.find(item => item.checkId === software.id).status).toBe('FAIL');
  expect(result.find(item => item.checkId === photo.id).status).toBe('PASS');
});
