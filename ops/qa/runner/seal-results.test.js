import { mkdtemp, mkdir, realpath, rm, writeFile, readFile, chmod, link, symlink, stat, truncate, utimes, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CORE_SUITES } from '../../../scripts/qa/pipeline/manifest.js';
import { sealResults } from './seal-results.js';

const roots = [];
const runId = '00000000-0000-4000-8000-000000000001';
const sha = 'a'.repeat(40);
const stamp = '2026-10-18T10:00:00.000Z';
async function setup() {
  const base = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-seal-')));
  roots.push(base);
  const jobOutDir = path.join(base, 'job-out');
  const runsRoot = path.join(base, 'runs');
  await mkdir(jobOutDir, { mode: 0o700 });
  await mkdir(runsRoot, { mode: 0o700 });
  return { base, jobOutDir, runsRoot, request: { schemaVersion: 1, runId, sha, profile: 'core' } };
}
async function createInventoryFixture(directory, count) {
  for (let offset = 0; offset < count; offset += 32) {
    const end = Math.min(offset + 32, count);
    const results = await Promise.allSettled(Array.from({ length: end - offset }, (_, index) =>
      writeFile(path.join(directory, `d${offset + index}.log`), 'x')));
    const failures = results.filter(result => result.status === 'rejected');
    if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'Inventory fixture writes failed');
  }
}
function manifest(request, artifacts = []) {
  return {
    schemaVersion: 1, runId: request.runId, sha: request.sha, profile: request.profile,
    startedAt: stamp, finishedAt: '2026-10-18T10:01:00.000Z', status: 'PASS',
    requiredSuites: [...CORE_SUITES], suites: CORE_SUITES.map((id, i) => ({
      id, status: 'PASS', exitCode: 0, startedAt: stamp, finishedAt: '2026-10-18T10:01:00.000Z', durationMs: 1000,
      artifacts: i === 0 ? artifacts : [], reason: null, stats: null,
    })), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' }, gates: [], interrupted: false,
  };
}
afterEach(async () => { await Promise.all(roots.splice(0).map(value => rm(value, { recursive: true, force: true }))); });

