import { createHash } from 'node:crypto';
import { constants, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { mkdir, open, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { S3Client } from '@aws-sdk/client-s3';
import { sha256Json, validateApplyPacket } from './apply-guard.js';
import { validOperationalApproval } from './approval.js';

const ADMIN_ROOT = '/etc/portfolio-qa';
const FIXED_FILES = Object.freeze({
  approval: `${ADMIN_ROOT}/offsite-approval.json`, registry: `${ADMIN_ROOT}/offsite-registry.json`,
  request: `${ADMIN_ROOT}/offsite-request.json`, credentials: `${ADMIN_ROOT}/r2-credentials.json`,
  runtime: `${ADMIN_ROOT}/restic-runtime.json`,
});
const BUCKET = 'vps-portfolio-qa-backups';
const RESTIC_PATH = '/opt/portfolio-qa/restic/0.19.1/restic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RESTIC_ID = /^[a-f0-9]{8,64}$/i;
const nativeContexts = new WeakSet();
const ROOTS = Object.freeze({
  backup: '/var/backups/vps', artifact: '/var/lib/portfolio-qa-admin/delivery',
  restore: '/var/lib/portfolio-qa-admin/restore',
});
const sha256 = value => createHash('sha256').update(value).digest('hex');

function assertSafeAncestors(file, fsImpl = { lstatSync, realpathSync }) {
  const absolute = path.resolve(file);
  let current = path.parse(absolute).root;
  for (const part of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    const stat = fsImpl.lstatSync(current);
    if (stat.isSymbolicLink() || stat.uid !== 0 || (stat.mode & 0o022) !== 0) throw new Error('NATIVE_PATH_INVALID');
  }
  if (fsImpl.realpathSync(absolute) !== absolute) throw new Error('NATIVE_PATH_INVALID');
}

async function hashRegularFile(file) {
  assertSafeAncestors(file);
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.uid !== 0) throw new Error('NATIVE_FILE_INVALID');
    const hash = createHash('sha256');
    for await (const chunk of handle.createReadStream({ autoClose: false })) hash.update(chunk);
    const finalStat = await handle.stat();
    if (stat.ino !== finalStat.ino || stat.size !== finalStat.size || stat.mtimeMs !== finalStat.mtimeMs) throw new Error('NATIVE_FILE_CHANGED');
    return hash.digest('hex');
  } finally { await handle.close(); }
}

export async function cleanupOwnedRestoreDirectory({ restoreTarget, runId, restoreRoot = ROOTS.restore,
  fsOps = { lstatSync, open, rm } } = {}) {
  if (path.dirname(restoreTarget ?? '') !== restoreRoot || !UUID.test(path.basename(restoreTarget ?? ''))) {
    throw new Error('NATIVE_RESTORE_PATH_INVALID');
  }
  const directory = fsOps.lstatSync(restoreTarget);
  if (!directory.isDirectory() || directory.isSymbolicLink() || directory.uid !== 0 || (directory.mode & 0o077) !== 0) {
    throw new Error('NATIVE_RESTORE_DIRECTORY_INVALID');
  }
  const markerPath = path.join(restoreTarget, '.qa04-run-id');
  const marker = fsOps.lstatSync(markerPath);
  if (!marker.isFile() || marker.uid !== 0 || (marker.mode & 0o077) !== 0) throw new Error('NATIVE_RESTORE_MARKER_INVALID');
  const handle = await fsOps.open(markerPath, constants.O_RDONLY | constants.O_NOFOLLOW);
  let value;
  try { const chunks = []; for await (const chunk of handle.createReadStream({ autoClose: false })) chunks.push(chunk); value = Buffer.concat(chunks).toString('utf8'); }
  finally { await handle.close(); }
  if (value !== runId) throw new Error('NATIVE_RESTORE_MARKER_INVALID');
  await fsOps.rm(restoreTarget, { recursive: true, force: false });
}

