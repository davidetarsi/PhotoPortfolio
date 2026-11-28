import { describe, expect, test } from 'vitest';
import { validOperationalApproval } from './approval.js';

const valid = {
  schemaVersion: 1, approvalId: 'fixture', approvedBy: 'operator', approvedAt: '2026-10-12T12:00:00Z',
  planDigest: 'a'.repeat(64), recoveryConfirmed: true, maintenanceMode: 'defer',
  maintenanceReason: 'deferred', packageNames: [],
  offsite: { backend: 's3', registeredDestinationId: 'fixture-r2', retentionDays: 30 }, sourceTransfer: 'bundle',
};

describe('validOperationalApproval', () => {
  test.each([123, new Date('2026-10-12T12:00:00Z'), 'not-a-date', '2026-10-12'])
  ('rejects non-ISO approvedAt value %s', approvedAt => {
    expect(validOperationalApproval({ ...valid, approvedAt })).toBe(false);
  });

  test('rejects an approval without recovery confirmation', () => {
    expect(validOperationalApproval({ ...valid, recoveryConfirmed: false })).toBe(false);
  });
});
