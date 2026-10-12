import { createHash } from 'node:crypto';
import path from 'node:path';
import { buildResticArgs } from '../backup-args.js';
import { executeRestic } from './exec-restic.js';
import { isNativeContext } from './native-context.js';
import { runExportTransaction } from './export-transaction.js';
import { validOperationalApproval } from './approval.js';

const VPS_ROOT = '/var/backups/vps';
const DELIVERY_ROOT = '/var/lib/portfolio-qa-admin/delivery';
const hashPattern = /^[a-f0-9]{64}$/;

function validArchivePath(archivePath, kind) {
  if (typeof archivePath !== 'string' || !path.isAbsolute(archivePath)) return false;
  const absolute = path.resolve(archivePath);
  const root = kind === 'artifact' ? DELIVERY_ROOT : VPS_ROOT;
  const relative = path.relative(root, absolute);
  const basename = path.basename(absolute);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`)
    || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:tar\.gz|tgz)$/.test(basename)) return false;
  if (kind === 'artifact') {
    const pieces = relative.split(path.sep);
    return pieces.length === 2 && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pieces[0]);
  }
  return !relative.includes(path.sep);
}

async function performExport({ archivePath, sha256, kind, approval, registeredDestination, mode,
  applyAuthorization, budgetEvidence, trigger = 'manual', now, execImpl, fsImpl }) {
  const failure = reason => Object.freeze({ snapshotId: null, archiveSha256: null, offsiteVerifiedAt: null,
    status: 'BLOCKED', reason });
  if (!validOperationalApproval(approval)) return failure('APPROVAL_INVALID');
  if (!validArchivePath(archivePath, kind) || !hashPattern.test(sha256 ?? '')) {
    return failure(kind === 'artifact' ? 'ARTIFACT_PATH_INVALID' : 'ARCHIVE_PATH_INVALID');
  }
  if (!['dry-run', 'simulate', 'apply'].includes(mode)) return failure('MODE_INVALID');
  if (trigger !== 'manual' && trigger !== 'timer') throw new Error('EXPORT_TRIGGER_INVALID');
  const operation = kind === 'artifact' ? 'backup-artifact' : 'backup';
  try {
    buildResticArgs({ operation, destination: registeredDestination, trustedDestinations: [registeredDestination], archivePath });
  } catch {
    return failure('DESTINATION_INVALID');
  }
  if (mode === 'dry-run') return failure('REMOTE_GATES_UNVERIFIED');

  if (mode === 'simulate') {
    if (typeof execImpl !== 'function' || typeof fsImpl?.hashFile !== 'function') return failure('SIMULATION_ADAPTER_REQUIRED');
    const run = async options => {
      const built = buildResticArgs({ ...options, destination: registeredDestination,
        trustedDestinations: [registeredDestination], archivePath });
      return executeRestic({ argv: built.argv, execImpl });
    };
    const backup = await run({ operation });
    if (!backup.ok) return failure(backup.category);
    let snapshotId;
    try {
      const records = backup.output.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
      snapshotId = records.find(record => record?.message_type === 'summary')?.snapshot_id;
      if (!snapshotId && records.length === 1) snapshotId = records[0]?.snapshot_id;
    } catch {
      return failure('SNAPSHOT_ID_MISSING');
    }
    if (typeof snapshotId !== 'string' || !/^[a-f0-9]{8,64}$/i.test(snapshotId)) return failure('SNAPSHOT_ID_INVALID');
    const snapshotTag = kind === 'artifact' ? 'artifact' : 'vps';
    const snapshots = await run({ operation: 'snapshots', snapshotTag });
    if (!snapshots.ok) return failure(snapshots.category);
    let listed;
    try { listed = JSON.parse(snapshots.output); } catch { return failure('SNAPSHOT_LIST_INVALID'); }
    if (!Array.isArray(listed) || !listed.some(item => item?.id === snapshotId)) return failure('SNAPSHOT_NOT_FOUND');
    const restoreTarget = `/var/lib/portfolio-qa-admin/restore/123e4567-e89b-42d3-a456-426614174000`;
    const restored = await run({ operation: 'restore', snapshotId, restoreTarget });
    if (!restored.ok) return failure(restored.category);
    let restoredSha256;
    const restoredPath = path.join(restoreTarget, path.relative(path.parse(archivePath).root, archivePath));
    try { restoredSha256 = await fsImpl.hashFile(restoredPath); }
    catch { return failure('RESTORE_HASH_UNAVAILABLE'); }
    if (restoredSha256 !== sha256) return failure('RESTORE_HASH_MISMATCH');
    return Object.freeze({ snapshotId, archiveSha256: restoredSha256, offsiteVerifiedAt: null,
      status: 'SIMULATED', reason: 'LOCAL_MOCK_TRANSACTION_ONLY' });
  }

  return failure('NATIVE_CONTEXT_REQUIRED');
}

async function runAuthorizedExport(kind, nativeContext) {
  const blocked = reason => Object.freeze({ snapshotId: null, ...(kind === 'artifact' ? { artifactSha256: null } : { archiveSha256: null }),
    offsiteVerifiedAt: null, status: 'BLOCKED', reason });
  if (!isNativeContext(nativeContext)) return blocked('NATIVE_CONTEXT_REQUIRED');
  const request = nativeContext.request;
  if (request.kind !== kind || !validArchivePath(request.archivePath, kind)
    || !hashPattern.test(request.sha256 ?? '')) return blocked('NATIVE_REQUEST_MISMATCH');
  return runExportTransaction({ kind, archivePath: request.archivePath, sha256: request.sha256,
    destination: nativeContext.destination, approval: nativeContext.approval, client: nativeContext.client,
    execImpl: nativeContext.execImpl, archiveCheckImpl: nativeContext.archiveCheckImpl,
    fsImpl: nativeContext.fsImpl, now: new Date() });
}

export function exportBackup({ registeredDestination, approval, execImpl, mode = 'dry-run',
  archivePath = '/var/backups/vps/current.tar.gz', sha256 = '0'.repeat(64), applyAuthorization,
  budgetEvidence, trigger = 'manual', now, fsImpl, nativeContext } = {}) {
  if (mode === 'apply') return runAuthorizedExport('backup', nativeContext);
  return performExport({ archivePath, sha256, kind: 'backup', approval, registeredDestination,
    mode, applyAuthorization, budgetEvidence, trigger, now, execImpl, fsImpl });
}

export function exportArtifact({ artifactPath, sha256, approval, registeredDestination, execImpl,
  mode = 'dry-run', applyAuthorization, budgetEvidence, now, fsImpl, nativeContext } = {}) {
  if (mode === 'apply') return runAuthorizedExport('artifact', nativeContext);
  return performExport({ archivePath: artifactPath, sha256, kind: 'artifact', approval, registeredDestination,
    mode, applyAuthorization, budgetEvidence, now, execImpl, fsImpl }).then(result => ({
    snapshotId: result.snapshotId, artifactSha256: result.archiveSha256,
    offsiteVerifiedAt: result.offsiteVerifiedAt, status: result.status, reason: result.reason,
  }));
}
