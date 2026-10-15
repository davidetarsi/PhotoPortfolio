import { expect, test } from 'vitest';
import { buildQualityReport, compareQualityReports } from './model.js';

const manifest = { runId: 'run-a', sha: 'a'.repeat(40), status: 'PASS' };
const catalog = { schemaVersion: 1, checks: [
  { id: 'required', area: 'functional', route: '/', flowId: 'home', state: 'normal', engines: ['chromium'], sourceSuite: 'browser-chromium', sourceCase: 'baseline@390x844', required: true, manual: false },
  { id: 'optional', area: 'human', route: '/', flowId: 'review', state: 'review', engines: ['human'], sourceSuite: 'gap', sourceCase: 'gap', required: false, manual: true },
] };
const environment = { os: 'linux', arch: 'x64', node: 'v22', engineVersions: { chromium: '1' }, viewportPolicy: 'fixed', fontPolicy: 'fixture', fixtureDigest: 'fixture-a', buildMode: 'preview', cachePolicy: 'cold', toolVersions: { vitest: '1' }, catalogDigest: 'catalog-a' };
const obs = (status, extra = {}) => ({ checkId: 'required', engine: 'chromium', status, reason: status === 'PASS' ? null : 'because', evidencePaths: [], metrics: null, ...extra });

test('required cells without observations stay UNVERIFIED and optional gaps stay visible', () => {
  const report = buildQualityReport({ manifest, catalog, environment, observations: [] });
  expect(report.coverageStatus).toBe('UNVERIFIED');
  expect(report.cells).toHaveLength(2);
  expect(report.cells.find(cell => cell.checkId === 'required').status).toBe('UNVERIFIED');
  expect(report.cells.find(cell => cell.checkId === 'optional').status).toBe('NOT_RUN');
  expect(report.coreStatus).toBe('PASS');
});

test('preserves null reason on an observed PASS', () => {
  const report = buildQualityReport({ manifest, catalog, environment, observations: [obs('PASS')] });
  expect(report.cells.find(cell => cell.checkId === 'required').reason).toBeNull();
});

test('duplicate, unknown, malformed, and unsupported N/A observations invalidate collection', () => {
  for (const observations of [
    [obs('PASS'), obs('PASS')],
    [obs('PASS', { checkId: 'unknown' })],
    [obs('PASS', { metrics: [] })],
    [obs('NOT_APPLICABLE', { reason: 'convenient' })],
  ]) expect(() => buildQualityReport({ manifest, catalog, environment, observations })).toThrow();
});

test('empty catalog cannot claim complete coverage', () => {
  expect(() => buildQualityReport({ manifest, catalog: { schemaVersion: 1, checks: [] }, environment, observations: [] })).toThrow(/empty coverage catalog/i);
});

test('status precedence preserves cancellation and exposes a core PASS with coverage failure', () => {
  expect(buildQualityReport({ manifest, catalog, environment, observations: [obs('CANCELLED', { reason: 'stopped' })] }).coverageStatus).toBe('CANCELLED');
  const failed = buildQualityReport({ manifest, catalog, environment, observations: [obs('FAIL', { reason: 'broken' })] });
  expect(failed.coverageStatus).toBe('FAIL');
  expect(failed.coreStatus).toBe('PASS');
});

test('comparison requires matching non-null environment and catalog metadata', () => {
  const previous = buildQualityReport({ manifest, catalog, environment, observations: [obs('PASS')] });
  const current = buildQualityReport({ manifest: { ...manifest, runId: 'run-b' }, catalog, environment, observations: [obs('FAIL', { reason: 'changed' })] });
  expect(compareQualityReports({ previous, current }).status).toBe('COMPARABLE');
  expect(compareQualityReports({ previous, current: { ...current, environment: { ...current.environment, fontPolicy: 'other' } } }).status).toBe('UNVERIFIED');
  expect(compareQualityReports({ previous, current: { ...current, environment: { ...current.environment, fixtureDigest: null } } }).status).toBe('UNVERIFIED');
  expect(compareQualityReports({ previous, current: { ...current, environment: { ...current.environment, buildMode: 'production' } } }).status).toBe('UNVERIFIED');
  expect(compareQualityReports({ previous, current: { ...current, environment: { ...current.environment, engineVersions: { chromium: '2' } } } }).status).toBe('UNVERIFIED');
  expect(compareQualityReports({ previous, current: { ...current, environment: { ...current.environment, toolVersions: { vitest: ['1', null] } } } }).status).toBe('UNVERIFIED');
});
