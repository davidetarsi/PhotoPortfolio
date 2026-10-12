import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { buildResticArgs } from '../backup-args.js';
import { executeRestic } from './exec-restic.js';
import { evaluateRemoteBudget, REMOTE_BUDGET_BYTES } from './remote-budget.js';
import { measureR2Usage } from './r2-usage.js';
import { withExportLock } from './export-lock.js';

const LOCK_PATH = '/var/lib/portfolio-qa-admin/export.lock';
const RESTORE_ROOT = '/var/lib/portfolio-qa-admin/restore';
const OVERHEAD_BYTES = 67_108_864;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HASH = /^[a-f0-9]{64}$/;

function archiveValid(kind, archivePath) {
  if (!['backup', 'artifact'].includes(kind) || typeof archivePath !== 'string' || !path.isAbsolute(archivePath)) return false;
  if (path.resolve(archivePath) !== archivePath || archivePath.split(path.sep).includes('..')) return false;
  const root = kind === 'artifact' ? '/var/lib/portfolio-qa-admin/delivery' : '/var/backups/vps';
  const relative = path.relative(root, path.resolve(archivePath));
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === '..' || path.isAbsolute(relative)) return false;
  const pieces = relative.split(path.sep);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:tar\.gz|tgz)$/.test(pieces.at(-1))) return false;
  return kind === 'backup' ? pieces.length === 1
    : pieces.length === 2 && UUID.test(pieces[0]);
}

function budget({ measured, estimatedUploadBytes, now }) {
  if (measured.status !== 'PASS') return { status: 'BLOCKED', reason: measured.reason };
  const check = evaluateRemoteBudget({ evidence: { schemaVersion: 1, source: 'account-usage-review',
    measuredAt: measured.measuredAt, currentBytes: measured.currentBytes, estimatedUploadBytes,
    overheadBytes: OVERHEAD_BYTES, budgetBytes: REMOTE_BUDGET_BYTES }, now });
  return { status: check.status, reason: check.reasons[0] ?? null };
}

function failure(reason, snapshotId = null, kind = 'backup') {
  return Object.freeze({ snapshotId, ...(kind === 'artifact' ? { artifactSha256: null } : { archiveSha256: null }),
    offsiteVerifiedAt: null, status: 'BLOCKED', reason });
}

function snapshotFromNdjson(output) {
  let rows;
  try { rows = output.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line)); }
  catch { return { error: 'RESTIC_JSON_INVALID' }; }
  const summaries = rows.filter(row => row?.message_type === 'summary');
  if (summaries.length !== 1 || summaries[0].dry_run === true
    || typeof summaries[0].snapshot_id !== 'string' || !/^[a-f0-9]{8,64}$/i.test(summaries[0].snapshot_id)) {
    return { error: 'RESTIC_SUMMARY_INVALID' };
  }
  return { id: summaries[0].snapshot_id };
}

function safeRunId(value) { return typeof value === 'string' && UUID.test(value) ? value : randomUUID(); }

/**
 * Administrative-only transaction. The native controller supplies trusted dependencies
 * after validating root-owned approval/request/registry; never pass these fields from a job.
 */
