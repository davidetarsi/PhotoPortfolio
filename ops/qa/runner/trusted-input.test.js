import { chmod, link, lstat, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadTrustedRequest } from './trusted-input.js';

const roots = [];
const uid = process.geteuid();
const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' };
async function temp() {
  const baseDir = path.join(process.cwd(), '.superpowers/sdd/2026-10-18-qa-runner-p2-controller');
  await mkdir(baseDir, { recursive: true, mode: 0o700 });
  const root = await realpath(await mkdtemp(path.join(baseDir, '.trusted-input-')));
  roots.push(root);
  return root;
}
async function inputFile(base, contents = JSON.stringify(request)) {
  const dir = path.join(base, 'request-dir');
  await mkdir(dir, { mode: 0o700 });
  const file = path.join(dir, 'request.json');
  await writeFile(file, contents, { mode: 0o600 });
  await chmod(file, 0o600);
  return file;
}
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

describe('loadTrustedRequest', () => {
  it('loads only an exact root-owned-style request file and freezes the value', async () => {
    const file = await inputFile(await temp());
    const loaded = await loadTrustedRequest({ file, ownerUid: uid });
    expect(loaded).toEqual(request);
    expect(Object.isFrozen(loaded)).toBe(true);
    expect(() => { loaded.profile = 'extended'; }).toThrow();
  });

  it.each([
    ['extra key', JSON.stringify({ ...request, out: '/tmp/out' })],
    ['invalid profile', JSON.stringify({ ...request, profile: 'arbitrary' })],
    ['oversized JSON', JSON.stringify(request) + ' '.repeat(65 * 1024)],
    ['invalid JSON', '{'],
  ])('rejects %s', async (_name, contents) => {
    const file = await inputFile(await temp(), contents);
    await expect(loadTrustedRequest({ file, ownerUid: uid })).rejects.toThrow();
  });

  it('rejects symlinks, hardlinks and writable ancestors', async () => {
    const base = await temp();
    const file = await inputFile(base);
    const linkPath = path.join(base, 'linked.json');
    await symlink(file, linkPath);
    await expect(loadTrustedRequest({ file: linkPath, ownerUid: uid })).rejects.toThrow();
    const hardPath = path.join(base, 'hard.json');
    await link(file, hardPath);
    await expect(loadTrustedRequest({ file: hardPath, ownerUid: uid })).rejects.toThrow();
    await chmod(path.dirname(file), 0o777);
    await expect(loadTrustedRequest({ file, ownerUid: uid })).rejects.toThrow(/ancestor/i);
  });

  it('rejects wrong owner and noncanonical file paths', async () => {
    const file = await inputFile(await temp());
    await expect(loadTrustedRequest({ file, ownerUid: uid + 1 })).rejects.toThrow(/owner/i);
    await expect(loadTrustedRequest({ file: `${path.dirname(file)}/./request.json`, ownerUid: uid })).rejects.toThrow(/canonical/i);
  });
});
