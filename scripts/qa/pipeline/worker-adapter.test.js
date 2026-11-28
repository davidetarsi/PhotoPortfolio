import { expect, test } from 'vitest';
import { normalizeWorkerReport } from './adapters.js';

const timestamp = '2026-10-12T00:00:00.000Z';
function engine(name, overrides = {}) {
  return {
    engine: name,
    status: 'PASS',
    exitCode: 0,
    stats: { passed: 2, failed: 0, skipped: 0 },
    evidence: {
      contactPost: true,
      contactPostHasQaToken: true,
      publicApi: true,
      siteverifyMockHits: 1,
      notificationMockHits: 1,
      privateMessageStored: true,
      publicBucketClean: true,
      harnessClosed: true,
      portClosed: true,
      nativeHttpsOrigin: true,
      browserWorkerRequestsHttps: true,
      browserWorkerOriginMatches: true,
      cspUpgradedWorkerRequests: [],
    },
    ...overrides,
  };
}
function input(report, exitCode = 0) {
  return { id: 'worker', exitCode, report, startedAt: timestamp, finishedAt: timestamp, artifacts: [] };
}

test('normalizes complete Chromium and WebKit Worker evidence as worker PASS', () => {
  const report = {
    schemaVersion: 1,
    result: 'PASS',
    engines: [engine('chromium'), engine('webkit')],
    errors: [],
  };
  expect(normalizeWorkerReport(input(report))).toMatchObject({
    id: 'worker',
    status: 'PASS',
    stats: { passed: 4, failed: 0, skipped: 0 },
  });
});

test('keeps browser traffic outside the registered HTTPS origin UNVERIFIED', () => {
  const report = {
    schemaVersion: 1,
    result: 'PASS',
    engines: [
      engine('chromium', { evidence: { ...engine('chromium').evidence, browserWorkerOriginMatches: false } }),
      engine('webkit'),
    ],
    errors: [],
  };
  expect(normalizeWorkerReport(input(report)).status).toBe('UNVERIFIED');
});

test('keeps missing outbound mock evidence UNVERIFIED', () => {
  const report = {
    schemaVersion: 1,
    result: 'PASS',
    engines: [engine('chromium', { evidence: {} }), engine('webkit')],
    errors: [],
  };
  expect(normalizeWorkerReport(input(report)).status).toBe('UNVERIFIED');
});

test.each([
  ['siteverifyMockHits', undefined],
  ['notificationMockHits', undefined],
  ['siteverifyMockHits', 1.5],
  ['notificationMockHits', 1.5],
])('requires positive integer %s evidence', (field, value) => {
  const chromium = engine('chromium');
  const evidence = { ...chromium.evidence };
  if (value === undefined) delete evidence[field];
  else evidence[field] = value;
  const report = {
    schemaVersion: 1,
    result: 'PASS',
    engines: [engine('chromium', { evidence }), engine('webkit')],
    errors: [],
  };
  expect(normalizeWorkerReport(input(report)).status).toBe('UNVERIFIED');
});

test('does not pass a report whose engine process exited non-zero', () => {
  const report = {
    schemaVersion: 1,
    result: 'PASS',
    engines: [engine('chromium', { exitCode: 1 }), engine('webkit')],
    errors: [],
  };
  expect(normalizeWorkerReport(input(report)).status).toBe('UNVERIFIED');
});

test('keeps a browser POST without the QA Turnstile token UNVERIFIED', () => {
  const report = {
    schemaVersion: 1,
    result: 'PASS',
    engines: [
      engine('chromium', { evidence: { ...engine('chromium').evidence, contactPostHasQaToken: false } }),
      engine('webkit'),
    ],
    errors: [],
  };
  expect(normalizeWorkerReport(input(report)).status).toBe('UNVERIFIED');
});

test('does not normalize a failed Worker browser run to PASS', () => {
  const report = {
    schemaVersion: 1,
    result: 'FAIL',
    engines: [
      engine('chromium', { status: 'FAIL', exitCode: 1, stats: { passed: 1, failed: 1, skipped: 0 } }),
      engine('webkit'),
    ],
    errors: ['contact response failed'],
  };
  expect(normalizeWorkerReport(input(report, 1)).status).toBe('FAIL');
});

test('rejects duplicate browser engines and missing reports', () => {
  const duplicate = {
    schemaVersion: 1,
    result: 'PASS',
    engines: [engine('chromium'), engine('chromium')],
    errors: [],
  };
  expect(normalizeWorkerReport(input(duplicate)).status).toBe('UNVERIFIED');
  expect(normalizeWorkerReport(input(null)).status).toBe('UNVERIFIED');
});
