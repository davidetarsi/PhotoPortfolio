import path from 'node:path';

const RESTORE_ROOT = '/var/lib/portfolio-qa-admin/restore';
const DELIVERY_ROOT = '/var/lib/portfolio-qa-admin/delivery';
const VPS_BACKUP_ROOT = '/var/backups/vps';
const protectedPathPattern = /^\/etc\/portfolio-qa\/[A-Za-z0-9._/-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canonicalProtectedPath(value) {
  return typeof value === 'string' && protectedPathPattern.test(value)
    && path.resolve(value) === value && !value.split(path.sep).includes('..');
}

function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function validateDestination(destination, trustedDestinations) {
  if (!Array.isArray(trustedDestinations) || !destination || typeof destination !== 'object') {
    throw new Error('A registered backup destination is required');
  }
  const registered = trustedDestinations.find(item => item?.id === destination.id);
  const keys = ['id', 'backend', 'repository', 'passwordFile', 'knownHostsFile'];
  if (!registered || Object.keys(destination).length !== keys.length || keys.some(key => registered[key] !== destination[key])) {
    throw new Error('Backup destination is not registered');
  }
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(destination.id)
    || !['s3', 'sftp'].includes(destination.backend)
    || typeof destination.repository !== 'string'
    || !canonicalProtectedPath(destination.passwordFile)) {
    throw new Error('Registered backup destination is malformed');
  }
  if (destination.backend === 's3') {
    if (!/^s3:https:\/\/[a-z0-9.-]+\.r2\.cloudflarestorage\.com\/vps-portfolio-qa-backups$/.test(destination.repository)
      || destination.knownHostsFile !== null) throw new Error('Registered R2 repository is malformed');
  } else {
    if (!/^sftp:[a-z_][a-z0-9_-]{0,31}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+:\/[A-Za-z0-9/_-]+$/.test(destination.repository)
      || !canonicalProtectedPath(destination.knownHostsFile)) {
      throw new Error('Registered SFTP destination is malformed');
    }
  }
}

function validateArchive(operation, archivePath) {
  if (typeof archivePath !== 'string' || !path.isAbsolute(archivePath)) throw new Error('Archive path is invalid');
  const absolute = path.resolve(archivePath);
  const root = operation === 'backup-artifact' ? DELIVERY_ROOT : VPS_BACKUP_ROOT;
  if (!isInside(root, absolute)) throw new Error('Archive path is outside its administrative root');
  const basename = path.basename(absolute);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:tar\.gz|tgz)$/.test(basename)) {
    throw new Error('Archive name is invalid');
  }
  if (operation === 'backup-artifact') {
    const relative = path.relative(DELIVERY_ROOT, absolute).split(path.sep);
    if (relative.length !== 2 || !UUID.test(relative[0])) throw new Error('Artifact path must use a delivery UUID directory');
  }
  return absolute;
}

function validateRestore(snapshotId, restoreTarget) {
  if (typeof snapshotId !== 'string' || !/^[a-f0-9]{8,64}$/i.test(snapshotId) || snapshotId === 'latest') {
    throw new Error('A verified snapshot ID is required');
  }
  if (typeof restoreTarget !== 'string' || !path.isAbsolute(restoreTarget)) throw new Error('Restore target is invalid');
  const absolute = path.resolve(restoreTarget);
  const relative = path.relative(RESTORE_ROOT, absolute).split(path.sep);
  if (relative.length !== 1 || !UUID.test(relative[0])) throw new Error('Restore target must be a UUID below the administrative restore root');
  return absolute;
}

function sftpOption(destination) {
  const [, address] = destination.repository.split(':');
  const [user, host] = address.split('@');
  return `sftp.command=ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=${destination.knownHostsFile} -s ${user}@${host} sftp`;
}

/** Build fixed restic argv. Never executes commands or invokes a shell. */
export function buildResticArgs({
  operation,
  destination,
  trustedDestinations,
  archivePath,
  snapshotId,
  restoreTarget,
  retentionDays,
  snapshotTag = 'vps',
} = {}) {
  const supported = ['init', 'backup', 'backup-artifact', 'snapshots', 'check', 'restore', 'retention-preview'];
  if (!supported.includes(operation)) throw new Error('Backup operation is not allowed');
  validateDestination(destination, trustedDestinations);

  const argv = ['--repo', destination.repository, '--password-file', destination.passwordFile];
  if (destination.backend === 'sftp') argv.push('--option', sftpOption(destination));
  if (operation === 'init') argv.push('init');
  if (operation === 'backup' || operation === 'backup-artifact') {
    const validatedArchive = validateArchive(operation, archivePath);
    const tag = operation === 'backup' ? 'portfolio-qa-vps' : 'portfolio-qa-artifact';
    argv.push('backup', '--tag', tag, '--json', '--', validatedArchive);
  }
  if (operation === 'snapshots') {
    if (!['vps', 'artifact'].includes(snapshotTag)) throw new Error('Snapshot tag is not allowed');
    argv.push('snapshots', '--json', '--tag', snapshotTag === 'vps' ? 'portfolio-qa-vps' : 'portfolio-qa-artifact');
  }
  if (operation === 'check') argv.push('check');
  if (operation === 'restore') {
    const target = validateRestore(snapshotId, restoreTarget);
    argv.push('restore', snapshotId, '--target', target);
  }
  if (operation === 'retention-preview') {
    if (retentionDays !== 30) throw new Error('VPS retention preview is fixed at 30 days');
    argv.push('forget', '--dry-run', '--tag', 'portfolio-qa-vps', '--keep-daily', String(retentionDays));
  }
  return Object.freeze({ file: 'restic', argv: Object.freeze(argv), shell: false });
}
