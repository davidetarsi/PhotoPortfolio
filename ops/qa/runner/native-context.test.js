import { describe, expect, it } from 'vitest';
import { buildNativePlanDigest, loadNativeContext, NATIVE_PATHS } from './native-context.js';
import { createNativeAdapter } from './native-adapter.js';

const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' };
const policy = { sourceRoot: '/srv/portfolio-qa/source', workspaceRoot: '/srv/portfolio-qa/workspaces', approvedShas: [request.sha], profiles: ['core'] };
const runtime = { schemaVersion: 1, node: { version: '24.21.0', sha256: '1'.repeat(64) }, npm: { sha256: '2'.repeat(64) }, versions: { node: '24.21.0', playwright: '1.63.0', wrangler: '4.149.0', os: 'linux', arch: 'x64' } };
const cacheProvenance = { schemaVersion: 1, lockSha256: '3'.repeat(64), treeSha256: '4'.repeat(64) };
const requestFile = `/var/lib/portfolio-qa/requests/${request.runId}.json`;

function readerDependencies({ variant = 'valid' } = {}) {
  const bytes = Buffer.from(`${JSON.stringify(request)}\n`);
  const base = { uid: 0, mode: 0o100444, nlink: 1, size: bytes.length, dev: 1, ino: 7, mtimeMs: 1, ctimeMs: 1,
    isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false };
  if (variant === 'hardlink') base.nlink = 2;
  if (variant === 'wrong-owner') base.uid = 501;
  if (variant === 'oversize') base.size = 65 * 1024;
  const missing = new Set([NATIVE_PATHS.policy, NATIVE_PATHS.activation, NATIVE_PATHS.readiness, NATIVE_PATHS.runtime, NATIVE_PATHS.cacheProvenance]);
  const stat = file => {
    if (file === requestFile) return { ...base, isSymbolicLink: () => variant === 'symlink' };
    if (missing.has(file)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    return { ...base, mode: 0o040755, size: 0, isFile: () => false, isDirectory: () => true };
  };
  return {
    platform: 'linux', uid: 0, now: () => new Date('2026-10-18T10:00:00.000Z'),
    lstat: async file => stat(file), realpath: async file => file,
    fs: { lstat: async file => stat(file), realpath: async file => file, open: async (file, flags) => {
      let stats = 0;
      let cursor = 0;
      return {
        stat: async () => ({ ...base, ...(variant === 'race' && ++stats > 1 ? { mtimeMs: 2 } : {}) }), close: async () => {},
        async read(target, offset, length, position) { const start = Number.isInteger(position) ? position : cursor; const count = Math.min(length, Math.max(0, bytes.length - start)); bytes.copy(target, offset, start, start + count); if (!Number.isInteger(position)) cursor += count; return { bytesRead: count }; },
      };
    } },
    account: async () => ({ uid: 998, gid: 998, groups: ['portfolio-qa'] }), execFile: async () => ({ stdout: Buffer.from('locked tree') }),
  };
}

describe('native protected context', () => {
  it('produces a stable digest bound to exact request, policy, runtime, cache, and fixed argv', () => {
    const digest = buildNativePlanDigest({ request, policy, runtime, cacheProvenance });
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(buildNativePlanDigest({ request: { ...request }, policy, runtime, cacheProvenance })).toBe(digest);
    expect(buildNativePlanDigest({ request, policy, runtime: { ...runtime, node: { ...runtime.node, sha256: '5'.repeat(64) } }, cacheProvenance })).not.toBe(digest);
    expect(() => buildNativePlanDigest({ request: { ...request, path: '/tmp/evil' }, policy, runtime, cacheProvenance })).toThrow();
  });

  it('returns a branded but blocked context when fixed admin evidence is absent', async () => {
    const context = await loadNativeContext({ runId: request.runId }, {
      platform: 'linux', uid: 0, now: () => new Date('2026-10-18T10:00:00.000Z'),
      readProtectedJson: async file => file.endsWith(`/${request.runId}.json`) ? request : Promise.reject(Object.assign(new Error('missing'), { code: 'ENOENT' })),
    });
    expect(context.blockers).toContain('NATIVE_ADMIN_INPUT_MISSING');
    expect(context.request).toEqual(request);
  });

  it('rejects a caller-supplied run identity that is not a UUID before reading files', async () => {
    let reads = 0;
    await expect(loadNativeContext({ runId: '../bad' }, { readProtectedJson: async () => { reads++; } })).rejects.toThrow(/runId/i);
    expect(reads).toBe(0);
  });

  it('uses the protected reader itself and rejects unsafe metadata and changing files before parsing', async () => {
    const valid = await loadNativeContext({ runId: request.runId }, readerDependencies());
    expect(valid.request).toEqual(request);
    for (const [variant, blocker] of [['symlink', 'NATIVE_PATH_INVALID'], ['hardlink', 'NATIVE_FILE_INVALID'], ['wrong-owner', 'NATIVE_PATH_INVALID'], ['oversize', 'NATIVE_FILE_INVALID'], ['race', 'NATIVE_FILE_CHANGED']]) {
      const context = await loadNativeContext({ runId: request.runId }, readerDependencies({ variant }));
      expect(context.request, variant).toBeNull();
      expect(context.blockers, variant).toContain(blocker);
    }
  });

  it('does not launch any native command from a blocked context and rejects forged contexts', async () => {
    const context = await loadNativeContext({ runId: request.runId }, {
      platform: 'linux', uid: 0, now: () => new Date('2026-10-18T10:00:00.000Z'),
      readProtectedJson: async file => file.endsWith(`/${request.runId}.json`) ? request : Promise.reject(new Error('missing')),
    });
    let launches = 0;
    const adapter = createNativeAdapter(context, { execFile: async () => { launches++; } });
    expect(await adapter.preflight()).toMatchObject({ ready: false });
    await expect(adapter.execute({ phase: 'prepare', request, root: `/srv/portfolio-qa/workspaces/${request.runId}`, requestPath: `/var/lib/portfolio-qa/control/${request.runId}/request.json`, onIdentity() {} })).rejects.toThrow(/NATIVE_/);
    expect(launches).toBe(0);
    expect(() => createNativeAdapter({ ...context })).toThrow(/untrusted/i);
  });
});