const nativeFs = Object.freeze({
  async inspectArchive({ archivePath }) {
    assertSafeAncestors(archivePath);
    const stat = lstatSync(archivePath);
    if (!stat.isFile() || stat.uid !== 0 || (stat.mode & 0o777) !== 0o600) throw new Error('NATIVE_ARCHIVE_INVALID');
    return { isFile: true, uid: stat.uid, mode: stat.mode, size: stat.size, mtimeMs: stat.mtimeMs,
      sha256: await hashRegularFile(archivePath), ancestorsSafe: true, symlinkFree: true };
  },
  async prepareRestoreDirectory({ restoreTarget, runId }) {
    if (!restoreTarget.startsWith(`${ROOTS.restore}/`) || path.dirname(restoreTarget) !== ROOTS.restore) throw new Error('NATIVE_RESTORE_PATH_INVALID');
    assertSafeAncestors(ROOTS.restore);
    await mkdir(restoreTarget, { mode: 0o700 });
    const marker = await open(path.join(restoreTarget, '.qa04-run-id'), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await marker.writeFile(runId, 'utf8'); await marker.sync(); } finally { await marker.close(); }
  },
  async inspectRestoredFile({ restoreTarget, restoredPath, runId }) {
    if (!restoredPath.startsWith(`${restoreTarget}/`)) throw new Error('NATIVE_RESTORE_PATH_INVALID');
    const markerPath = path.join(restoreTarget, '.qa04-run-id');
    assertSafeAncestors(markerPath);
    const marker = lstatSync(markerPath);
    if (!marker.isFile() || marker.uid !== 0 || (marker.mode & 0o077) !== 0) throw new Error('NATIVE_RESTORE_MARKER_INVALID');
    const markerContent = await open(markerPath, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const chunks = [];
      for await (const chunk of markerContent.createReadStream({ autoClose: false })) chunks.push(chunk);
      if (Buffer.concat(chunks).toString('utf8') !== runId) throw new Error('NATIVE_RESTORE_MARKER_INVALID');
    } finally { await markerContent.close(); }
    assertSafeAncestors(restoredPath);
    const stat = lstatSync(restoredPath);
    if (!stat.isFile() || stat.uid !== 0) throw new Error('NATIVE_RESTORE_FILE_INVALID');
    return { isFile: true, symlinkFree: true, sha256: await hashRegularFile(restoredPath), path: restoredPath };
  },
  async cleanupRestoreDirectory({ restoreTarget, runId }) {
    return cleanupOwnedRestoreDirectory({ restoreTarget, runId });
  },
});

function validateFixedFile(file, fsImpl) {
  if (!Object.values(FIXED_FILES).includes(file)) throw new Error('NATIVE_PATH_INVALID');
  let current = path.parse(file).root;
  try {
    for (const part of file.slice(current.length).split(path.sep).filter(Boolean)) {
      current = path.join(current, part);
      const stat = fsImpl.lstatSync(current);
      if (stat.isSymbolicLink()) throw new Error('NATIVE_SYMLINK_REJECTED');
      if (stat.isDirectory() && (stat.uid !== 0 || (stat.mode & 0o022) !== 0)) {
        throw new Error('NATIVE_OWNER_REQUIRED');
      }
    }
    const stat = fsImpl.lstatSync(file);
    if (!stat.isFile() || stat.uid !== 0 || (stat.mode & 0o077) !== 0 || fsImpl.realpathSync(file) !== file) {
      throw new Error('NATIVE_OWNER_REQUIRED');
    }
    return fsImpl.readFileSync(file);
  } catch (error) {
    if (/^NATIVE_/.test(error?.message ?? '')) throw error;
    throw new Error('NATIVE_FILE_INVALID');
  }
}

function parseJson(bytes, category) {
  try { return JSON.parse(bytes.toString('utf8')); }
  catch { throw new Error(category); }
}

function checkRootFile(file, fsImpl) {
  let current = path.parse(file).root;
  try {
    for (const part of file.slice(current.length).split(path.sep).filter(Boolean)) {
      current = path.join(current, part);
      const stat = fsImpl.lstatSync(current);
      if (stat.isSymbolicLink()) throw new Error('NATIVE_SYMLINK_REJECTED');
      if (stat.isDirectory() && (stat.uid !== 0 || (stat.mode & 0o022) !== 0)) throw new Error('NATIVE_OWNER_REQUIRED');
    }
    const stat = fsImpl.lstatSync(file);
    if (!stat.isFile() || stat.uid !== 0 || (stat.mode & 0o022) !== 0 || fsImpl.realpathSync(file) !== file) {
      throw new Error('NATIVE_OWNER_REQUIRED');
    }
    return stat;
  } catch (error) {
    if (/^NATIVE_/.test(error?.message ?? '')) throw error;
    throw new Error('NATIVE_FILE_INVALID');
  }
}

