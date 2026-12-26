import { describe, expect, it } from 'vitest';
import { observationsFromVisual } from './visual-adapter.js';
import { VISUAL_CASES } from '../visual/cases.js';

const catalog = {
  schemaVersion: 1,
  checks: [
    {
      id: 'visual-home',
      area: 'visual',
      route: '/software',
      flowId: 'home',
      state: 'page',
      engines: ['chromium'],
      sourceSuite: 'visual',
      sourceCase: 'software-index-390x844',
      required: true,
      manual: false,
    },
    {
      id: 'geometry-home',
      area: 'visual',
      route: '/software',
      flowId: 'home',
      state: 'page',
      engines: ['chromium'],
      sourceSuite: 'visual',
      sourceCase: 'geometry@390x844:software-index-390x844',
      required: true,
      manual: false,
    },
  ],
};
const report = (overrides = {}) => ({
  schemaVersion: 1,
  mode: 'compare',
  result: 'PASS',
  environmentId: 'env-a',
  baselineApproved: true,
  baselineEnvironmentId: 'env-a',
  fonts: { digest: 'font-a' },
  browserBuilds: { chromium: '155' },
  cases: [{ engine: 'chromium', name: 'software-index-390x844', status: 'PASS', reason: null }],
  geometry: [
    {
      engine: 'chromium',
      name: 'software-index-390x844',
      route: '/software',
      state: 'page',
      viewport: { width: 390, height: 844 },
      document: { clientWidth: 390, scrollWidth: 390, scrollHeight: 1200 },
      boundingBox: { x: 0, y: 0, width: 390, height: 1200 },
      status: 'PASS',
    },
  ],
  ...overrides,
});

