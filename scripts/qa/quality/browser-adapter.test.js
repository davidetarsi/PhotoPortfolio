import { expect, test } from 'vitest';
import { observationsFromBrowser } from './browser-adapter.js';

const catalog = { schemaVersion: 1, checks: [
  { id: 'functional', area: 'functional', route: '/', flowId: 'home', state: 'normal', engines: ['chromium'], sourceSuite: 'browser-chromium', sourceCase: 'baseline@390x844', required: true, manual: false },
  { id: 'a11y', area: 'accessibility', route: '/', flowId: 'home', state: 'normal', engines: ['chromium'], sourceSuite: 'browser-chromium', sourceCase: 'baseline@390x844', required: true, manual: false },
  { id: 'perf', area: 'performance', route: '/', flowId: 'home', state: 'normal', engines: ['chromium'], sourceSuite: 'browser-chromium', sourceCase: 'baseline@390x844', required: true, manual: false },
  { id: 'journey', area: 'journeys', route: '/', flowId: 'home', state: 'normal', engines: ['chromium'], sourceSuite: 'browser-chromium', sourceCase: 'baseline@390x844', required: true, manual: false },
] };
const report = { result: 'PASS', browser: 'chromium', errors: [], pages: [{ route: '/', scenario: 'baseline', viewport: { width: 390, height: 844 }, screenshot: 'home-390x844.png', smoke: true, axeViolations: [], keyboard: { operable: true, focusVisible: true, inViewport: true }, performance: { layoutShiftScore: 0.1 } }] };

test('maps only exact page evidence and never infers a journey pass', () => {
  const observations = observationsFromBrowser({ report, catalog, engine: 'chromium' });
  expect(observations.find(item => item.checkId === 'functional').status).toBe('PASS');
  expect(observations.find(item => item.checkId === 'functional').evidencePaths).toEqual(['browser-chromium/report.json', 'browser-chromium/home-390x844.png']);
  expect(observations.find(item => item.checkId === 'a11y').status).toBe('PASS');
  expect(observations.find(item => item.checkId === 'perf').metrics).toEqual({ layoutShiftScore: 0.1 });
  expect(observations.find(item => item.checkId === 'perf').status).toBe('UNVERIFIED');
  expect(observations.find(item => item.checkId === 'journey')).toBeUndefined();
});

test('empty or truncated pages and unexpected engines cannot produce PASS', () => {
  for (const input of [
    { report: { result: 'PASS', browser: 'chromium', errors: [], pages: [] }, catalog, engine: 'chromium' },
    { report: { result: 'UNVERIFIED', browser: 'chromium', errors: [], pages: report.pages }, catalog, engine: 'chromium' },
    { report, catalog, engine: 'webkit' },
  ]) expect(observationsFromBrowser(input).every(item => item.status !== 'PASS')).toBe(true);
});

test('missing performance metric remains null', () => {
  const noMetric = { ...report, pages: [{ ...report.pages[0], performance: {} }] };
  expect(observationsFromBrowser({ report: noMetric, catalog, engine: 'chromium' }).find(item => item.checkId === 'perf').metrics).toBeNull();
});

test('keeps explicit page failures when another page fails the browser report', () => {
  const failedReport = { ...report, result: 'FAIL', errors: ['a different page failed'], pages: [{ ...report.pages[0], smoke: false }] };
  expect(observationsFromBrowser({ report: failedReport, catalog, engine: 'chromium' }).find(item => item.checkId === 'functional').status).toBe('FAIL');
});

test('accessibility PASS needs both axe and keyboard focus evidence', () => {
  const noFocusEvidence = { ...report, pages: [{ ...report.pages[0], keyboard: undefined }] };
  const noFocus = observationsFromBrowser({ report: noFocusEvidence, catalog, engine: 'chromium' });
  expect(noFocus.find(item => item.checkId === 'a11y').status).toBe('UNVERIFIED');
  const failedFocus = { ...report, pages: [{ ...report.pages[0], keyboard: { operable: true, focusVisible: false, inViewport: true } }] };
  expect(observationsFromBrowser({ report: failedFocus, catalog, engine: 'chromium' }).find(item => item.checkId === 'a11y').status).toBe('FAIL');
  const inoperable = { ...report, pages: [{ ...report.pages[0], keyboard: { operable: false } }] };
  expect(observationsFromBrowser({ report: inoperable, catalog, engine: 'chromium' }).find(item => item.checkId === 'a11y').status).toBe('FAIL');
});

test('duplicate route and viewport pages are ambiguous and cannot pass', () => {
  const duplicate = { ...report, pages: [...report.pages, { ...report.pages[0], smoke: false }] };
  expect(observationsFromBrowser({ report: duplicate, catalog, engine: 'chromium' })).toEqual([]);
});
