import { describe, expect, test } from 'vitest';
import { evaluateReadiness } from './readiness.js';

const approval = {
  schemaVersion: 1,
  approvalId: 'synthetic-approval',
  approvedBy: 'test-owner',
  approvedAt: '2026-10-11T00:00:00Z',
  planDigest: 'a'.repeat(64),
  recoveryConfirmed: true,
  maintenanceMode: 'defer',
  maintenanceReason: 'Deferred pending live preflight.',
  packageNames: [],
  offsite: { backend: 's3', registeredDestinationId: 'synthetic-r2', retentionDays: 30 },
  sourceTransfer: 'bundle',
};

const evidence = {
  offsiteVerifiedAt: '2026-10-11T12:00:00Z',
  archiveSha256: 'b'.repeat(64),
  recoveryConfirmed: true,
  maintenanceAccepted: true,
  postBootVerified: false,
};

describe('evaluateReadiness', () => {
  test('blocks a 48-hour-old backup even if the timer and recovery are green', () => {
    const result = evaluateReadiness({
      approval,
      evidence: { ...evidence, offsiteVerifiedAt: '2026-10-09T12:00:00Z' },
      now: new Date('2026-10-11T12:00:00Z'),
      sourceArchiveSha256: evidence.archiveSha256,
      registeredDestination: { id: 'synthetic-r2', backend: 's3' },
    });

    expect(result.status).toBe('BLOCKED');
    expect(result.reasons).toContain('OFFSITE_STALE');
  });

  test('blocks missing recovery confirmation and a restored archive hash mismatch', () => {
    const missingRecovery = evaluateReadiness({
      approval: { ...approval, recoveryConfirmed: false }, evidence,
      now: new Date('2026-10-11T12:00:00Z'),
      sourceArchiveSha256: evidence.archiveSha256,
      registeredDestination: { id: 'synthetic-r2', backend: 's3' },
    });
    const mismatch = evaluateReadiness({
      approval, evidence, now: new Date('2026-10-11T12:00:00Z'),
      sourceArchiveSha256: 'c'.repeat(64),
      registeredDestination: { id: 'synthetic-r2', backend: 's3' },
    });

    expect(missingRecovery.reasons).toContain('RECOVERY_UNCONFIRMED');
    expect(mismatch.reasons).toContain('ARCHIVE_HASH_MISMATCH');
  });

  test('blocks unregistered destinations and malformed or repository-owned policy', () => {
    const unregistered = evaluateReadiness({
      approval, evidence, now: new Date('2026-10-11T12:00:00Z'),
      sourceArchiveSha256: evidence.archiveSha256,
      registeredDestination: { id: 'other-r2', backend: 's3' },
    });
    const policyInCheckout = evaluateReadiness({
      approval, evidence, now: new Date('2026-10-11T12:00:00Z'),
      sourceArchiveSha256: evidence.archiveSha256,
      registeredDestination: { id: 'synthetic-r2', backend: 's3' },
      approvalSource: 'repository',
    });
    const malformed = evaluateReadiness({
      approval: { ...approval, arbitraryCommand: 'rm -rf /' }, evidence,
      now: new Date('2026-10-11T12:00:00Z'),
      sourceArchiveSha256: evidence.archiveSha256,
      registeredDestination: { id: 'synthetic-r2', backend: 's3' },
    });

    expect(unregistered.reasons).toContain('DESTINATION_UNREGISTERED');
    expect(policyInCheckout.reasons).toContain('APPROVAL_NOT_OPERATOR_OWNED');
    expect(malformed.status).toBe('BLOCKED');
  });

  test('accepts a current verified backup only with explicit deferred-risk rationale', () => {
    const result = evaluateReadiness({
      approval, evidence, now: new Date('2026-10-11T12:00:00Z'),
      sourceArchiveSha256: evidence.archiveSha256,
      registeredDestination: { id: 'synthetic-r2', backend: 's3' },
      approvalSource: 'operator',
    });

    expect(result.status).toBe('PASS');
    expect(result.evidence.postBootVerified).toBe(false);
  });

  test('returns BLOCKED for an invalid clock instead of throwing', () => {
    const result = evaluateReadiness({ approval, evidence, now: 'not-a-clock',
      sourceArchiveSha256: evidence.archiveSha256,
      registeredDestination: { id: 'synthetic-r2', backend: 's3' }, approvalSource: 'operator' });
    expect(result.status).toBe('BLOCKED');
    expect(result.reasons).toContain('CLOCK_INVALID');
  });
});
