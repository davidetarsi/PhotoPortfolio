import { describe, expect, it } from 'vitest';
import exampleReceipt from '../../../docs/qa/quality-human-receipt.example.json' with { type: 'json' };
import qualityCatalog from '../../../docs/qa/quality-catalog.json' with { type: 'json' };
import { observationsFromHumanReceipt } from './human-receipt.js';
import { buildQualityReport } from './model.js';

const sha = 'a'.repeat(40);
const approvedTaskIds = ['software-project-value', 'photography-open-photo'];
const receipt = {
  schemaVersion: 1,
  sha,
  checkedAt: '2026-10-16T09:30:00Z',
  reviewerAlias: 'reviewer-a',
  device: { type: 'desktop', model: 'MacBook Air', osVersion: 'macOS 26.0', emulated: false },
  browser: { name: 'Chrome', version: '155.0.8059.84' },
  assistiveTool: null,
  zoom: 100,
  taskId: 'software-project-value',
  outcome: 'completed',
  notes: 'Ha trovato un progetto e ne ha descritto lo scopo; nessun errore.',
};
const expectedMetadata = outcome => ({
  checkedAt: receipt.checkedAt,
  reviewerAlias: receipt.reviewerAlias,
  device: receipt.device,
  browser: receipt.browser,
  assistiveTool: receipt.assistiveTool,
  zoom: receipt.zoom,
  outcome,
  notes: receipt.notes,
});

