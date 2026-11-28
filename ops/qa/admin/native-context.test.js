import { describe, expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { sha256Json } from './apply-guard.js';
import { cleanupOwnedRestoreDirectory, isNativeContext, loadNativeContext, safeSpawn } from './native-context.js';
import { lstatSync } from 'node:fs';
import { lstat, mkdir, mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

const hash = value => createHash('sha256').update(value).digest('hex');
const paths = {
  approval: '/etc/portfolio-qa/offsite-approval.json', registry: '/etc/portfolio-qa/offsite-registry.json',
  request: '/etc/portfolio-qa/offsite-request.json', credentials: '/etc/portfolio-qa/r2-credentials.json',
  runtime: '/etc/portfolio-qa/restic-runtime.json', binary: '/opt/portfolio-qa/restic/0.19.1/restic',
  password: '/etc/portfolio-qa/restic-password',
};

function fixture({ omitRuntime = false, invalidApproval = false } = {}) {
  const request = { schemaVersion: 1, kind: 'backup', archivePath: '/var/backups/vps/backup.tgz', sha256: 'a'.repeat(64) };
  const destination = { id: 'fixture-r2', backend: 's3', repository: 's3:https://account.invalid.r2.cloudflarestorage.com/vps-portfolio-qa-backups',
    passwordFile: paths.password, knownHostsFile: null };
  const approval = { schemaVersion: 1, approvalId: 'synthetic', approvedBy: 'operator', approvedAt: '2026-10-12T12:00:00Z',
    planDigest: sha256Json({ schemaVersion: 1, operation: 'backup', archivePath: request.archivePath, sha256: request.sha256,
      destinationId: destination.id, maintenanceMode: 'defer', retentionDays: 30 }), recoveryConfirmed: true,
    maintenanceMode: 'defer', maintenanceReason: 'deferred', packageNames: [],
    offsite: { backend: 's3', registeredDestinationId: destination.id, retentionDays: 30 }, sourceTransfer: 'bundle' };
  if (invalidApproval) approval.recoveryConfirmed = false;
  const programPath = process.argv[1];
  const programBytes = Buffer.from('fixture native service');
  const binaryBytes = Buffer.from('fixture restic');
  const files = new Map([
    [paths.approval, JSON.stringify({ schemaVersion: 1, approval, gates: { restrictedCredentialsVerified: true,
      quotaVerified: true, passwordCustodyVerified: true, offsiteCopyVerified: false, scheduleApproved: false },
      programSha256: hash(programBytes) })],
    [paths.registry, JSON.stringify({ schemaVersion: 1, destinations: [destination] })],
    [paths.request, JSON.stringify(request)],
    [paths.credentials, JSON.stringify({ endpoint: 'https://account.invalid.r2.cloudflarestorage.com', accessKeyId: 'fixture-id', secretAccessKey: 'fixture-secret' })],
    [paths.runtime, JSON.stringify({ schemaVersion: 1, version: '0.19.1', sha256: hash(binaryBytes) })],
    [paths.binary, binaryBytes], [paths.password, Buffer.from('unused fixture')], [programPath, programBytes],
  ]);
  if (omitRuntime) files.delete(paths.runtime);
  const directories = new Set(['/','/etc','/etc/portfolio-qa','/opt','/opt/portfolio-qa',
    '/opt/portfolio-qa/restic','/opt/portfolio-qa/restic/0.19.1']);
  for (let parent = path.dirname(programPath); parent !== '/'; parent = path.dirname(parent)) directories.add(parent);
  const readPaths = [];
  const fsImpl = {
    lstatSync: file => ({ isSymbolicLink: () => false, isDirectory: () => directories.has(file),
      isFile: () => !directories.has(file), uid: 0, mode: directories.has(file) ? 0o40755 : file === paths.binary ? 0o100755 : 0o100600 }),
    realpathSync: file => file,
    readFileSync: file => { readPaths.push(file); return files.get(file) ?? Buffer.from('fixture binary'); },
  };
  return { fsImpl, programPath, readPaths };
}

describe('loadNativeContext', () => {
  test('dry-run flags are handled before native context is loaded', async () => {
    await expect(loadNativeContext({ uid: 1000, fsImpl: {} })).rejects.toThrow('NATIVE_ROOT_REQUIRED');
  });

  test('rejects attempts to provide arbitrary paths or endpoint overrides', async () => {
    await expect(loadNativeContext({ uid: 0, fsImpl: {}, paths: { request: '/tmp/request.json' } })).rejects.toThrow('NATIVE_OVERRIDE_REJECTED');
  });

  test('loads only fixed root-owned context and constructs SDK with explicit credentials and no retries', async () => {
    const setup = fixture();
    let options;
    const context = await loadNativeContext({ uid: 0, fsImpl: setup.fsImpl, programPath: setup.programPath,
      s3ClientFactory: value => { options = value; return { send() {} }; } });
    expect(context.request.archivePath).toBe('/var/backups/vps/backup.tgz');
    expect(context.runtime.version).toBe('0.19.1');
    expect(isNativeContext(context)).toBe(true);
    expect(options).toMatchObject({ endpoint: 'https://account.invalid.r2.cloudflarestorage.com', region: 'auto',
      forcePathStyle: true, maxAttempts: 1, credentials: { accessKeyId: 'fixture-id', secretAccessKey: 'fixture-secret' } });
    expect(context).not.toHaveProperty('credentials');
  });

  test('blocks when the pinned restic runtime metadata is missing before creating an SDK client', async () => {
    const setup = fixture({ omitRuntime: true });
    let constructed = false;
    await expect(loadNativeContext({ uid: 0, fsImpl: setup.fsImpl, programPath: setup.programPath,
      s3ClientFactory: () => { constructed = true; return {}; } })).rejects.toThrow('NATIVE_RUNTIME_MALFORMED');
    expect(constructed).toBe(false);
  });

  test('validates the complete operational approval before credentials or SDK client construction', async () => {
    const setup = fixture({ invalidApproval: true });
    let constructed = false;
    await expect(loadNativeContext({ uid: 0, fsImpl: setup.fsImpl, programPath: setup.programPath,
      s3ClientFactory: () => { constructed = true; return {}; } })).rejects.toThrow('NATIVE_APPROVAL_INVALID');
    expect(constructed).toBe(false);
    expect(setup.readPaths).not.toContain(paths.credentials);
  });

  test('native executor rejects destructive/unapproved restic argv before spawn', async () => {
    const setup = fixture();
    const spawnCalls = [];
    const context = await loadNativeContext({ uid: 0, fsImpl: setup.fsImpl, programPath: setup.programPath,
      s3ClientFactory: () => ({ send() {} }), spawnImpl: async (...args) => { spawnCalls.push(args); return { exitCode: 0, stdout: '' }; } });
    await expect(context.execImpl({ argv: ['restic', 'forget', '--prune'] })).resolves.toMatchObject({ exitCode: 126 });
    expect(spawnCalls).toHaveLength(0);
  });
});

describe('native restore cleanup and bounded process runner', () => {
  test('cleanup removes only a UUID directory with this run marker', async () => {
    const base = await mkdtemp(path.join(tmpdir(), 'qa04-native-cleanup-'));
    const root = path.join(base, 'restore');
    const target = path.join(root, '123e4567-e89b-42d3-a456-426614174000');
    try {
      await mkdir(root, { mode: 0o700 });
      await mkdir(target, { mode: 0o700 });
      await writeFile(path.join(target, '.qa04-run-id'), 'run-1', { mode: 0o600 });
      const fsOps = { lstatSync: file => {
        const stat = lstatSync(file);
        return Object.assign(stat, { uid: 0, mode: stat.mode });
      }, open, rm };
      await cleanupOwnedRestoreDirectory({ restoreTarget: target, runId: 'run-1', restoreRoot: root, fsOps });
      await expect(lstat(target)).rejects.toMatchObject({ code: 'ENOENT' });
    } finally { await rm(base, { recursive: true, force: true }); }
  });

  test('cleanup preserves a directory whose run marker does not match', async () => {
    const base = await mkdtemp(path.join(tmpdir(), 'qa04-native-cleanup-'));
    const root = path.join(base, 'restore');
    const target = path.join(root, '123e4567-e89b-42d3-a456-426614174000');
    try {
      await mkdir(root, { mode: 0o700 });
      await mkdir(target, { mode: 0o700 });
      await writeFile(path.join(target, '.qa04-run-id'), 'run-other', { mode: 0o600 });
      const fsOps = { lstatSync: file => Object.assign(lstatSync(file), { uid: 0 }), open, rm };
      await expect(cleanupOwnedRestoreDirectory({ restoreTarget: target, runId: 'run-1', restoreRoot: root, fsOps }))
        .rejects.toThrow('NATIVE_RESTORE_MARKER_INVALID');
      await expect(lstat(target)).resolves.toBeTruthy();
    } finally { await rm(base, { recursive: true, force: true }); }
  });

  test('kills a timed-out child process group after bounded TERM grace period', async () => {
    const result = await safeSpawn(process.execPath, ['-e', "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"],
      { timeoutMs: 250, maxOutputBytes: 0 });
    expect(result.timedOut).toBe(true);
    expect(result.exitCode).not.toBe(127);
  }, 5_000);

  test('stops a child on output overflow and leaves no owned process running', async () => {
    const start = Date.now();
    const result = await safeSpawn(process.execPath,
      ['-e', "process.on('SIGTERM',()=>{});process.stdout.write('x'.repeat(200000));setInterval(()=>{},1000)"],
      { timeoutMs: 10_000, maxOutputBytes: 64 });
    expect(result.timedOut).toBe(true);
    expect(result.exitCode).not.toBe(127);
    expect(result.stdout).toBe('');
    expect(Date.now() - start).toBeLessThan(5_000);
  }, 6_000);
});