export function safeSpawn(file, argv, { env = {}, timeoutMs = 600_000, maxOutputBytes = 1_000_000 } = {}) {
  return new Promise(resolve => {
    let child;
    let stdout = '';
    let timedOut = false;
    let stopped = false;
    let killTimer;
    try {
      child = spawn(file, argv, { cwd: '/', shell: false, detached: process.platform !== 'win32', env, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      resolve({ exitCode: 127, stdout: '', timedOut: false });
      return;
    }
    const killOwnedProcess = signal => {
      if (process.platform === 'win32') child.kill(signal);
      else {
        try { process.kill(-child.pid, signal); } catch { child.kill(signal); }
      }
    };
    const stopChild = () => {
      if (stopped) return;
      stopped = true;
      timedOut = true;
      killOwnedProcess('SIGTERM');
      killTimer = setTimeout(() => killOwnedProcess('SIGKILL'), 2_000);
      killTimer.unref?.();
    };
    const timeout = setTimeout(stopChild, timeoutMs);
    timeout.unref?.();
    child.stdout.on('data', chunk => {
      if (Buffer.byteLength(stdout) + chunk.length <= maxOutputBytes) stdout += chunk.toString('utf8');
      else if (maxOutputBytes !== 0) stopChild();
    });
    child.on('error', () => {
      clearTimeout(timeout);
      clearTimeout(killTimer);
      if (timedOut) killOwnedProcess('SIGKILL');
      resolve({ exitCode: 127, stdout: '', timedOut });
    });
    child.on('close', code => {
      clearTimeout(timeout);
      clearTimeout(killTimer);
      if (timedOut) killOwnedProcess('SIGKILL');
      resolve({ exitCode: code ?? 1, stdout: timedOut ? '' : stdout, timedOut });
    });
  });
}

function requestValid(request) {
  if (!(request && Object.keys(request).length === 4
    && Object.keys(request).sort().join(',') === 'archivePath,kind,schemaVersion,sha256'
    && request.schemaVersion === 1 && ['backup', 'artifact'].includes(request.kind)
    && typeof request.archivePath === 'string' && path.isAbsolute(request.archivePath)
    && /^[a-f0-9]{64}$/.test(request.sha256 ?? ''))) return false;
  if (path.resolve(request.archivePath) !== request.archivePath || request.archivePath.split(path.sep).includes('..')) return false;
  const root = request.kind === 'artifact' ? ROOTS.artifact : ROOTS.backup;
  const relative = path.relative(root, request.archivePath);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`)
    || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:tar\.gz|tgz)$/.test(path.basename(request.archivePath))) return false;
  if (request.kind === 'backup') return !relative.includes(path.sep);
  const parts = relative.split(path.sep);
  return parts.length === 2 && UUID.test(parts[0]);
}

/** Root-only, fixed-path loader for the native service. Call only after CLI apply authorization. */
export async function loadNativeContext({ uid = process.getuid?.(), fsImpl = { lstatSync, readFileSync, realpathSync },
  paths, s3ClientFactory = options => new S3Client(options), spawnImpl = safeSpawn,
  programPath = process.argv[1] } = {}) {
  if (paths !== undefined) throw new Error('NATIVE_OVERRIDE_REJECTED');
  if (uid !== 0) throw new Error('NATIVE_ROOT_REQUIRED');
  if (!programPath || path.resolve(programPath) !== path.resolve(process.argv[1] ?? '')) throw new Error('NATIVE_PROGRAM_MISMATCH');
  const files = Object.fromEntries(['approval', 'registry', 'request', 'runtime'].map(key => [key,
    parseJson(validateFixedFile(FIXED_FILES[key], fsImpl), `NATIVE_${key.toUpperCase()}_MALFORMED`)]));
  const request = files.request;
  if (!requestValid(request)) throw new Error('NATIVE_REQUEST_INVALID');
  const packet = files.approval;
  const programStat = checkRootFile(programPath, fsImpl);
  const programDigest = sha256(fsImpl.readFileSync(programPath));
  if (programStat.uid !== 0) throw new Error('NATIVE_OWNER_REQUIRED');
  let authorized;
  try {
    authorized = validateApplyPacket({ packet, registry: files.registry, approval: packet?.approval,
      expectedPlanDigest: packet?.approval?.planDigest, programSha256: programDigest,
      requiredGates: ['restrictedCredentialsVerified', 'quotaVerified', 'passwordCustodyVerified',
        ...(request.kind === 'artifact' ? ['offsiteCopyVerified'] : [])] });
  } catch { throw new Error('NATIVE_AUTHORIZATION_BLOCKED'); }
  if (!validOperationalApproval(packet.approval)) throw new Error('NATIVE_APPROVAL_INVALID');
  const destination = authorized.destinations.find(item => item?.id === packet.approval.offsite?.registeredDestinationId);
  if (!destination || destination.backend !== 's3'
    || !/^s3:https:\/\/[a-z0-9.-]+\.r2\.cloudflarestorage\.com\/vps-portfolio-qa-backups$/.test(destination.repository)
    || packet.approval.offsite.backend !== 's3') throw new Error('NATIVE_DESTINATION_INVALID');
  if (sha256Json({ schemaVersion: 1, operation: request.kind === 'artifact' ? 'backup-artifact' : 'backup',
    archivePath: request.archivePath, sha256: request.sha256, destinationId: destination.id,
    maintenanceMode: packet.approval.maintenanceMode, retentionDays: packet.approval.offsite.retentionDays }) !== packet.approval.planDigest) {
    throw new Error('NATIVE_REQUEST_DIGEST_MISMATCH');
  }
  const runtime = files.runtime;
  if (Object.keys(runtime).sort().join(',') !== 'schemaVersion,sha256,version'
    || runtime.schemaVersion !== 1 || runtime.version !== '0.19.1' || !/^[a-f0-9]{64}$/.test(runtime.sha256 ?? '')) {
    throw new Error('NATIVE_RUNTIME_INVALID');
  }
  const resticStat = checkRootFile(RESTIC_PATH, fsImpl);
  if ((resticStat.mode & 0o111) === 0) throw new Error('NATIVE_RUNTIME_NOT_EXECUTABLE');
  if (sha256(fsImpl.readFileSync(RESTIC_PATH)) !== runtime.sha256) throw new Error('NATIVE_RUNTIME_DIGEST_MISMATCH');
  const passwordFile = destination.passwordFile;
  const passwordStat = checkRootFile(passwordFile, fsImpl);
  if ((passwordStat.mode & 0o077) !== 0) throw new Error('NATIVE_PASSWORD_PERMISSIONS_INVALID');
  files.credentials = parseJson(validateFixedFile(FIXED_FILES.credentials, fsImpl), 'NATIVE_CREDENTIALS_MALFORMED');
  const credentials = files.credentials;
  if (Object.keys(credentials).sort().join(',') !== 'accessKeyId,endpoint,secretAccessKey'
    || typeof credentials.accessKeyId !== 'string' || !credentials.accessKeyId
    || typeof credentials.secretAccessKey !== 'string' || !credentials.secretAccessKey
    || !/^https:\/\/[a-z0-9.-]+\.r2\.cloudflarestorage\.com$/.test(credentials.endpoint ?? '')
    || destination.repository !== `s3:${credentials.endpoint}/${BUCKET}`) {
    throw new Error('NATIVE_CREDENTIALS_INVALID');
  }
  const client = s3ClientFactory({ endpoint: credentials.endpoint, region: 'auto', forcePathStyle: true,
    maxAttempts: 1, credentials: { accessKeyId: credentials.accessKeyId, secretAccessKey: credentials.secretAccessKey } });
  const resticEnv = { AWS_ACCESS_KEY_ID: credentials.accessKeyId, AWS_SECRET_ACCESS_KEY: credentials.secretAccessKey,
    AWS_DEFAULT_REGION: 'auto' };
  const resticPrefix = ['--repo', destination.repository, '--password-file', destination.passwordFile];
  const expectedTag = request.kind === 'artifact' ? 'portfolio-qa-artifact' : 'portfolio-qa-vps';
  const allowRestic = args => {
    if (!resticPrefix.every((part, index) => args[index] === part)) return false;
    const rest = args.slice(resticPrefix.length);
    if (rest[0] === 'backup') return rest.length === 6 && rest[1] === '--tag' && rest[2] === expectedTag
      && rest[3] === '--json' && rest[4] === '--' && rest[5] === request.archivePath;
    if (rest[0] === 'snapshots') return rest.length === 4 && rest[1] === '--json'
      && rest[2] === '--tag' && rest[3] === expectedTag;
    if (rest[0] === 'restore') return rest.length === 4 && RESTIC_ID.test(rest[1])
      && rest[2] === '--target' && path.dirname(rest[3]) === ROOTS.restore && UUID.test(path.basename(rest[3]));
    return false;
  };
  const execImpl = async ({ argv, timeoutMs = 600_000 }) => {
    if (!Array.isArray(argv) || argv.some(value => typeof value !== 'string')) {
      return { exitCode: 126, stdout: '', timedOut: false };
    }
    if (argv[0] === 'restic' && allowRestic(argv.slice(1))) return spawnImpl(RESTIC_PATH, argv.slice(1), { env: resticEnv, timeoutMs });
    if (argv[0] === 'gzip' && argv.length === 4 && argv[1] === '-t' && argv[2] === '--'
      && argv[3] === request.archivePath) {
      return spawnImpl('/usr/bin/gzip', argv.slice(1), { env: {}, timeoutMs: 60_000, maxOutputBytes: 0 });
    }
    if (argv[0] === 'tar' && argv.length === 3 && argv[1] === '-tzf' && argv[2] === request.archivePath) {
      return spawnImpl('/usr/bin/tar', argv.slice(1), { env: {}, timeoutMs: 60_000, maxOutputBytes: 0 });
    }
    return { exitCode: 126, stdout: '', timedOut: false };
  };
  const context = Object.freeze({ request, approval: packet.approval, destination, gates: authorized.gates,
    client, execImpl, archiveCheckImpl: execImpl, fsImpl: nativeFs, roots: ROOTS, bucket: BUCKET,
    runtime: Object.freeze({ version: runtime.version, sha256: runtime.sha256 }) });
  nativeContexts.add(context);
  return context;
}

export function isNativeContext(context) { return Boolean(context && nativeContexts.has(context)); }