export async function runExportTransaction({ kind, archivePath, sha256, destination, approval,
  client, execImpl, archiveCheckImpl = execImpl, fsImpl, now, lockImpl = withExportLock,
  clockImpl = () => new Date(), lockPath = LOCK_PATH, runId, uuidImpl = randomUUID } = {}) {
  const blocked = reason => failure(reason, null, kind);
  if (!['backup', 'artifact'].includes(kind) || !archiveValid(kind, archivePath) || !HASH.test(sha256 ?? '')) return blocked('ARCHIVE_REQUEST_INVALID');
  if (!destination || destination.backend !== 's3' || !destination.repository.endsWith('/vps-portfolio-qa-backups')
    || !client || typeof client.send !== 'function' || typeof execImpl !== 'function'
    || typeof archiveCheckImpl !== 'function' || typeof fsImpl?.inspectArchive !== 'function'
    || typeof fsImpl?.prepareRestoreDirectory !== 'function' || typeof fsImpl?.inspectRestoredFile !== 'function'
    || typeof fsImpl?.cleanupRestoreDirectory !== 'function') return blocked('NATIVE_ADAPTER_INVALID');
  const clockNow = () => now === undefined ? clockImpl() : now;
  const startedAt = clockNow();
  if (!(startedAt instanceof Date) || !Number.isFinite(startedAt.getTime())) return blocked('CLOCK_INVALID');
  if (!approval || approval.offsite?.backend !== 's3' || !Number.isInteger(approval.offsite.retentionDays)
    || approval.offsite.retentionDays < 30 || !['reboot', 'defer', 'selected-packages-and-reboot'].includes(approval.maintenanceMode)) {
    return blocked('NATIVE_APPROVAL_INVALID');
  }

  const transactionRunId = safeRunId(runId);
  try {
    return await lockImpl({ lockPath, runId: transactionRunId }, async () => {
      let snapshotId = null;
      const fail = reason => failure(reason, snapshotId, kind);
      let source;
      try { source = await fsImpl.inspectArchive({ archivePath, kind }); }
      catch { return fail('ARCHIVE_METADATA_INVALID'); }
      if (!source || source.isFile !== true || source.uid !== 0 || (source.mode & 0o777) !== 0o600
        || source.ancestorsSafe !== true || source.symlinkFree !== true
        || !Number.isSafeInteger(source.size) || source.size < 0
        || !Number.isFinite(source.mtimeMs) || source.mtimeMs > startedAt.getTime()
        || startedAt.getTime() - source.mtimeMs > 24 * 60 * 60 * 1000) return fail('ARCHIVE_METADATA_INVALID');
      if (source.sha256 !== sha256) return fail('ARCHIVE_HASH_MISMATCH');
      if (!Number.isSafeInteger(source.size * 2)) return fail('ARCHIVE_SIZE_INVALID');

      const beforeAt = clockNow();
      const before = await measureR2Usage({ client, bucket: 'vps-portfolio-qa-backups', now: beforeAt });
      const beforeBudget = budget({ measured: before, estimatedUploadBytes: source.size * 2, now: beforeAt });
      if (beforeBudget.status !== 'PASS') return fail(beforeBudget.reason === 'BUDGET_INSUFFICIENT'
        ? 'REMOTE_BUDGET_INSUFFICIENT' : beforeBudget.reason);

      for (const argv of [['gzip', '-t', '--', archivePath], ['tar', '-tzf', archivePath]]) {
        let checked;
        try { checked = await archiveCheckImpl({ argv, timeoutMs: 60_000, stdoutLimit: 0 }); }
        catch { return fail('ARCHIVE_VALIDATION_FAILED'); }
        if (checked?.timedOut) return fail('ARCHIVE_VALIDATION_TIMEOUT');
        if (checked?.exitCode !== 0) return fail('ARCHIVE_VALIDATION_FAILED');
      }

      const operation = kind === 'artifact' ? 'backup-artifact' : 'backup';
      const trustedDestinations = [destination];
      const execute = async options => {
        const built = buildResticArgs({ ...options, operation: options.operation ?? operation,
          destination, trustedDestinations, archivePath });
        return executeRestic({ argv: built.argv, execImpl });
      };
      const backup = await execute({ operation });
      if (!backup.ok) return fail(backup.category);
      const summary = snapshotFromNdjson(backup.output);
      if (summary.error) return fail(summary.error);
      snapshotId = summary.id;

      const snapshotTag = kind === 'artifact' ? 'artifact' : 'vps';
      const listed = await execute({ operation: 'snapshots', snapshotTag });
      if (!listed.ok) return fail(listed.category);
      let snapshots;
      try { snapshots = JSON.parse(listed.output); } catch { return fail('SNAPSHOT_LIST_INVALID'); }
      if (!Array.isArray(snapshots) || !snapshots.some(snapshot => snapshot?.id === snapshotId)) return fail('SNAPSHOT_NOT_FOUND');

      const restoreId = uuidImpl();
      if (!UUID.test(restoreId ?? '')) return fail('RESTORE_ID_INVALID');
      const restoreTarget = path.join(RESTORE_ROOT, restoreId);
      try { await fsImpl.prepareRestoreDirectory({ restoreTarget, runId: transactionRunId }); }
      catch { return fail('RESTORE_DIRECTORY_CREATE_FAILED'); }
      const restore = await execute({ operation: 'restore', snapshotId, restoreTarget });
      if (!restore.ok) return fail(restore.category);
      const sourceRoot = kind === 'artifact' ? '/var/lib/portfolio-qa-admin/delivery' : '/var/backups/vps';
      const restoredPath = path.join(restoreTarget, path.relative(path.parse(archivePath).root, archivePath));
      let restored;
      try { restored = await fsImpl.inspectRestoredFile({ restoreTarget, restoredPath, runId: transactionRunId }); }
      catch { return fail('RESTORE_PATH_INVALID'); }
      if (!restored || restored.path !== restoredPath || restored.isFile !== true || restored.symlinkFree !== true) return fail('RESTORE_PATH_INVALID');
      if (restored.sha256 !== sha256) return fail('RESTORE_HASH_MISMATCH');

      const after = await measureR2Usage({ client, bucket: 'vps-portfolio-qa-backups', now: clockNow() });
      const verifiedAt = clockNow();
      const afterBudget = budget({ measured: after, estimatedUploadBytes: 0, now: verifiedAt });
      if (afterBudget.status !== 'PASS') return fail(afterBudget.reason === 'BUDGET_INSUFFICIENT'
        ? 'REMOTE_BUDGET_INSUFFICIENT' : afterBudget.reason);
      try { await fsImpl.cleanupRestoreDirectory({ restoreTarget, runId: transactionRunId }); }
      catch { return fail('RESTORE_CLEANUP_FAILED'); }
      return Object.freeze({ snapshotId, ...(kind === 'artifact' ? { artifactSha256: sha256 } : { archiveSha256: sha256 }),
        offsiteVerifiedAt: verifiedAt.toISOString(), status: 'PASS', reason: null });
    });
  } catch (error) {
    const reason = error?.message === 'EXPORT_LOCK_BUSY' ? 'EXPORT_LOCK_BUSY' : 'EXPORT_TRANSACTION_FAILED';
    return blocked(reason);
  }
}
