import { constants as fsConstants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';

const MAX_REQUEST_BYTES = 64 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const requestKeys = ['schemaVersion', 'runId', 'sha', 'profile'];
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const nested of Object.values(value)) freeze(nested);
    Object.freeze(value);
  }
  return value;
}
function validateRequest(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== requestKeys.length
    || !requestKeys.every(key => Object.hasOwn(value, key)) || value.schemaVersion !== 1
    || typeof value.runId !== 'string' || !UUID.test(value.runId) || typeof value.sha !== 'string' || !SHA.test(value.sha)
    || typeof value.profile !== 'string' || !['core', 'extended'].includes(value.profile)) throw new TypeError('Invalid trusted job request');
  return freeze(value);
}
async function verifyAncestors(file, ownerUid) {
  let current = path.dirname(file);
  while (true) {
    const info = await lstat(current);
    if (!info.isDirectory() || info.isSymbolicLink() || ![0, ownerUid].includes(info.uid) || (info.mode & 0o022) !== 0 || await realpath(current) !== current) throw new TypeError(`Unsafe trusted request ancestor owner or mode: ${current}`);
    if (current === path.dirname(current)) break;
    current = path.dirname(current);
  }
}

/** Reads an authorization request only from a protected, non-link file and protected ancestry. */
export async function loadTrustedRequest({ file, ownerUid = 0 } = {}) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || !Number.isInteger(ownerUid) || ownerUid < 0) throw new TypeError('Invalid trusted request path or owner');
  if (path.resolve(file) !== file) throw new TypeError('Noncanonical trusted request path');
  await verifyAncestors(file, ownerUid);
  const before = await lstat(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.uid !== ownerUid || (before.mode & 0o022) !== 0
    || before.size > MAX_REQUEST_BYTES || await realpath(file) !== file) throw new TypeError('Unsafe trusted request file owner, mode, link, or size');
  const handle = await open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.nlink !== 1 || opened.uid !== ownerUid || opened.dev !== before.dev || opened.ino !== before.ino || opened.size > MAX_REQUEST_BYTES) throw new TypeError('Trusted request changed before read');
    const buffer = Buffer.alloc(MAX_REQUEST_BYTES + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    const after = await handle.stat();
    const current = await lstat(file);
    if (length > MAX_REQUEST_BYTES || after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size
      || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs || current.dev !== before.dev || current.ino !== before.ino
      || current.size !== before.size || current.mtimeMs !== before.mtimeMs || current.ctimeMs !== before.ctimeMs) throw new TypeError('Trusted request changed during read');
    let parsed;
    try { parsed = JSON.parse(buffer.subarray(0, length).toString('utf8')); } catch { throw new TypeError('Invalid trusted request JSON'); }
    return validateRequest(parsed);
  } finally { await handle.close(); }
}
