import { randomBytes } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { chmod, lstat, mkdir, open, readFile, readdir, realpath, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';

function busy() {
  const error = new Error('QA runner lock is already held');
  error.code = 'RUN_LOCK_BUSY';
  return error;
}

async function safeControlRoot(controlRoot) {
  if (typeof controlRoot !== 'string' || !path.isAbsolute(controlRoot) || path.resolve(controlRoot) !== controlRoot) throw new TypeError('Invalid control root');
  const info = await lstat(controlRoot);
  const uid = process.geteuid?.() ?? process.getuid?.();
  if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== uid || (info.mode & 0o022) !== 0 || await realpath(controlRoot) !== controlRoot) throw new TypeError('Unsafe control root');
  return controlRoot;
}

export async function acquireRunLock({ controlRoot, request } = {}) {
  const root = await safeControlRoot(controlRoot);
  if (!request || typeof request !== 'object' || Array.isArray(request) || typeof request.runId !== 'string') throw new TypeError('Invalid lock request');
  const lockPath = path.join(root, 'runner.lock');
  try { await mkdir(lockPath, { mode: 0o700 }); }
  catch (error) { if (error.code === 'EEXIST') throw busy(); throw error; }
  await chmod(lockPath, 0o700);
  const token = randomBytes(32).toString('hex');
  const ownerPath = path.join(lockPath, 'owner.json');
  const ownerBytes = Buffer.from(`${JSON.stringify({ schemaVersion: 1, token, runId: request.runId })}\n`);
  try {
    const handle = await open(ownerPath, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(ownerBytes); await handle.chmod(0o600); } finally { await handle.close(); }
  } catch (error) {
    try { await rmdir(lockPath); } catch { /* preserve unexpected contents */ }
    if (error.code === 'EEXIST') throw busy();
    throw error;
  }
  let released = false;
  return {
    token,
    async release() {
      if (released) return;
      const lockInfo = await lstat(lockPath);
      if (!lockInfo.isDirectory() || lockInfo.isSymbolicLink() || await realpath(lockPath) !== lockPath) throw new Error('Lock owner directory changed');
      const ownerInfo = await lstat(ownerPath);
      if (!ownerInfo.isFile() || ownerInfo.isSymbolicLink() || ownerInfo.nlink !== 1 || (ownerInfo.mode & 0o077) !== 0 || await realpath(ownerPath) !== ownerPath) throw new Error('Lock owner record is unsafe');
      const current = await readFile(ownerPath);
      if (!current.equals(ownerBytes)) throw new Error('Lock owner record changed');
      const entries = await readdir(lockPath);
      if (entries.length !== 1 || entries[0] !== 'owner.json') throw new Error('Unexpected lock contents');
      await unlink(ownerPath);
      await rmdir(lockPath);
      released = true;
    },
  };
}