describe('visual coverage adapter', () => {
  it('never treats a captured PNG or candidate as an approved pixel comparison', () => {
    const observations = observationsFromVisual({
      report: report({
        mode: 'capture',
        result: 'CAPTURED',
        candidateFiles: [{ path: 'candidate/chromium/software-index-390x844.png' }],
      }),
      catalog,
    });
    expect(observations.find(item => item.checkId === 'visual-home').status).toBe('UNVERIFIED');
  });

  it('passes a completed exact pixel comparison with approved matching environment', () => {
    const observations = observationsFromVisual({
      report: report(),
      catalog,
      suiteOutcome: { status: 'PASS', exitCode: 0, timedOut: false },
    });
    expect(observations.find(item => item.checkId === 'visual-home').status).toBe('PASS');
  });

  it('maps album entry navigation to its exact observed route and rejects a different slug', () => {
    const album = VISUAL_CASES.find(item => item.name === 'album-390x844');
    expect(album).toMatchObject({ route: '/fotografia', evidenceRoute: '/qa-photo-1', state: 'album' });
    const albumCatalog = {
      schemaVersion: 1,
      checks: [
        {
          ...catalog.checks[0],
          id: 'visual-album',
          route: '/qa-photo-1',
          state: 'album',
          sourceCase: album.name,
        },
        {
          ...catalog.checks[1],
          id: 'geometry-album',
          route: '/qa-photo-1',
          state: 'album',
          sourceCase: 'geometry@390x844:album-390x844',
        },
      ],
    };
    const measured = {
      engine: 'chromium',
      name: album.name,
      route: '/qa-photo-1',
      state: 'album',
      viewport: { width: 390, height: 844 },
      document: { clientWidth: 390, scrollWidth: 390, scrollHeight: 1422 },
      boundingBox: { x: 8, y: 8, width: 374, height: 828 },
      status: 'PASS',
    };
    const matching = observationsFromVisual({
      report: report({
        cases: [{ engine: 'chromium', name: album.name, status: 'PASS', reason: null }],
        geometry: [measured],
      }),
      catalog: albumCatalog,
      suiteOutcome: { status: 'PASS', exitCode: 0, timedOut: false },
    });
    expect(matching.map(item => item.status)).toEqual(['PASS', 'PASS']);
    const wrongSlug = observationsFromVisual({
      report: report({ geometry: [{ ...measured, route: '/qa-photo-2' }] }),
      catalog: albumCatalog,
      suiteOutcome: { status: 'PASS', exitCode: 0, timedOut: false },
    });
    expect(wrongSlug.find(item => item.checkId === 'geometry-album').status).toBe('UNVERIFIED');
  });

  it('rejects unknown report schemas even if raw per-case status says PASS', () => {
    const observations = observationsFromVisual({
      report: report({ schemaVersion: 2 }),
      catalog,
      suiteOutcome: { status: 'PASS', exitCode: 0, timedOut: false },
    });
    expect(observations.find(item => item.checkId === 'visual-home').status).toBe('UNVERIFIED');
  });

  it('preserves an exact per-case diff failure', () => {
    const observations = observationsFromVisual({
      report: report({
        result: 'FAIL',
        cases: [
          {
            engine: 'chromium',
            name: 'software-index-390x844',
            status: 'FAIL',
            reason: 'Screenshot comparison failed',
          },
        ],
      }),
      catalog,
    });
    expect(observations.find(item => item.checkId === 'visual-home')).toMatchObject({
      status: 'FAIL',
      reason: 'Screenshot comparison failed',
    });
  });

  it('does not pass visual evidence when the approved environment fingerprint differs', () => {
    const observations = observationsFromVisual({
      report: report({ baselineEnvironmentId: 'env-other' }),
      catalog,
    });
    expect(observations.find(item => item.checkId === 'visual-home').status).toBe('UNVERIFIED');
  });

  it('requires one exact route, state, viewport and engine result', () => {
    const missing = observationsFromVisual({ report: report({ cases: [] }), catalog });
    const duplicate = observationsFromVisual({
      report: report({ cases: [report().cases[0], report().cases[0]] }),
      catalog,
    });
    expect(missing.find(item => item.checkId === 'visual-home').status).toBe('UNVERIFIED');
    expect(duplicate.find(item => item.checkId === 'visual-home').status).toBe('UNVERIFIED');
  });

  it('passes geometry only from a unique exact browser measurement', () => {
    const base = observationsFromVisual({ report: report({ mode: 'capture', result: 'CAPTURED' }), catalog });
    expect(base.find(item => item.checkId === 'geometry-home')).toMatchObject({
      status: 'PASS',
      metrics: { clientWidth: 390, scrollWidth: 390, boundingBox: { width: 390, height: 1200 } },
    });
    const absent = observationsFromVisual({ report: report({ geometry: [] }), catalog });
    expect(absent.find(item => item.checkId === 'geometry-home').status).toBe('UNVERIFIED');
    const malformed = observationsFromVisual({
      report: report({ geometry: [{ ...report().geometry[0], boundingBox: null }] }),
      catalog,
    });
    expect(malformed.find(item => item.checkId === 'geometry-home').status).toBe('UNVERIFIED');
    const wrongRoute = observationsFromVisual({
      report: report({ geometry: [{ ...report().geometry[0], route: '/about' }] }),
      catalog,
    });
    expect(wrongRoute.find(item => item.checkId === 'geometry-home').status).toBe('UNVERIFIED');
    const wrongViewport = observationsFromVisual({
      report: report({ geometry: [{ ...report().geometry[0], viewport: { width: 390, height: 900 } }] }),
      catalog,
    });
    expect(wrongViewport.find(item => item.checkId === 'geometry-home').status).toBe('UNVERIFIED');
    const overflowBeyondClient = observationsFromVisual({
      report: report({
        geometry: [
          { ...report().geometry[0], document: { clientWidth: 375, scrollWidth: 390, scrollHeight: 1200 } },
        ],
      }),
      catalog,
    });
    expect(overflowBeyondClient.find(item => item.checkId === 'geometry-home').status).toBe('FAIL');
  });

  it('requires successful completion for measured geometry PASS', () => {
    const observations = observationsFromVisual({
      report: report({ mode: 'capture', result: 'CAPTURED' }),
      catalog,
      suiteOutcome: { status: 'UNVERIFIED', exitCode: 0, timedOut: true },
    });
    expect(observations.find(item => item.checkId === 'geometry-home').status).toBe('UNVERIFIED');
    const completedCapture = observationsFromVisual({
      report: report({ mode: 'capture', result: 'CAPTURED' }),
      catalog,
      suiteOutcome: { status: 'UNVERIFIED', exitCode: 3, timedOut: false },
    });
    expect(completedCapture.find(item => item.checkId === 'geometry-home').status).toBe('PASS');
  });

  it('does not bind raw visual PASS to a failed or timed out suite outcome', () => {
    const observations = observationsFromVisual({
      report: report(),
      catalog,
      suiteOutcome: { status: 'UNVERIFIED', exitCode: 0, timedOut: true },
    });
    expect(observations.find(item => item.checkId === 'visual-home').status).toBe('UNVERIFIED');
  });
});
