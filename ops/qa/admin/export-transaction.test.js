import { describe, expect, test } from 'vitest';
import path from 'node:path';
import { runExportTransaction } from './export-transaction.js';

const now = new Date('2026-10-12T12:00:00Z');
const digest = 'a'.repeat(64);
const destination = { id: 'fixture-r2', backend: 's3',
  repository: 's3:https://account.invalid.r2.cloudflarestorage.com/vps-portfolio-qa-backups',
  passwordFile: '/etc/portfolio-qa/restic-password', knownHostsFile: null };
const archivePath = '/var/backups/vps/backup.tgz';
const approval = { schemaVersion: 1, approvalId: 'synthetic', approvedBy: 'fixture', approvedAt: now.toISOString(),
  planDigest: digest, recoveryConfirmed: true, maintenanceMode: 'defer', maintenanceReason: 'deferred', packageNames: [],
  offsite: { backend: 's3', registeredDestinationId: destination.id, retentionDays: 30 }, sourceTransfer: 'bundle' };

function clientFactory({ preBytes = 0, postBytes = 100 } = {}) {
  let probe = 0;
  return { send: async command => {
    if (command.constructor.name === 'ListObjectsV2Command') {
      const bytes = probe < 2 ? preBytes : postBytes;
      return { IsTruncated: false, Contents: bytes ? [{ Key: 'restic/pack/index', Size: bytes }] : [] };
    }
    if (command.constructor.name === 'ListMultipartUploadsCommand') { probe += 1; return { IsTruncated: false, Uploads: [] }; }
    throw new Error('unexpected command');
  } };
}

function fsFactory(onRestoredFile = () => {}) {
  return { inspectArchive: async () => ({ isFile: true, uid: 0, mode: 0o600, size: 100, mtimeMs: now.getTime() - 1_000,
    sha256: digest, ancestorsSafe: true, symlinkFree: true }),
    prepareRestoreDirectory: async () => {},
    inspectRestoredFile: async ({ restoredPath }) => { onRestoredFile(restoredPath); return { isFile: true, symlinkFree: true, sha256: digest, path: restoredPath }; },
    cleanupRestoreDirectory: async () => {} };
}

function execFactory({ backupOutput, backupExitCode = 0, backupTimedOut = false, snapshotOutput, restoreExitCode = 0 } = {}) {
  const calls = [];
  const execImpl = async ({ argv }) => {
    calls.push(argv);
    if (argv[0] === 'gzip' || argv[0] === 'tar') return { exitCode: 0, stdout: 'discarded archive listing' };
    if (argv.includes('backup')) return { exitCode: backupExitCode, stdout: backupOutput ?? `${JSON.stringify({ message_type: 'summary', snapshot_id: 'abcdef0123456789' })}\n`, timedOut: backupTimedOut };
    if (argv.includes('snapshots')) return { exitCode: 0, stdout: snapshotOutput ?? JSON.stringify([{ id: 'abcdef0123456789' }]) };
    if (argv.includes('restore')) return { exitCode: restoreExitCode, stdout: '' };
    return { exitCode: 0, stdout: '' };
  };
  return { execImpl, calls };
}

