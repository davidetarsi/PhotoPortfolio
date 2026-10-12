import { lstat, mkdir, mkdtemp, realpath, rm, stat, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { withExportLock } from './export-lock.js';

describe('withExportLock', () => {
  test('serializes contenders and releases its own lock', async () => {
    const root = await realpath(await mkdtemp(path.join(tmpdir(), 'qa04-lock-')));
    try {
      const lockPath = path.join(root, 'export.lock');
      let release;
      let signalStarted;
      const started = new Promise(resolve => { signalStarted = resolve; });
      const first = withExportLock({ lockPath, runId: '123e4567-e89b-42d3-a456-426614174000' }, () => new Promise(resolve => { release = resolve; signalStarted(); }));
      await started;
      expect((await stat(lockPath)).mode & 0o777).toBe(0o600);
      await expect(withExportLock({ lockPath, runId: '123e4567-e89b-42d3-a456-426614174001' }, async () => 'bad')).rejects.toThrow('EXPORT_LOCK_BUSY');
      release('done');
      await expect(first).resolves.toBe('done');
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  test('requires UUID run id and refuses symlink parents', async () => {
    await expect(withExportLock({ lockPath: '/tmp/x', runId: 'bad' }, async () => 1)).rejects.toThrow('EXPORT_RUN_ID_INVALID');
  });

  test('rejects a symlink parent and never removes a replacement lock', async () => {
    const root = await realpath(await mkdtemp(path.join(tmpdir(), 'qa04-lock-links-')));
    const linked = `${root}-link`;
    try {
      await symlink(root, linked);
      await expect(withExportLock({ lockPath: path.join(linked, 'export.lock'),
        runId: '123e4567-e89b-42d3-a456-426614174000' }, async () => 'bad')).rejects.toThrow('EXPORT_LOCK_PARENT_INVALID');

      const lockPath = path.join(root, 'export.lock');
      await withExportLock({ lockPath, runId: '123e4567-e89b-42d3-a456-426614174001' }, async () => {
        await unlink(lockPath);
        await writeFile(lockPath, 'replacement', { mode: 0o600 });
      });
      await expect(lstat(lockPath)).resolves.toBeTruthy();
    } finally {
      await rm(linked, { force: true });
      await rm(root, { recursive: true, force: true });
    }
  });

  test('rejects a symlink in an ancestor above the immediate parent', async () => {
    const root = await realpath(await mkdtemp(path.join(tmpdir(), 'qa04-lock-ancestor-')));
    const linked = `${root}-ancestor-link`;
    try {
      await mkdir(path.join(root, 'nested'));
      await symlink(root, linked);
      await expect(withExportLock({ lockPath: path.join(linked, 'nested', 'export.lock'),
        runId: '123e4567-e89b-42d3-a456-426614174000' }, async () => 'bad'))
        .rejects.toThrow('EXPORT_LOCK_PARENT_INVALID');
    } finally {
      await rm(linked, { force: true });
      await rm(root, { recursive: true, force: true });
    }
  });
});
