import { describe, expect, test } from 'vitest';
import { planRetention } from './retention.js';

const id = '00000000-0000-4000-8000-000000000001';
const validPolicy = { schemaVersion: 1, passDays: 7, otherTerminalDays: 30, maxBytes: 1_000_000_000, root: '/var/lib/portfolio-qa/runs', rootVerified: true, ancestorsVerified: true };
const oldPass = (overrides = {}) => ({ runId: id, sha: 'b'.repeat(40), verifiedSha: 'b'.repeat(40), finishedAt: '2026-09-01T00:00:00.000Z', status: 'PASS', hasPatch: false, delivered: true, path: `${validPolicy.root}/${id}`, metadataSha256: 'a'.repeat(64), verifiedMetadataSha256: 'a'.repeat(64), bytes: 100, ...overrides });

describe('planRetention', () => {
  test('uses the approved seven and thirty day windows and only plans quarantine', () => {
    const result = planRetention({ runs: [oldPass()], policy: validPolicy, now: new Date('2026-10-12T00:00:00Z') });
    expect(result.quarantine).toEqual([id]);
    expect(result.retain).toEqual([]);
    expect(result).toMatchObject({ blocked: false, dryRun: true, budgetBytes: 1_000_000_000, budgetStatus: 'UNVERIFIED' });
  });

  test('retains old undelivered work and never quarantines it', () => {
    const result = planRetention({ runs: [{ runId: id, finishedAt: '2026-09-01T00:00:00Z', hasPatch: true, delivered: false }], policy: { retentionDays: 7, maxBytes: 1_000_000 }, now: new Date('2026-10-11T00:00:00Z') });
    expect(result.retain).toContain(id);
    expect(result.quarantine).toHaveLength(0);
    expect(result.blocked).toBe(true);
  });

  test('protects active runs and the last valid backup', () => {
    const active = { ...oldPass(), runId: '00000000-0000-4000-8000-000000000002', status: 'RUNNING', finishedAt: null, path: `${validPolicy.root}/00000000-0000-4000-8000-000000000002` };
    const backup = { ...oldPass(), runId: '00000000-0000-4000-8000-000000000003', kind: 'backup', lastValidBackup: true, path: `${validPolicy.root}/00000000-0000-4000-8000-000000000003` };
    const result = planRetention({ runs: [oldPass(), active, backup], policy: validPolicy, now: new Date('2026-10-12T00:00:00Z') });
    expect(result.retain).toEqual([active.runId, backup.runId]);
    expect(result.quarantine).toEqual([id]);
  });

  test('blocks duplicate, malformed, unsafe path, symlink, and metadata tampering', () => {
    const cases = [
      [oldPass(), oldPass()],
      [oldPass({ path: `${validPolicy.root}/../outside` })],
      [oldPass({ pathIsSymlink: true })],
      [oldPass({ metadataVerified: false })],
      [{ ...oldPass(), extra: 'unknown' }],
      [oldPass({ runId: 'not-a-uuid' })],
    ];
    for (const runs of cases) {
      const result = planRetention({ runs, policy: validPolicy, now: new Date('2026-10-12T00:00:00Z') });
      expect(result.blocked).toBe(true);
      expect(result.quarantine).toHaveLength(0);
      expect(result.retain.length).toBeGreaterThan(0);
    }
  });

  test('does not treat an example seven day policy or local bytes as extra remote budget', () => {
    const result = planRetention({ runs: [oldPass()], policy: { ...validPolicy, maxBytes: 1_000_000, passDays: 7 }, now: new Date('2026-10-12T00:00:00Z') });
    expect(result.budgetBytes).toBe(1_000_000_000);
    expect(result.blocked).toBe(true);
    expect(result.quarantine).toEqual([]);
  });

  test('uses thirty days for failed outcomes and preserves the newest valid backup', () => {
    const failed = oldPass({ runId: '00000000-0000-4000-8000-000000000004', status: 'FAIL', path: `${validPolicy.root}/00000000-0000-4000-8000-000000000004`, finishedAt: '2026-09-20T00:00:00.000Z' });
    const olderBackup = oldPass({ runId: '00000000-0000-4000-8000-000000000005', kind: 'backup', lastValidBackup: false, path: `${validPolicy.root}/00000000-0000-4000-8000-000000000005` });
    const newestBackup = oldPass({ runId: '00000000-0000-4000-8000-000000000006', kind: 'backup', lastValidBackup: true, path: `${validPolicy.root}/00000000-0000-4000-8000-000000000006`, finishedAt: '2026-10-10T00:00:00.000Z' });
    const result = planRetention({ runs: [failed, olderBackup, newestBackup], policy: validPolicy, now: new Date('2026-10-12T00:00:00Z') });
    expect(result.quarantine).toContain(olderBackup.runId);
    expect(result.retain).toContain(newestBackup.runId);
    expect(result.retain).toContain(failed.runId);
  });

  test('uses thirty days for every backup even when its manifest status is PASS', () => {
    const oldBackup = oldPass({ runId: '00000000-0000-4000-8000-000000000007', kind: 'backup', lastValidBackup: false,
      path: `${validPolicy.root}/00000000-0000-4000-8000-000000000007`, finishedAt: '2026-10-01T00:00:00.000Z' });
    const latestBackup = oldPass({ runId: '00000000-0000-4000-8000-000000000008', kind: 'backup', lastValidBackup: true,
      path: `${validPolicy.root}/00000000-0000-4000-8000-000000000008`, finishedAt: '2026-10-11T00:00:00.000Z' });
    const result = planRetention({ runs: [oldBackup, latestBackup], policy: validPolicy, now: new Date('2026-10-12T00:00:00Z') });
    expect(result.quarantine).toEqual([]);
    expect(result.retain).toContain(oldBackup.runId);
    expect(result.retain).toContain(latestBackup.runId);
  });

  test('blocks ambiguous backup inventories and future timestamps without quarantine', () => {
    const ambiguous = oldPass({ runId: '00000000-0000-4000-8000-000000000009', kind: 'backup', lastValidBackup: false,
      path: `${validPolicy.root}/00000000-0000-4000-8000-000000000009` });
    const missingLatest = planRetention({ runs: [oldPass(), ambiguous], policy: validPolicy, now: new Date('2026-10-12T00:00:00Z') });
    expect(missingLatest).toMatchObject({ blocked: true, quarantine: [] });
    const future = oldPass({ finishedAt: '2026-10-13T00:00:00.000Z' });
    const futurePlan = planRetention({ runs: [future], policy: validPolicy, now: new Date('2026-10-12T00:00:00Z') });
    expect(futurePlan).toMatchObject({ blocked: true, quarantine: [] });
    expect(futurePlan.retain).toContain(id);
  });
});
