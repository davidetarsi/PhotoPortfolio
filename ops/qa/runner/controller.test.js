import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, realpath, rm, writeFile, readFile, readdir, symlink, link, truncate, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CORE_SUITES, createManifest, recordSuite, finalizeManifest } from '../../../scripts/qa/pipeline/manifest.js';
import { writeReport } from '../../../scripts/qa/pipeline/report.js';
import { coordinateRun } from './controller.js';

const roots = [];
async function fixture() {
  const base = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-controller-')));
  roots.push(base);
  const sourceRoot = path.join(base, 'source');
  const workspaceRoot = path.join(base, 'workspace');
  const controlRoot = path.join(base, 'control');
  const runsRoot = path.join(base, 'runs');
  for (const dir of [sourceRoot, workspaceRoot, controlRoot, runsRoot]) await mkdir(dir, { mode: 0o700 });
  await writeFile(path.join(sourceRoot, 'README.md'), 'local fixture\n');
  const git = (...args) => execFileSync('/usr/bin/git', args, { cwd: sourceRoot, stdio: 'ignore' });
  git('init', '-q'); git('config', 'user.email', 'qa@example.invalid'); git('config', 'user.name', 'QA Fixture');
  git('add', 'README.md'); git('commit', '-qm', 'fixture');
  const sha = execFileSync('/usr/bin/git', ['rev-parse', 'HEAD'], { cwd: sourceRoot, encoding: 'utf8' }).trim();
  const paths = { sourceRoot, workspaceRoot, controlRoot, runsRoot };
  const policy = { sourceRoot, workspaceRoot, approvedShas: [sha], profiles: ['core'] };
  const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha, profile: 'core' };
  return { base, paths, policy, request };
}
const identity = (request, n) => ({ runId: request.runId, sha: request.sha, unit: `portfolio-qa-${n}.service`, cgroup: `/system.slice/portfolio-qa-${n}.service`, bootId: 'boot-fixture', pid: 100 + n, processStartTime: `${1000 + n}` });
function unitState(request, id, state = 'dead', now = '2026-10-18T10:01:00.000Z') {
  return { schemaVersion: 1, trust: 'controller', observedAt: now, state, expected: { ...id }, observed: { ...id } };
}
async function passingOutput(root, request) {
  const outDir = path.join(root, '.qa-results');
  await mkdir(outDir, { mode: 0o700 });
  const startedAt = '2026-10-18T10:00:00.000Z';
  let manifest = createManifest({ request, versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' }, startedAt });
  for (const id of CORE_SUITES) manifest = recordSuite(manifest, { id, status: 'PASS', exitCode: 0, startedAt, finishedAt: startedAt, durationMs: 1, artifacts: [], reason: null, stats: null });
  manifest = finalizeManifest(manifest, { finishedAt: '2026-10-18T10:01:00.000Z' });
  await writeReport({ manifest, outDir });
}
function adapterFor(request, { prepExit = 0, testExit = 0, throwPhase = null, preflight = { ready: true, reason: null }, mutateTest } = {}) {
  let activeIdentity;
  const adapter = {
    async preflight() { return preflight; },
    async execute({ phase, root, onIdentity }) {
      if (throwPhase === phase) throw new Error(`${phase} adapter crashed`);
      activeIdentity = identity(request, phase === 'prepare' ? 1 : 2);
      await onIdentity(activeIdentity);
      if (phase === 'prepare') return { exitCode: prepExit, timedOut: false, unitState: unitState(request, activeIdentity) };
      if (testExit === 0) await passingOutput(root, request);
      await mutateTest?.({ root, request });
      return { exitCode: testExit, timedOut: false, unitState: unitState(request, activeIdentity) };
    },
    async observe({ identity: expected }) { return unitState(request, expected); },
  };
  return adapter;
}
afterEach(async () => { await Promise.all(roots.splice(0).map(value => rm(value, { recursive: true, force: true }))); });

describe('coordinateRun', () => {
  it('preflights without creating a run or executing a phase', async () => {
    const ctx = await fixture(); let executions = 0;
    const result = await coordinateRun({ ...ctx, versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' }, adapter: { ...adapterFor(ctx.request, { preflight: { ready: false, reason: 'capacity' } }), async execute() { executions++; } }, now: () => new Date('2026-10-18T10:00:00.000Z') });
    expect(result).toMatchObject({ status: 'BLOCKED', manifest: null, reportPath: null, lockRetained: false });
    expect(executions).toBe(0);
    expect(await readdir(ctx.paths.controlRoot)).toEqual([]);
  });

  it('rejects inherited and array requests before allocation', async () => {
    const ctx = await fixture(); let preflights = 0;
    const adapter = { ...adapterFor(ctx.request), async preflight() { preflights++; return { ready: true, reason: null }; } };
    const inherited = Object.assign(Object.create({ schemaVersion: 1 }), { runId: ctx.request.runId, sha: ctx.request.sha, profile: 'core' });
    await expect(coordinateRun({ ...ctx, request: inherited, adapter })).rejects.toThrow(/request/i);
    await expect(coordinateRun({ ...ctx, request: [1], adapter })).rejects.toThrow(/request/i);
    expect(preflights).toBe(0);
    expect(await readdir(ctx.paths.controlRoot)).toEqual([]);
  });

  it('rejects arbitrary profiles in trusted policy before preflight or allocation', async () => {
    const ctx = await fixture(); let preflights = 0;
    const adapter = { ...adapterFor(ctx.request), async preflight() { preflights++; return { ready: true, reason: null }; } };
    await expect(coordinateRun({ ...ctx, policy: { ...ctx.policy, profiles: ['arbitrary'] }, adapter, versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } })).rejects.toThrow(/profile/i);
    expect(preflights).toBe(0);
    expect(await readdir(ctx.paths.controlRoot)).toEqual([]);
  });

  it('runs prepare then test and seals only the validated test report after observed death', async () => {
    const ctx = await fixture(); const order = [];
    const adapter = adapterFor(ctx.request);
    const execute = adapter.execute;
    adapter.execute = async args => { order.push(args.phase); return execute(args); };
    const result = await coordinateRun({ ...ctx, versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' }, adapter, now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(order).toEqual(['prepare', 'test']);
    expect(result).toMatchObject({ status: 'PASS', lockRetained: false });
    expect(await readFile(result.reportPath, 'utf8')).toContain('QA PASS');
    expect(JSON.parse(await readFile(result.manifestPath, 'utf8')).sha).toBe(ctx.request.sha);
    expect(result.manifest).toEqual(JSON.parse(await readFile(result.manifestPath, 'utf8')));
    const admittedRequest = path.join(ctx.paths.controlRoot, ctx.request.runId, 'request.json');
    expect((await stat(admittedRequest)).mode & 0o777).toBe(0o444);
    expect(JSON.parse(await readFile(admittedRequest, 'utf8'))).toEqual(ctx.request);
    expect(await readdir(ctx.paths.controlRoot)).not.toContain('runner.lock');
  });

  it('records a failed preparation as QA08 cancellation without inventing suite results', async () => {
    const ctx = await fixture(); let tests = 0;
    const adapter = adapterFor(ctx.request, { prepExit: 7 });
    const execute = adapter.execute;
    adapter.execute = async args => { if (args.phase === 'test') tests++; return execute(args); };
    const result = await coordinateRun({ ...ctx, versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' }, adapter, now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(result.status).toBe('CANCELLED');
    expect(tests).toBe(0);
    expect(result.manifest.suites).toEqual([]);
    expect(result.manifest.gates.join(' ')).toMatch(/preparation failed.*no test suites executed/i);
    const phase = JSON.parse(await readFile(path.join(ctx.paths.controlRoot, ctx.request.runId, 'phase-state.json'), 'utf8'));
    expect(phase).toMatchObject({ phase: 'prepare', state: 'FAILED', exitCode: 7 });
  });

  it('retains the lock and refuses PASS for ambiguous identity after a thrown phase', async () => {
    const ctx = await fixture();
    const result = await coordinateRun({ ...ctx, versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' }, adapter: adapterFor(ctx.request, { throwPhase: 'prepare' }), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(result.status).toBe('UNVERIFIED');
    expect(result.lockRetained).toBe(true);
    expect(result.manifest.status).toBe('UNVERIFIED');
    expect(await readdir(ctx.paths.controlRoot)).toContain('runner.lock');
  });

  it('allows only one different run ID to own the global lock', async () => {
    const ctx = await fixture();
    const request2 = { ...ctx.request, runId: '00000000-0000-4000-8000-000000000002' };
    let entered; const started = new Promise(resolve => { entered = resolve; });
    let continuePrepare; const hold = new Promise(resolve => { continuePrepare = resolve; });
    const adapter1 = adapterFor(ctx.request);
    const execute1 = adapter1.execute;
    adapter1.execute = async args => { if (args.phase === 'prepare') { entered(); await hold; } return execute1(args); };
    const first = coordinateRun({ ...ctx, adapter: adapter1, now: () => new Date('2026-10-18T10:01:00.000Z'), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } });
    await started;
    await expect(coordinateRun({ ...ctx, request: request2, adapter: adapterFor(request2), now: () => new Date('2026-10-18T10:01:00.000Z'), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } })).rejects.toMatchObject({ code: 'RUN_LOCK_BUSY' });
    continuePrepare();
    expect((await first).status).toBe('PASS');
  });

  it('does not advance after stale or reused unit identity evidence', async () => {
    const ctx = await fixture(); let testCalls = 0;
    const adapter = adapterFor(ctx.request);
    const observe = adapter.observe;
    adapter.observe = async args => {
      const state = await observe(args);
      state.observed.processStartTime = 'reused-process';
      return state;
    };
    const execute = adapter.execute;
    adapter.execute = async args => { if (args.phase === 'test') testCalls++; return execute(args); };
    const result = await coordinateRun({ ...ctx, adapter, now: () => new Date('2026-10-18T10:01:00.000Z'), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } });
    expect(result.status).toBe('UNVERIFIED');
    expect(result.lockRetained).toBe(true);
    expect(testCalls).toBe(0);
  });

  it('does not accept a coherent identity for a different unit or process', async () => {
    const ctx = await fixture(); let testCalls = 0;
    const adapter = adapterFor(ctx.request);
    adapter.observe = async ({ request }) => {
      const other = identity(request, 9);
      return unitState(request, other);
    };
    const execute = adapter.execute;
    adapter.execute = async args => { if (args.phase === 'test') testCalls++; return execute(args); };
    const result = await coordinateRun({ ...ctx, adapter, now: () => new Date('2026-10-18T10:01:00.000Z'), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } });
    expect(result.status).toBe('UNVERIFIED');
    expect(result.lockRetained).toBe(true);
    expect(testCalls).toBe(0);
  });

  it('passes the controller-protected request path to both phases', async () => {
    const ctx = await fixture(); const seen = [];
    const adapter = adapterFor(ctx.request); const execute = adapter.execute;
    adapter.execute = async args => { seen.push(args.requestPath); return execute(args); };
    await coordinateRun({ ...ctx, adapter, now: () => new Date('2026-10-18T10:01:00.000Z'), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } });
    expect(seen).toEqual([path.join(ctx.paths.controlRoot, ctx.request.runId, 'request.json'), path.join(ctx.paths.controlRoot, ctx.request.runId, 'request.json')]);
  });

  it.each(['symlink', 'hardlink', 'oversize', 'missing', 'malformed'])('rejects %s worker manifest without publishing its status', async kind => {
    const ctx = await fixture();
    const adapter = adapterFor(ctx.request, { mutateTest: async ({ root }) => {
      const manifestPath = path.join(root, '.qa-results', 'manifest.json');
      await rm(manifestPath);
      if (kind === 'symlink') await symlink(path.join(ctx.base, 'not-a-manifest'), manifestPath);
      else if (kind === 'hardlink') { const original = path.join(ctx.base, 'manifest-copy'); await writeFile(original, JSON.stringify({ status: 'PASS' })); await link(original, manifestPath); }
      else if (kind === 'oversize') { await writeFile(manifestPath, '{}'); await truncate(manifestPath, 1024 * 1024 + 1); }
      else if (kind === 'malformed') await writeFile(manifestPath, '{not-json');
    } });
    const result = await coordinateRun({ ...ctx, adapter, now: () => new Date('2026-10-18T10:01:00.000Z'), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } });
    if (['missing', 'malformed'].includes(kind)) {
      expect(result.status).toBe('CANCELLED');
      const phase = JSON.parse(await readFile(path.join(ctx.paths.controlRoot, ctx.request.runId, 'phase-state.json'), 'utf8'));
      expect(phase).toMatchObject({ phase: 'test', state: 'FAILED', timedOut: false });
    } else expect(result.status).not.toBe('PASS');
    expect(result.manifest.status).not.toBe('PASS');
  });

  it('does not restart after a timed-out prepare phase', async () => {
    const ctx = await fixture(); let calls = [];
    const adapter = adapterFor(ctx.request);
    adapter.execute = async ({ phase, onIdentity }) => {
      calls.push(phase);
      const currentIdentity = identity(ctx.request, 1);
      await onIdentity(currentIdentity);
      return { exitCode: null, timedOut: true, unitState: unitState(ctx.request, currentIdentity) };
    };
    const result = await coordinateRun({ ...ctx, adapter, now: () => new Date('2026-10-18T10:01:00.000Z'), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } });
    expect(calls).toEqual(['prepare']);
    expect(result.status).toBe('CANCELLED');
    expect(result.manifest.suites).toEqual([]);
    const phase = JSON.parse(await readFile(path.join(ctx.paths.controlRoot, ctx.request.runId, 'phase-state.json'), 'utf8'));
    expect(phase).toMatchObject({ phase: 'prepare', state: 'FAILED', timedOut: true });
  });

  it('retains the global lock when publication fails before quiet is proven', async () => {
    const ctx = await fixture();
    const adapter = adapterFor(ctx.request);
    adapter.observe = async ({ request, identity: expected }) => {
      await chmod(ctx.paths.runsRoot, 0o555);
      return unitState(request, expected, 'active');
    };
    await expect(coordinateRun({ ...ctx, adapter, now: () => new Date('2026-10-18T10:01:00.000Z'), versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' } })).rejects.toThrow();
    expect(await readdir(ctx.paths.controlRoot)).toContain('runner.lock');
  });

  it('leaves a pre-existing final report untouched', async () => {
    const ctx = await fixture();
    const final = path.join(ctx.paths.runsRoot, ctx.request.runId);
    await mkdir(final); await writeFile(path.join(final, 'report.md'), 'old');
    await expect(coordinateRun({ ...ctx, versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' }, adapter: adapterFor(ctx.request) })).rejects.toThrow(/already exists/i);
    expect(await readFile(path.join(final, 'report.md'), 'utf8')).toBe('old');
  });
});