describe('runExportTransaction', () => {
  test('validates, probes, backs up, restores and post-probes under an injected exclusive lock', async () => {
    const { execImpl, calls } = execFactory();
    const lockRuns = [];
    const restoredPaths = [];
    const result = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client: clientFactory(), execImpl, fsImpl: fsFactory(file => restoredPaths.push(file)), now,
      lockImpl: async (_args, callback) => { lockRuns.push('locked'); return callback(); } });
    expect(lockRuns).toEqual(['locked']);
    expect(calls.map(argv => argv[0])).toEqual(['gzip', 'tar', 'restic', 'restic', 'restic']);
    expect(calls[1]).toEqual(['tar', '-tzf', archivePath]);
    expect(restoredPaths[0]).toMatch(/\/restore\/[0-9a-f-]+\/var\/backups\/vps\/backup\.tgz$/);
    expect(result).toEqual({ snapshotId: 'abcdef0123456789', archiveSha256: digest,
      offsiteVerifiedAt: now.toISOString(), status: 'PASS', reason: null });
  });

  test('blocks before backup when conservative preflight exceeds the shared budget', async () => {
    const { execImpl, calls } = execFactory();
    const result = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client: clientFactory({ preBytes: 999_000_000 }), execImpl, fsImpl: fsFactory(), now,
      lockImpl: async (_args, callback) => callback() });
    expect(result.status).toBe('BLOCKED');
    expect(result.reason).toBe('REMOTE_BUDGET_INSUFFICIENT');
    expect(calls).toHaveLength(0);
  });

  test('rejects noncanonical archive traversal and invalid clock before probes', async () => {
    const { execImpl, calls } = execFactory();
    const run = options => runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client: clientFactory(), execImpl, fsImpl: fsFactory(), lockImpl: async (_args, callback) => callback(), ...options });
    expect(await run({ archivePath: '/var/backups/vps/sub/../backup.tgz', now })).toMatchObject({ status: 'BLOCKED', reason: 'ARCHIVE_REQUEST_INVALID' });
    expect(await run({ now: new Date('invalid') })).toMatchObject({ status: 'BLOCKED', reason: 'CLOCK_INVALID' });
    expect(calls).toHaveLength(0);
  });

  test('rejects missing operator approval before any storage or process call', async () => {
    const { execImpl, calls } = execFactory();
    const result = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      client: clientFactory(), execImpl, fsImpl: fsFactory(), now,
      lockImpl: async (_args, callback) => callback() });
    expect(result).toMatchObject({ status: 'BLOCKED', reason: 'NATIVE_APPROVAL_INVALID' });
    expect(calls).toHaveLength(0);
  });

  test('preserves a known snapshot id when post-upload budget evidence is unavailable', async () => {
    const { execImpl } = execFactory();
    let probe = 0;
    const client = { send: async command => {
      if (command.constructor.name === 'ListObjectsV2Command') {
        if (probe >= 1) throw new Error('secret signed URL');
        return { IsTruncated: false, Contents: [] };
      }
      probe += 1;
      return { IsTruncated: false, Uploads: [] };
    } };
    const result = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client, execImpl, fsImpl: fsFactory(), now, lockImpl: async (_args, callback) => callback() });
    expect(result).toMatchObject({ status: 'BLOCKED', reason: 'R2_REQUEST_FAILED', snapshotId: 'abcdef0123456789' });
    expect(JSON.stringify(result)).not.toContain('signed URL');
  });

  test.each([
    ['missing summary', JSON.stringify({ message_type: 'status' })],
    ['dry-run summary', `${JSON.stringify({ message_type: 'summary', dry_run: true, snapshot_id: 'abcdef0123456789' })}\n`],
    ['multiple summaries', `${JSON.stringify({ message_type: 'summary', snapshot_id: 'abcdef0123456789' })}\n${JSON.stringify({ message_type: 'summary', snapshot_id: 'abcdef0123456789' })}\n`],
  ])('blocks backup output with %s before looking up snapshots', async (_label, backupOutput) => {
    const { execImpl, calls } = execFactory({ backupOutput });
    const result = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client: clientFactory(), execImpl, fsImpl: fsFactory(), now,
      lockImpl: async (_args, callback) => callback() });
    expect(result).toMatchObject({ status: 'BLOCKED', reason: 'RESTIC_SUMMARY_INVALID', snapshotId: null });
    expect(calls.filter(argv => argv.includes('snapshots'))).toHaveLength(0);
  });

  test('blocks nonzero and timeout Restic results without exposing stdout', async () => {
    for (const setup of [{ backupExitCode: 12 }, { backupTimedOut: true }]) {
      const { execImpl } = execFactory(setup);
      const result = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
        approval, client: clientFactory(), execImpl, fsImpl: fsFactory(), now,
        lockImpl: async (_args, callback) => callback() });
      expect(result.status).toBe('BLOCKED');
      expect(result.snapshotId).toBeNull();
    }
  });

  test('rejects a snapshot not returned by the tag-scoped listing', async () => {
    const { execImpl } = execFactory({ snapshotOutput: '[]' });
    const result = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client: clientFactory(), execImpl, fsImpl: fsFactory(), now,
      lockImpl: async (_args, callback) => callback() });
    expect(result).toMatchObject({ status: 'BLOCKED', reason: 'SNAPSHOT_NOT_FOUND', snapshotId: 'abcdef0123456789' });
  });

  test('preserves a known snapshot on restore failure and blocks hash mismatch', async () => {
    const nonzero = execFactory({ restoreExitCode: 7 });
    const restoreFailed = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client: clientFactory(), execImpl: nonzero.execImpl, fsImpl: fsFactory(), now,
      lockImpl: async (_args, callback) => callback() });
    expect(restoreFailed).toMatchObject({ status: 'BLOCKED', snapshotId: 'abcdef0123456789', reason: 'RESTIC_EXIT' });

    const mismatchFs = { ...fsFactory(), inspectRestoredFile: async ({ restoredPath }) => ({ isFile: true, symlinkFree: true,
      sha256: 'b'.repeat(64), path: restoredPath }) };
    const { execImpl } = execFactory();
    const mismatch = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client: clientFactory(), execImpl, fsImpl: mismatchFs, now,
      lockImpl: async (_args, callback) => callback() });
    expect(mismatch).toMatchObject({ status: 'BLOCKED', snapshotId: 'abcdef0123456789', reason: 'RESTORE_HASH_MISMATCH' });
  });

  test('returns the artifact-specific digest after successful verification', async () => {
    const artifactPath = '/var/lib/portfolio-qa-admin/delivery/123e4567-e89b-42d3-a456-426614174000/result.tgz';
    const { execImpl } = execFactory();
    const result = await runExportTransaction({ kind: 'artifact', archivePath: artifactPath, sha256: digest, destination,
      approval, client: clientFactory(), execImpl, fsImpl: fsFactory(), now,
      lockImpl: async (_args, callback) => callback() });
    expect(result).toMatchObject({ status: 'PASS', artifactSha256: digest });
    expect(result).not.toHaveProperty('archiveSha256');
  });

  test('timestamps verification after the post-export probe using the advancing native clock', async () => {
    const { execImpl } = execFactory();
    let tick = 0;
    const clockImpl = () => new Date(Date.UTC(2026, 9, 12, 12, tick++));
    const result = await runExportTransaction({ kind: 'backup', archivePath, sha256: digest, destination,
      approval, client: clientFactory(), execImpl, fsImpl: fsFactory(), clockImpl,
      lockImpl: async (_args, callback) => callback() });
    expect(result).toMatchObject({ status: 'PASS', offsiteVerifiedAt: '2026-10-12T12:03:00.000Z' });
  });
});
