import { describe, expect, test } from 'vitest';
import { exportArtifact, exportBackup } from './export-backup.js';

const destination = {
  id: 'fixture-r2', backend: 's3',
  repository: 's3:https://account.invalid.r2.cloudflarestorage.com/vps-portfolio-qa-backups',
  passwordFile: '/etc/portfolio-qa/restic-password', knownHostsFile: null,
};
const approval = {
  schemaVersion: 1, approvalId: 'synthetic', approvedBy: 'fixture', approvedAt: '2026-10-11T00:00:00Z',
  planDigest: 'a'.repeat(64), recoveryConfirmed: true, maintenanceMode: 'defer',
  maintenanceReason: 'Deferred pending required remote gates.', packageNames: [],
  offsite: { backend: 's3', registeredDestinationId: 'fixture-r2', retentionDays: 30 }, sourceTransfer: 'bundle',
};

describe('offsite export adapters', () => {
  test('simulate runs backup, snapshot lookup, restore and hash using injected local adapters only', async () => {
    const calls = [];
    const digest = 'c'.repeat(64);
    const result = await exportBackup({ registeredDestination: destination, approval, mode: 'simulate',
      archivePath: '/var/backups/vps/backup-20261011.tar.gz', sha256: digest,
      execImpl: async ({ argv }) => {
        calls.push(argv);
        const action = ['backup', 'snapshots', 'restore'].find(value => argv.includes(value));
        if (action === 'backup') return { exitCode: 0, stdout: `${JSON.stringify({ message_type: 'status', percent_done: 1 })}\n${JSON.stringify({ message_type: 'summary', snapshot_id: 'abcdef0123456789' })}\n` };
        if (action === 'snapshots') return { exitCode: 0, stdout: JSON.stringify([{ id: 'abcdef0123456789' }]) };
        if (action === 'restore') return { exitCode: 0, stdout: '' };
        return { exitCode: 9, stdout: '' };
      },
      fsImpl: { hashFile: async file => {
        expect(file).toBe('/var/lib/portfolio-qa-admin/restore/123e4567-e89b-42d3-a456-426614174000/var/backups/vps/backup-20261011.tar.gz');
        return digest;
      } },
    });
    expect(calls).toHaveLength(3);
    expect(calls.map(argv => ['backup', 'snapshots', 'restore'].find(value => argv.includes(value))))
      .toEqual(['backup', 'snapshots', 'restore']);
    expect(calls[1]).toContain('--json');
    expect(calls[1]).toContain('portfolio-qa-vps');
    expect(result).toEqual({ snapshotId: 'abcdef0123456789', archiveSha256: digest, offsiteVerifiedAt: null,
      status: 'SIMULATED', reason: 'LOCAL_MOCK_TRANSACTION_ONLY' });
  });

  test('simulate rejects a restored hash mismatch without claiming offsite verification', async () => {
    const result = await exportBackup({ registeredDestination: destination, approval, mode: 'simulate',
      archivePath: '/var/backups/vps/backup-20261011.tar.gz', sha256: 'd'.repeat(64),
      execImpl: async ({ argv }) => ({ exitCode: 0, stdout: argv.includes('backup')
        ? JSON.stringify({ snapshot_id: 'abcdef0123456789' })
        : argv.includes('snapshots') ? JSON.stringify([{ id: 'abcdef0123456789' }]) : '' }),
      fsImpl: { hashFile: async () => 'e'.repeat(64) },
    });
    expect(result.status).toBe('BLOCKED');
    expect(result.reason).toBe('RESTORE_HASH_MISMATCH');
    expect(result.offsiteVerifiedAt).toBeNull();
  });

  test('default dry-run does not execute a backup and reports blocked remote gates', async () => {
    let calls = 0;
    const result = await exportBackup({ registeredDestination: destination, approval,
      archivePath: '/var/backups/vps/backup-20261011.tar.gz', execImpl: async () => { calls += 1; } });

    expect(result).toEqual({ snapshotId: null, archiveSha256: null, offsiteVerifiedAt: null,
      status: 'BLOCKED', reason: 'REMOTE_GATES_UNVERIFIED' });
    expect(calls).toBe(0);
  });

  test('artifact dry-run accepts only a delivery-root UUID path and a SHA-256 digest', async () => {
    const accepted = await exportArtifact({
      artifactPath: '/var/lib/portfolio-qa-admin/delivery/123e4567-e89b-42d3-a456-426614174000/report.tar.gz',
      sha256: 'b'.repeat(64), approval, registeredDestination: destination,
    });
    const escaped = await exportArtifact({ artifactPath: '/tmp/report.tar.gz', sha256: 'b'.repeat(64), approval,
      registeredDestination: destination });

    expect(accepted.status).toBe('BLOCKED');
    expect(accepted.reason).toBe('REMOTE_GATES_UNVERIFIED');
    expect(escaped.reason).toBe('ARTIFACT_PATH_INVALID');
  });

  test('artifact simulation hashes the tree-preserving restored bundle and uses the artifact hash field', async () => {
    const calls = [];
    const digest = 'f'.repeat(64);
    const result = await exportArtifact({ artifactPath: '/var/lib/portfolio-qa-admin/delivery/123e4567-e89b-42d3-a456-426614174000/report.tar.gz',
      sha256: digest, approval, registeredDestination: destination, mode: 'simulate',
      execImpl: async ({ argv }) => {
        calls.push(argv);
        if (argv.includes('backup')) return { exitCode: 0, stdout: `${JSON.stringify({ message_type: 'summary', snapshot_id: 'abcdef0123456789' })}\n` };
        if (argv.includes('snapshots')) return { exitCode: 0, stdout: JSON.stringify([{ id: 'abcdef0123456789' }]) };
        return { exitCode: 0, stdout: '' };
      },
      fsImpl: { hashFile: async file => {
        expect(file).toBe('/var/lib/portfolio-qa-admin/restore/123e4567-e89b-42d3-a456-426614174000/var/lib/portfolio-qa-admin/delivery/123e4567-e89b-42d3-a456-426614174000/report.tar.gz');
        return digest;
      } },
    });
    expect(calls[1]).toContain('portfolio-qa-artifact');
    expect(result.artifactSha256).toBe(digest);
    expect(result).not.toHaveProperty('archiveSha256');
  });

  test('apply is rejected before exec without the non-serializable native context', async () => {
    let calls = 0;
    const result = await exportBackup({ registeredDestination: destination, approval, mode: 'apply',
      archivePath: '/var/backups/vps/backup-20261011.tar.gz', nativeContext: { native: true },
      execImpl: async () => { calls += 1; } });
    expect(result.reason).toBe('NATIVE_CONTEXT_REQUIRED');
    expect(calls).toBe(0);
  });

  test('apply rejects an unknown backend and missing recovery before invoking the adapter', async () => {
    let calls = 0;
    const invalidBackend = await exportBackup({ registeredDestination: { ...destination, backend: 'unknown' },
      approval, mode: 'simulate', archivePath: '/var/backups/vps/backup-20261011.tar.gz',
      execImpl: async () => { calls += 1; } });
    const noRecovery = await exportBackup({ registeredDestination: destination,
      approval: { ...approval, recoveryConfirmed: false }, mode: 'simulate',
      archivePath: '/var/backups/vps/backup-20261011.tar.gz', execImpl: async () => { calls += 1; } });

    expect(invalidBackend.reason).toBe('DESTINATION_INVALID');
    expect(noRecovery.reason).toBe('APPROVAL_INVALID');
    expect(calls).toBe(0);
  });
});
