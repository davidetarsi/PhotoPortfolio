import { afterEach, describe, expect, test } from 'vitest';
import { mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runOperationalCheck } from './operational-check.js';

const dirs = [];
async function fixture() {
  const dir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa04-cli-')));
  dirs.push(dir);
  const evidence = path.join(dir, 'evidence.json');
  const out = path.join(dir, 'out');
  await writeFile(evidence, JSON.stringify({
    approval: { schemaVersion: 1, approvalId: 'synthetic', approvedBy: 'fixture', approvedAt: '2026-10-11T00:00:00Z',
      planDigest: 'a'.repeat(64), recoveryConfirmed: true, maintenanceMode: 'defer', maintenanceReason: 'test only',
      packageNames: [], offsite: { backend: 's3', registeredDestinationId: 'fixture-r2', retentionDays: 30 }, sourceTransfer: 'bundle' },
    evidence: { offsiteVerifiedAt: '2026-10-11T12:00:00Z', archiveSha256: 'b'.repeat(64), recoveryConfirmed: true,
      maintenanceAccepted: true, postBootVerified: false },
    sourceArchiveSha256: 'b'.repeat(64),
    registeredDestination: { id: 'fixture-r2', backend: 's3' },
  }));
  return { evidence, out };
}

afterEach(async () => Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))));

describe('runOperationalCheck', () => {
  test('writes a local dry-run report without spawning restic or claiming remote readiness', async () => {
    const input = await fixture();
    let calls = 0;
    const result = await runOperationalCheck(['--mode', 'dry-run', '--evidence', input.evidence, '--out', input.out], {
      execImpl: async () => { calls += 1; throw new Error('must not run'); },
    });

    expect(result.exitCode).toBe(2);
    expect(result.readiness.status).toBe('BLOCKED');
    expect(result.readiness.reasons).toContain('APPROVAL_NOT_OPERATOR_OWNED');
    expect(calls).toBe(0);
    const report = JSON.parse(await readFile(path.join(input.out, 'readiness.json'), 'utf8'));
    expect(report.status).toBe('BLOCKED');
  });

  test('rejects unknown flags and malformed evidence without creating reports', async () => {
    const input = await fixture();
    await expect(runOperationalCheck(['--mode', 'apply', '--evidence', input.evidence, '--out', input.out]))
      .rejects.toThrow(/mode/i);
    await expect(runOperationalCheck(['--mode', 'dry-run', '--evidence', input.evidence, '--out', input.out, '--shell', 'true']))
      .rejects.toThrow(/argument/i);
  });

  test('rejects a symlinked output directory before creating anything behind it', async () => {
    const input = await fixture();
    const destination = path.join(path.dirname(input.out), 'destination');
    const alias = path.join(path.dirname(input.out), 'alias');
    await symlink(destination, alias);
    await expect(runOperationalCheck(['--mode', 'dry-run', '--evidence', input.evidence, '--out', alias]))
      .rejects.toThrow(/path/i);
    await expect(readFile(path.join(destination, 'readiness.json'))).rejects.toThrow();
  });
});
