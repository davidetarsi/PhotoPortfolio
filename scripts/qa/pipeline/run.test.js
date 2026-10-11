import { expect, test } from 'vitest';
import { assertOutputDirectory, runPipeline } from './run.js';
import { mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('rejects output outside the authorized root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'qa-out-'));
  try { await expect(assertOutputDirectory(root, outside)).rejects.toThrow(/outside|within/i); }
  finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});

test('rejects symlink components in output path', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const target = await mkdtemp(path.join(os.tmpdir(), 'qa-target-'));
  try {
    const link = path.join(root, 'linked');
    await symlink(await realpath(target), link, 'dir');
    await expect(assertOutputDirectory(root, path.join(link, 'run'))).rejects.toThrow(/symlink/i);
  } finally { await rm(root, { recursive: true, force: true }); await rm(target, { recursive: true, force: true }); }
});

test('runPipeline does not spawn or write anywhere when output escapes root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'qa-parent-'));
  const target = path.join(outside, 'must-not-exist');
  let spawned = false;
  try {
    const result = await runPipeline({ request: { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' }, root, outDir: target, spawnImpl: () => { spawned = true; throw new Error('must not run'); } });
    expect(result.status).toBe('UNVERIFIED');
    expect(spawned).toBe(false);
    await expect(readFile(path.join(target, 'manifest.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});