describe('sealResults', () => {
  it('copies only referenced regular artifacts and publishes a rebased validated report', async () => {
    const ctx = await setup();
    await mkdir(path.join(ctx.jobOutDir, 'logs'));
    await writeFile(path.join(ctx.jobOutDir, 'logs', 'unit.json'), '{"ok":true}\n');
    const result = await sealResults({ ...ctx, manifest: manifest(ctx.request, ['logs/unit.json']) });
    const saved = JSON.parse(await readFile(result.manifestPath, 'utf8'));
    expect(saved.status).toBe('PASS');
    expect(saved.suites[0].artifacts).toEqual(['artifacts/logs/unit.json']);
    expect(await readFile(path.join(ctx.runsRoot, runId, 'artifacts/logs/unit.json'), 'utf8')).toContain('"ok"');
    expect(await readFile(result.reportPath, 'utf8')).toContain('QA PASS');
  });

  it('preserves bounded quality diagnostics in a protected index without following unreferenced links', async () => {
    const ctx = await setup();
    await writeFile(path.join(ctx.jobOutDir, 'quality.json'), '{"coverageStatus":"PASS"}\n');
    await writeFile(path.join(ctx.jobOutDir, 'quality.md'), '# Quality\n');
    await writeFile(path.join(ctx.jobOutDir, 'report.md'), '# Untrusted job report\n');
    await writeFile(path.join(ctx.base, 'outside.json'), '{"outside":true}');
    await symlink(path.join(ctx.base, 'outside.json'), path.join(ctx.jobOutDir, 'linked.json'));
    const result = await sealResults({ ...ctx, manifest: manifest(ctx.request) });
    const index = JSON.parse(await readFile(path.join(ctx.runsRoot, runId, 'sealed-artifacts.json'), 'utf8'));
    expect(index.artifacts.map(item => item.source)).toEqual(['quality.json', 'quality.md']);
    expect(await readFile(path.join(ctx.runsRoot, runId, 'artifacts/quality.json'), 'utf8')).toContain('coverageStatus');
    expect(await readFile(path.join(ctx.runsRoot, runId, 'report.md'), 'utf8')).toContain('QA PASS');
    expect(await readFile(result.reportPath, 'utf8')).not.toContain('Untrusted job report');
    expect(index.artifacts.some(item => item.source === 'linked.json')).toBe(false);
    expect((await stat(path.join(ctx.runsRoot, runId, 'sealed-artifacts.json'))).mode & 0o777).toBe(0o600);
  });

  it('allocates artifact read buffers in proportion to small file size', async () => {
    const ctx = await setup();
    for (let index = 0; index < 4; index++) await writeFile(path.join(ctx.jobOutDir, `diag-${index}.json`), `{"ok":${index}}\n`);
    const allocationSpy = vi.spyOn(Buffer, 'alloc');
    try {
      await sealResults({ ...ctx, manifest: manifest(ctx.request) });
      expect(allocationSpy).toHaveBeenCalled();
      expect(Math.max(...allocationSpy.mock.calls.map(([size]) => size))).toBeLessThan(64);
    } finally { allocationSpy.mockRestore(); }
  });

  it('rejects output inventories beyond the entry cap', async () => {
    const ctx = await setup();
    await createInventoryFixture(ctx.jobOutDir, 10_001);
    const entries = await readdir(ctx.jobOutDir, { withFileTypes: true });
    expect(entries).toHaveLength(10_001);
    expect(new Set(entries.map(entry => entry.name)).size).toBe(10_001);
    expect(entries.every(entry => entry.isFile())).toBe(true);
    await expect(sealResults({ ...ctx, manifest: manifest(ctx.request) })).rejects.toThrow(/file limit/i);
    expect(await stat(path.join(ctx.runsRoot, runId)).catch(() => null)).toBeNull();
  });

  it('rejects a rebased artifact path that exceeds the existing manifest limit before publishing', async () => {
    const ctx = await setup();
    const first = 'a'.repeat(244);
    const second = `${'b'.repeat(251)}.log`;
    const relative = `${first}/${second}`;
    expect(relative).toHaveLength(500);
    await mkdir(path.join(ctx.jobOutDir, first));
    await writeFile(path.join(ctx.jobOutDir, first, second), 'diagnostic');
    await expect(sealResults({ ...ctx, manifest: manifest(ctx.request, [relative]) })).rejects.toThrow(/manifest/i);
    expect(await stat(path.join(ctx.runsRoot, runId)).catch(() => null)).toBeNull();
  });

  it('rejects invalid aggregation and leaves a pre-existing final run untouched', async () => {
    const ctx = await setup();
    const target = path.join(ctx.runsRoot, runId);
    await mkdir(target);
    await writeFile(path.join(target, 'keep'), 'original');
    await expect(sealResults({ ...ctx, manifest: { ...manifest(ctx.request), status: 'FAIL' } })).rejects.toThrow(/manifest/i);
    expect(await readFile(path.join(target, 'keep'), 'utf8')).toBe('original');
  });

  it.each([
    ['traversal', '../outside.log'], ['backslash', 'logs\\outside.log'], ['absolute', path.join(os.tmpdir(), 'x')],
    ['sensitive directory', '.wrangler/state.json'], ['sensitive extension', 'logs/private.key'],
  ])('rejects %s artifact references before publishing', async (_name, artifact) => {
    const ctx = await setup();
    await expect(sealResults({ ...ctx, manifest: manifest(ctx.request, [artifact]) })).rejects.toThrow();
    expect(await stat(path.join(ctx.runsRoot, runId)).catch(() => null)).toBeNull();
  });

  it('rejects symlink and hardlink artifact files', async () => {
    const ctx = await setup();
    await writeFile(path.join(ctx.base, 'source'), 'contents');
    await symlink(path.join(ctx.base, 'source'), path.join(ctx.jobOutDir, 'link.log'));
    await expect(sealResults({ ...ctx, manifest: manifest(ctx.request, ['link.log']) })).rejects.toThrow();
    await rm(path.join(ctx.jobOutDir, 'link.log'));
    await link(path.join(ctx.base, 'source'), path.join(ctx.jobOutDir, 'hard.log'));
    await expect(sealResults({ ...ctx, manifest: manifest(ctx.request, ['hard.log']) })).rejects.toThrow();
    expect(await stat(path.join(ctx.runsRoot, runId)).catch(() => null)).toBeNull();
  });

  it('rejects a single artifact over the sealing byte budget', async () => {
    const ctx = await setup();
    const oversized = path.join(ctx.jobOutDir, 'large.log');
    await writeFile(oversized, 'x');
    await truncate(oversized, 100 * 1024 * 1024 + 1);
    await expect(sealResults({ ...ctx, manifest: manifest(ctx.request, ['large.log']) })).rejects.toThrow(/size limit/i);
    expect(await stat(path.join(ctx.runsRoot, runId)).catch(() => null)).toBeNull();
  });

  it('rejects an over-limit artifact reference list before opening artifact files', async () => {
    const ctx = await setup();
    const tooMany = manifest(ctx.request);
    tooMany.suites[0].artifacts = Array.from({ length: 10_001 }, (_, index) => `missing/${index}.log`);
    await expect(sealResults({ ...ctx, manifest: tooMany })).rejects.toThrow(/file limit/i);
    expect(await stat(path.join(ctx.runsRoot, runId)).catch(() => null)).toBeNull();
  });

  it('rejects an artifact whose metadata changes while it is being copied', async () => {
    const ctx = await setup();
    const artifact = path.join(ctx.jobOutDir, 'large.log');
    await writeFile(artifact, 'x');
    await truncate(artifact, 80 * 1024 * 1024);
    const timer = setInterval(() => {
      const stamp = new Date();
      void utimes(artifact, stamp, stamp);
    }, 1);
    try {
      await expect(sealResults({ ...ctx, manifest: manifest(ctx.request, ['large.log']) })).rejects.toThrow(/changed/i);
    } finally { clearInterval(timer); }
    expect(await stat(path.join(ctx.runsRoot, runId)).catch(() => null)).toBeNull();
  });
});
