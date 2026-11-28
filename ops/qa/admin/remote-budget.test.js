import { describe, expect, test } from 'vitest';
import { evaluateRemoteBudget, REMOTE_BUDGET_BYTES } from './remote-budget.js';

const now = new Date('2026-10-12T12:00:00Z');
const evidence = {
  schemaVersion: 1, source: 'account-usage-review', measuredAt: '2026-10-12T11:55:00Z',
  currentBytes: 700_000_000, estimatedUploadBytes: 200_000_000, overheadBytes: 50_000_000,
  budgetBytes: REMOTE_BUDGET_BYTES,
};

describe('evaluateRemoteBudget', () => {
  test('reserves room for current usage, upload estimate, and metadata overhead', () => {
    expect(evaluateRemoteBudget({ evidence, now })).toMatchObject({ status: 'PASS', projectedBytes: 950_000_000,
      budgetBytes: REMOTE_BUDGET_BYTES });
    expect(evaluateRemoteBudget({ evidence: { ...evidence, estimatedUploadBytes: 300_000_000 }, now }).reasons)
      .toContain('BUDGET_INSUFFICIENT');
  });

  test('blocks missing, stale, or malformed budget observations', () => {
    expect(evaluateRemoteBudget({ now }).status).toBe('BLOCKED');
    expect(evaluateRemoteBudget({ evidence: { ...evidence, measuredAt: '2026-10-12T11:00:00Z' }, now }).reasons)
      .toContain('BUDGET_MEASUREMENT_STALE');
    expect(evaluateRemoteBudget({ evidence: { ...evidence, currentBytes: -1 }, now }).reasons)
      .toContain('BUDGET_COUNTS_INVALID');
  });
});
