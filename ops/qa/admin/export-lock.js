import { constants } from 'node:fs';
import { lstat, open, realpath, unlink } from 'node:fs/promises';
import path from 'node:path';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function verifyParent(parent) {
  const absolute = path.resolve(parent);
  let current = path.parse(absolute).root;
  for (const component of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    const stat = await lstat(current).catch(() => null);
    if (!stat || stat.isSymbolicLink() || (current === absolute && (!stat.isDirectory() || (stat.mode & 0o022) !== 0))
      || await realpath(current).catch(() => null) !== current) throw new Error('EXPORT_LOCK_PARENT_INVALID');
  }
}

/** Exclusive lock; busy/stale locks are never retried, stolen, or removed. */
export async function withExportLock({ lockPath, runId }, callback) {
  if (typeof lockPath !== 'string' || !path.isAbsolute(lockPath) || typeof callback !== 'function') {
    throw new Error('EXPORT_LOCK_ARGUMENT_INVALID');
  }
  if (!UUID.test(runId ?? '')) throw new Error('EXPORT_RUN_ID_INVALID');
  const absolute = path.resolve(lockPath);
  const parent = path.dirname(absolute);
  await verifyParent(parent);
  let handle;
  try {
    handle = await open(absolute, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600);
  } catch (error) {
    if (error?.code === 'EEXIST') throw new Error('EXPORT_LOCK_BUSY');
    throw new Error('EXPORT_LOCK_CREATE_FAILED');
  }
  const created = await handle.stat();
  try {
    await handle.writeFile(`${JSON.stringify({ schemaVersion: 1, runId })}\n`, { encoding: 'utf8' });
    await handle.sync();
    return await callback();
  } finally {
    await handle.close();
    const current = await lstat(absolute).catch(() => null);
    if (current && current.isFile() && !current.isSymbolicLink()
      && current.dev === created.dev && current.ino === created.ino) {
      await unlink(absolute).catch(() => {});
    }
  }
}