describe('observationsFromHumanReceipt', () => {
  it('maps an approved completed task to its manual human catalog cell', () => {
    const [observation] = observationsFromHumanReceipt({ receipt, expectedSha: sha, approvedTaskIds });

    expect(observation).toMatchObject({
      checkId: 'human.software-project-value',
      engine: 'human',
      status: 'PASS',
      reason: null,
      evidencePaths: [],
      metrics: expectedMetadata('completed'),
    });
  });

  it('keeps approved tasks without receipts as NOT_RUN', () => {
    const observations = observationsFromHumanReceipt({ receipt: null, expectedSha: sha, approvedTaskIds });

    expect(observations).toEqual(
      approvedTaskIds.map(taskId => ({
        checkId: `human.${taskId}`,
        engine: 'human',
        status: 'NOT_RUN',
        reason: 'No receipt was supplied for this approved task',
        evidencePaths: [],
        metrics: null,
      })),
    );
  });

  it('uses a synthetic blocked example that validates against the documented schema', () => {
    const [observation] = observationsFromHumanReceipt({
      receipt: exampleReceipt,
      expectedSha: exampleReceipt.sha,
      approvedTaskIds,
    });

    expect(observation).toMatchObject({
      checkId: 'human.software-project-value',
      status: 'BLOCKED',
      metrics: {
        outcome: 'blocked',
        notes: 'Esempio, non prova eseguita',
        device: { type: 'desktop' },
        browser: { name: 'Chrome' },
        assistiveTool: null,
        zoom: 100,
      },
    });
  });

  it('maps blocked and abandoned outcomes while retaining minimized task provenance', () => {
    const blocked = observationsFromHumanReceipt({
      receipt: { ...receipt, outcome: 'blocked' },
      expectedSha: sha,
      approvedTaskIds,
    });
    const abandoned = observationsFromHumanReceipt({
      receipt: { ...receipt, outcome: 'abandoned' },
      expectedSha: sha,
      approvedTaskIds,
    });

    expect(blocked[0]).toMatchObject({
      status: 'BLOCKED',
      reason: 'The participant could not complete this task',
      metrics: expectedMetadata('blocked'),
    });
    expect(abandoned[0]).toMatchObject({
      status: 'CANCELLED',
      reason: 'The participant abandoned this task',
      metrics: expectedMetadata('abandoned'),
    });
    expect(blocked[0].checkId).toBe('human.software-project-value');
  });

  it('keeps human outcomes as human findings in the QX1 report without closing global gates', () => {
    const observations = observationsFromHumanReceipt({
      receipt: { ...receipt, outcome: 'blocked' },
      expectedSha: sha,
      approvedTaskIds,
    });
    const report = buildQualityReport({
      manifest: { runId: 'human-run', sha, status: 'PASS' },
      catalog: qualityCatalog,
      observations,
      environment: {
        os: 'macOS',
        arch: 'arm64',
        node: 'v22',
        engineVersions: {},
        viewportPolicy: 'manual',
        fontPolicy: 'not-applicable',
        fixtureDigest: 'none',
        buildMode: 'preview',
        cachePolicy: 'not-applicable',
        toolVersions: { vitest: '4' },
        catalogDigest: 'catalog-a',
      },
    });
    const finding = report.findings.find(item => item.checkId === 'human.software-project-value');

    expect(finding).toMatchObject({ kind: 'human', summary: 'human: BLOCKED (/software, human)' });
    expect(report.coreStatus).toBe('PASS');
    expect(report.coverageStatus).toBe('BLOCKED');
  });

  it.each([
    ['SHA mismatch', { sha: 'b'.repeat(40) }],
    ['unexpected receipt key', { extra: 'value' }],
    ['invalid timestamp', { checkedAt: 'yesterday' }],
    ['impossible calendar date', { checkedAt: '2026-02-31T09:30:00Z' }],
    ['unapproved task', { taskId: 'other-task' }],
    ['missing outcome', { outcome: undefined }],
    ['simulated device', { device: { ...receipt.device, emulated: true } }],
    ['unexpected nested device key', { device: { ...receipt.device, serialNumber: 'private' } }],
    ['missing browser version', { browser: { name: 'Chrome' } }],
    ['invalid zoom', { zoom: 0 }],
    ['email in notes', { notes: 'Contatto davide@example.test' }],
    ['URL in notes', { notes: 'Pagina https://example.test/profilo' }],
    ['bare domain in notes', { notes: 'Pagina example.test/profilo' }],
    ['IP in notes', { notes: 'Indirizzo 192.0.2.10' }],
    ['IPv6 in notes', { notes: 'Indirizzo 2001:db8::1' }],
    ['phone number in notes', { notes: 'Numero +39 333 1234567' }],
  ])('rejects %s with a generic error that does not echo receipt data', (_label, change) => {
    const changed = { ...receipt, ...change };
    if (Object.hasOwn(change, 'outcome') && change.outcome === undefined) delete changed.outcome;

    try {
      observationsFromHumanReceipt({ receipt: changed, expectedSha: sha, approvedTaskIds });
      throw new Error('Expected invalid receipt to be rejected');
    } catch (error) {
      expect(error).toBeInstanceOf(TypeError);
      expect(error.message).toBe('Invalid human receipt');
      expect(error.message).not.toContain('davide@example.test');
      expect(error.message).not.toContain('192.0.2.10');
    }
  });

  it('requires the requested approved tasks to map to unique manual human catalog checks', () => {
    expect(() =>
      observationsFromHumanReceipt({ receipt: null, expectedSha: sha, approvedTaskIds: ['unknown'] }),
    ).toThrow('Invalid human receipt');
    expect(() =>
      observationsFromHumanReceipt({
        receipt: null,
        expectedSha: sha,
        approvedTaskIds: ['software-project-value', 'software-project-value'],
      }),
    ).toThrow('Invalid human receipt');
    expect(() =>
      observationsFromHumanReceipt({ receipt: null, expectedSha: sha, approvedTaskIds: ['gap'] }),
    ).toThrow('Invalid human receipt');
  });

  it('rejects dates whose day does not exist in the stated month', () => {
    expect(() =>
      observationsFromHumanReceipt({
        receipt: { ...receipt, checkedAt: '2026-02-31T09:30:00Z' },
        expectedSha: sha,
        approvedTaskIds,
      }),
    ).toThrow('Invalid human receipt');
  });

  it('rejects bare domains and paths in notes', () => {
    expect(() =>
      observationsFromHumanReceipt({
        receipt: { ...receipt, notes: 'Pagina example.test/profilo' },
        expectedSha: sha,
        approvedTaskIds,
      }),
    ).toThrow('Invalid human receipt');
  });

  it('does not infer real device authenticity from self-reported fields', () => {
    const observations = observationsFromHumanReceipt({
      receipt: { ...receipt, device: { ...receipt.device, model: 'Custom device label', emulated: false } },
      expectedSha: sha,
      approvedTaskIds,
    });

    expect(observations[0].status).toBe('PASS');
    expect(observations[0].metrics.deviceVerified).toBeUndefined();
  });

  it('accepts an optional declared accessibility profile without interpreting it as H4 acceptance', () => {
    const [observation] = observationsFromHumanReceipt({
      receipt: {
        ...receipt,
        device: { type: 'phone', model: 'iPhone example', osVersion: 'iOS 26.0', emulated: false },
        browser: { name: 'Safari', version: '26.0' },
        assistiveTool: { name: 'VoiceOver', version: '26.0' },
        zoom: 200,
      },
      expectedSha: sha,
      approvedTaskIds,
    });

    expect(observation).toMatchObject({
      status: 'PASS',
      metrics: {
        device: { type: 'phone' },
        browser: { name: 'Safari' },
        assistiveTool: { name: 'VoiceOver' },
        zoom: 200,
      },
    });
    expect(observation.metrics.h4Accepted).toBeUndefined();
  });

  it('accepts phone task sessions at zoom 100 and Chrome build-style versions', () => {
    const [observation] = observationsFromHumanReceipt({
      receipt: {
        ...receipt,
        device: { type: 'phone', model: 'Pixel', osVersion: 'Android 16.0', emulated: false },
        browser: { name: 'Chrome', version: '155.0.8059.84' },
      },
      expectedSha: sha,
      approvedTaskIds,
    });

    expect(observation).toMatchObject({
      status: 'PASS',
      metrics: { device: { type: 'phone' }, browser: { version: '155.0.8059.84' }, zoom: 100 },
    });
  });
});
