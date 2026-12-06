import { mkdtemp, readFile, readdir, rm, stat, writeFile, mkdir, realpath, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { acquireRunLock } from './lock.js';

const roots = [];
async function root() {
  const value = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-lock-')));
  roots.push(value);
  return value;
}
afterEach(async () => { await Promise.all(roots.splice(0).map(value => rm(value, { recursive: true, force: true }))); });

describe('acquireRunLock', () => {
  it('serializes owners and removes only its own lock', async () => {
    const controlRoot = await root();
    const first = await acquireRunLock({ controlRoot, request: { runId: 'a' } });
    await expect(acquireRunLock({ controlRoot, request: { runId: 'b' } })).rejects.toMatchObject({ code: 'RUN_LOCK_BUSY' });
    const record = JSON.parse(await readFile(path.join(controlRoot, 'runner.lock', 'owner.json'), 'utf8'));
    expect(record.token).toBe(first.token);
    await first.release();
    expect(await readdir(controlRoot)).toEqual([]);
  });

  it('preserves changed owner evidence and refuses release', async () => {
    const controlRoot = await root();
    const lock = await acquireRunLock({ controlRoot, request: { runId: 'a' } });
    const owner = path.join(controlRoot, 'runner.lock', 'owner.json');
    await writeFile(owner, '{"token":"replaced"}\n');
    await expect(lock.release()).rejects.toThrow(/owner/i);
    expect(await stat(owner)).toBeTruthy();
    await expect(acquireRunLock({ controlRoot, request: { runId: 'b' } })).rejects.toMatchObject({ code: 'RUN_LOCK_BUSY' });
  });

  it('preserves unexpected lock contents', async () => {
    const controlRoot = await root();
    const lock = await acquireRunLock({ controlRoot, request: { runId: 'a' } });
    await writeFile(path.join(controlRoot, 'runner.lock', 'extra'), 'keep');
    await expect(lock.release()).rejects.toThrow(/contents/i);
    expect(await readFile(path.join(controlRoot, 'runner.lock', 'extra'), 'utf8')).toBe('keep');
  });

  it('rejects unsafe lock parents', async () => {
    const parent = await root();
    const controlRoot = path.join(parent, 'not-created');
    await mkdir(controlRoot, { mode: 0o777 });
    await chmod(controlRoot, 0o777);
    await expect(acquireRunLock({ controlRoot, request: { runId: 'a' } })).rejects.toThrow();
  });
});
