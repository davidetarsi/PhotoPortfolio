import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { VISUAL_CASES } from '../../../scripts/qa/visual/cases.js';
import { validateRunManifest } from '../agent/manifest.js';
import { coordinateRun } from './controller.js';

const roots = [];
const versions = { node: 'fixture-node', playwright: 'fixture-playwright', wrangler: 'fixture-wrangler', os: 'fixture-os', arch: 'fixture-arch' };
const ids = {
  core: ['unit', 'build', 'browser-chromium', 'browser-webkit', 'footer', 'readiness-contract'],
  extended: ['unit', 'build', 'browser-chromium', 'browser-webkit', 'footer', 'readiness-contract', 'visual', 'worker'],
};
const shaPattern = /^[0-9a-f]{40}$/;

async function fixture(profile = 'core', beforeGit) {
  const base = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-p3-local-mock-')));
  roots.push(base);
  const sourceRoot = path.join(base, 'source');
  const workspaceRoot = path.join(base, 'workspace');
  const controlRoot = path.join(base, 'control');
  const runsRoot = path.join(base, 'runs');
  const hooks = path.join(base, 'empty-hooks');
  for (const dir of [sourceRoot, workspaceRoot, controlRoot, runsRoot, hooks]) await mkdir(dir, { mode: 0o700 });
  await writeFile(path.join(sourceRoot, 'README.md'), 'LOCAL_MOCK fixture; not a site result\n');
  await mkdir(path.join(sourceRoot, 'config', 'qa'), { recursive: true, mode: 0o700 });
  await writeFile(path.join(sourceRoot, 'config', 'qa', 'approved-skips.json'), JSON.stringify({ schemaVersion: 1, skips: [] }));
  await beforeGit?.(base);
  const env = {
    HOME: base,
    LANG: 'C',
    LC_ALL: 'C',
    PATH: '/usr/bin:/bin',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_COUNT: '0',
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_ATTR_NOSYSTEM: '1',
    GIT_NO_REPLACE_OBJECTS: '1',
    GIT_ALLOW_PROTOCOL: '',
  };
  const git = (...args) => execFileSync('/usr/bin/git', ['-c', `core.hooksPath=${hooks}`, '-c', 'core.fsmonitor=false', '-C', sourceRoot, ...args], { cwd: sourceRoot, env, stdio: 'ignore' });
  git('init', '-q');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'user.name', 'Local Mock Fixture');
  git('config', 'core.hooksPath', hooks);
  git('add', 'README.md', 'config/qa/approved-skips.json');
  git('commit', '-qm', 'synthetic fixture');
  const sha = execFileSync('/usr/bin/git', ['-c', `core.hooksPath=${hooks}`, '-c', 'core.fsmonitor=false', '-C', sourceRoot, 'rev-parse', 'HEAD'], { cwd: sourceRoot, env, encoding: 'utf8' }).trim();
  if (!shaPattern.test(sha)) throw new Error('Fixture did not produce a valid Git SHA');
  const paths = { sourceRoot, workspaceRoot, controlRoot, runsRoot };
  const request = { schemaVersion: 1, runId: `00000000-0000-4000-8000-${profile === 'core' ? '000000000001' : '000000000002'}`, sha, profile };
  const policy = { sourceRoot, workspaceRoot, approvedShas: [sha], profiles: ['core', 'extended'] };
  return { base, paths, request, policy };
}

function identity(request, suffix) {
  return { runId: request.runId, sha: request.sha, unit: `local-mock-${suffix}.service`, cgroup: `/local-mock/${suffix}`, bootId: 'local-mock-boot', pid: 9000 + suffix, processStartTime: `mock-${suffix}` };
}
function observed(id, state = 'dead') {
  return { schemaVersion: 1, trust: 'controller', observedAt: '2026-10-18T10:01:00.000Z', state, expected: { ...id }, observed: { ...id } };
}

function reportFor(id) {
  if (id === 'unit') return { success: true, numTotalTestSuites: 1, numPassedTestSuites: 1, numFailedTestSuites: 0, numPendingTestSuites: 0, numTotalTests: 1, numPassedTests: 1, numFailedTests: 0, numPendingTests: 0, testResults: [{ name: '/fixture.test.js', status: 'passed', assertionResults: [{ fullName: 'local mock assertion', status: 'passed' }] }] };
  if (id.startsWith('browser-')) return { result: 'PASS', browser: id.slice('browser-'.length), errors: [], pages: [{ route: '/', viewport: { width: 390, height: 844 }, status: 200, heading: 'Local mock', smoke: true }] };
  if (id === 'footer') return { result: 'PASS', browser: 'chromium', errors: [], viewports: [{ width: 390, height: 844 }, { width: 1280, height: 800 }], coldRuns: { '390x844': [{ httpStatus: 200 }, { httpStatus: 200 }, { httpStatus: 200 }], '1280x800': [{ httpStatus: 200 }, { httpStatus: 200 }, { httpStatus: 200 }] }, scenarios: { primary: { httpStatus: 200 } } };
  if (id === 'readiness-contract') return { result: 'PASS controlled failure contract', qaResult: 'FAIL', exitCode: 1, failures: [{ error: 'did not stabilize', screenshot: 'a.png' }, { error: 'readiness timed out', screenshot: 'b.png' }, { error: 'animation-frame sampling timed out', screenshot: 'c.png' }], previewServerClosed: true };
  if (id === 'visual') {
    const cases = ['chromium', 'webkit'].flatMap(engine => VISUAL_CASES.map(item => ({ engine, name: item.name, status: 'PASS', reason: null })));
    return { schemaVersion: 1, mode: 'compare', result: 'PASS', environmentId: 'local-mock', expectedCases: cases.length, cases, stats: { passed: cases.length, failed: 0, skipped: 0 }, diffFailures: 0 };
  }
  if (id === 'worker') {
    const evidence = { contactPost: true, contactPostHasQaToken: true, publicApi: true, siteverifyMockHits: 1, notificationMockHits: 1, privateMessageStored: true, publicBucketClean: true, harnessClosed: true, portClosed: true, nativeHttpsOrigin: true, browserWorkerRequestsHttps: true, browserWorkerOriginMatches: true, cspUpgradedWorkerRequests: [] };
    return { schemaVersion: 1, result: 'PASS', errors: [], engines: ['chromium', 'webkit'].map(engine => ({ engine, status: 'PASS', exitCode: 0, stats: { passed: 1, failed: 0, skipped: 0 }, evidence })) };
  }
  return null;
}

function mockSpawn({ omitUnitReport = false, nonzeroSuite = null, timeoutSuite = null, invocations = [] } = {}) {
  return (file, args, options) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    if (Object.hasOwn(child, 'pid')) throw new Error('LOCAL_MOCK children must not expose a host PID');
    const outIndex = args.indexOf('--out');
    const target = outIndex >= 0 ? args[outIndex + 1] : null;
    const output = args.find(value => value.startsWith('--outputFile='))?.slice('--outputFile='.length);
    const suite = output ? 'unit' : file === 'npm' ? 'build'
      : args.some(value => value.endsWith('public-pages-browser.js')) ? `browser-${args[args.indexOf('--engine') + 1]}`
        : args.some(value => value.endsWith('home-footer-smoke.js')) ? 'footer'
          : args.some(value => value.endsWith('page-readiness-smoke.js')) ? 'readiness-contract'
            : args.some(value => value.endsWith('visual/run.js')) ? 'visual' : args.some(value => value.endsWith('worker/run.js')) ? 'worker' : 'unknown';
    invocations.push(suite);
    if (suite === 'unknown') throw new Error(`Unexpected mock suite descriptor: ${file} ${args.join(' ')}`);
    const closeLocally = (code, signal = null) => setImmediate(() => child.emit('close', code, signal));
    child.kill = () => { closeLocally(1, 'SIGKILL'); return true; };
    if (suite === timeoutSuite) return child;
    setImmediate(async () => {
      try {
        if (!(omitUnitReport && suite === 'unit') && suite !== 'build' && suite !== 'unknown') {
          const report = reportFor(suite);
          const destination = suite === 'unit' ? output
            : suite === 'readiness-contract' ? path.join(target, 'contract.json') : path.join(target, 'report.json');
          await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
          await writeFile(destination, JSON.stringify(report));
        }
        closeLocally(suite === nonzeroSuite ? 1 : 0);
      } catch (error) {
        child.stderr.write(String(error));
        closeLocally(1);
      }
    });
    return child;
  };
}

function adapterFor(f, { spawnOptions, uncertainIdentity = false, holdPrepare, alterTerminal, onTerminalWritten } = {}) {
  return {
    async preflight() { return { ready: true, reason: null }; },
    async execute({ phase, request, root, onIdentity }) {
      const phaseIdentity = identity(request, phase === 'prepare' ? 1 : 2);
      await onIdentity(phaseIdentity);
      if (phase === 'prepare' && holdPrepare) await holdPrepare;
      if (phase === 'test') {
        const { runPipeline } = await import('../../../scripts/qa/pipeline/run.js');
        const manifest = await runPipeline({ request, root, outDir: path.join(root, '.qa-results'), spawnImpl: mockSpawn(spawnOptions), timeoutMs: spawnOptions?.timeoutMs ?? 60_000 });
        if (alterTerminal) {
          const terminalPath = path.join(root, '.qa-results', 'manifest.json');
          const terminal = JSON.parse(await readFile(terminalPath, 'utf8'));
          alterTerminal(terminal);
          validateRunManifest(terminal);
          await writeFile(terminalPath, `${JSON.stringify(terminal)}\n`);
          onTerminalWritten?.(structuredClone(terminal));
        }
        return { exitCode: ({ PASS: 0, FAIL: 1, BLOCKED: 2, UNVERIFIED: 3, CANCELLED: 4 })[manifest.status], timedOut: false };
      }
      return { exitCode: 0, timedOut: false };
    },
    async observe({ identity: expected }) { return observed(expected, uncertainIdentity ? 'active' : 'dead'); },
  };
}

afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

describe('P3 local controller-to-pipeline conformance (LOCAL_MOCK)', () => {
  it('runs the six core descriptors through prepare, pipeline, adapters and private sealing', async () => {
    const f = await fixture('core');
    const invocations = [];
    const result = await coordinateRun({ ...f, versions, adapter: adapterFor(f, { spawnOptions: { invocations } }), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(result.status, JSON.stringify({ status: result.manifest.status, gates: result.manifest.gates, suites: result.manifest.suites })).toBe('PASS');
    expect(invocations).toEqual(ids.core);
    expect(result.manifest).toMatchObject({ sha: f.request.sha, profile: 'core', requiredSuites: ids.core });
    expect(result.manifest.suites.map(suite => suite.id)).toEqual(ids.core);
    expect(result.reportPath).toContain(f.paths.runsRoot);
    expect((await stat(result.reportPath)).mode & 0o077).toBe(0);
    expect(JSON.parse(await readFile(result.manifestPath, 'utf8'))).toMatchObject({ sha: f.request.sha, profile: 'core', status: 'PASS' });
    expect(await readdir(f.paths.controlRoot)).not.toContain('runner.lock');
  });

  it('adds visual and worker to extended, without making performance or SEO required suites', async () => {
    const f = await fixture('extended');
    const invocations = [];
    const result = await coordinateRun({ ...f, versions, adapter: adapterFor(f, { spawnOptions: { invocations } }), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(invocations).toEqual(ids.extended);
    expect(result.manifest.requiredSuites).toEqual(ids.extended);
    expect(result.manifest.suites.map(suite => suite.id)).toEqual(ids.extended);
    expect(result.manifest.sha).toBe(f.request.sha);
    expect(result.manifest.profile).toBe('extended');
  });

  it('preserves a child nonzero as FAIL and does not seal PASS', async () => {
    const f = await fixture('core');
    const result = await coordinateRun({ ...f, versions, adapter: adapterFor(f, { spawnOptions: { nonzeroSuite: 'build' } }), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(result.status).toBe('FAIL');
    expect(result.manifest.suites.find(suite => suite.id === 'build').status).toBe('FAIL');
    expect(JSON.parse(await readFile(result.manifestPath, 'utf8')).status).toBe('FAIL');
  });

  it('does not pass when a required report is absent and releases after quiet is confirmed', async () => {
    const f = await fixture('core');
    const result = await coordinateRun({ ...f, versions, adapter: adapterFor(f, { spawnOptions: { omitUnitReport: true } }), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(result.status).toBe('UNVERIFIED');
    expect(result.manifest.status).toBe('UNVERIFIED');
    expect(result.manifest.suites.find(suite => suite.id === 'unit').status).toBe('UNVERIFIED');
    expect(result.lockRetained).toBe(false);
    expect(JSON.parse(await readFile(result.manifestPath, 'utf8')).status).toBe('UNVERIFIED');
  });

  it('times out the local mock child and releases only after observed quiet', async () => {
    const f = await fixture('core');
    const result = await coordinateRun({ ...f, versions, adapter: adapterFor(f, { spawnOptions: { timeoutSuite: 'unit', timeoutMs: 50 } }), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(result.status).toBe('UNVERIFIED');
    expect(result.manifest.suites.find(suite => suite.id === 'unit').status).toBe('UNVERIFIED');
    expect(result.lockRetained).toBe(false);
    expect(result.manifest.gates.join(' ')).toMatch(/total pipeline timeout/i);
  });

  it('retains the lock and refuses a final PASS when controller identity remains active', async () => {
    const f = await fixture('core');
    const result = await coordinateRun({ ...f, versions, adapter: adapterFor(f, { uncertainIdentity: true }), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(result.status).toBe('UNVERIFIED');
    expect(result.lockRetained).toBe(true);
    await expect(readFile(result.reportPath, 'utf8')).resolves.toContain('UNVERIFIED');
    expect(await readdir(f.paths.controlRoot)).toContain('runner.lock');
  });

  it('rejects a mismatched request SHA before running either phase', async () => {
    const f = await fixture('core');
    let launches = 0;
    const adapter = adapterFor(f);
    const execute = adapter.execute;
    adapter.execute = async args => { launches += 1; return execute(args); };
    await expect(coordinateRun({ ...f, request: { ...f.request, sha: 'f'.repeat(40) }, versions, adapter })).rejects.toThrow(/approved|SHA/i);
    expect(launches).toBe(0);
  });

  it('keeps the global lock for a second UUID busy and preserves already sealed evidence', async () => {
    const f = await fixture('core');
    let entered;
    const started = new Promise(resolve => { entered = resolve; });
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const firstAdapter = adapterFor(f, { holdPrepare: held });
    const first = coordinateRun({ ...f, versions, adapter: {
      ...firstAdapter,
      async execute(args) { if (args.phase === 'prepare') entered(); return firstAdapter.execute(args); },
    }, now: () => new Date('2026-10-18T10:01:00.000Z') });
    await started;
    const secondRequest = { ...f.request, runId: '00000000-0000-4000-8000-000000000009' };
    await expect(coordinateRun({ ...f, request: secondRequest, versions, adapter: adapterFor(f), now: () => new Date('2026-10-18T10:01:00.000Z') })).rejects.toMatchObject({ code: 'RUN_LOCK_BUSY' });
    release();
    const firstResult = await first;
    expect(firstResult.status).toBe('PASS');
    const original = await readFile(firstResult.manifestPath, 'utf8');
    const second = await coordinateRun({ ...f, request: secondRequest, versions, adapter: adapterFor(f), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(second.status).toBe('PASS');
    await expect(readFile(firstResult.manifestPath, 'utf8')).resolves.toBe(original);
  });

  it('isolates Git fixture creation from hostile inherited Git environment', async () => {
    const keys = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0', 'GIT_TRACE_SETUP'];
    const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
    let hostileDir;
    let base;
    try {
      const f = await fixture('core', async fixtureBase => {
        base = fixtureBase;
        hostileDir = path.join(fixtureBase, 'hostile-git-dir');
        process.env.GIT_DIR = hostileDir;
        process.env.GIT_WORK_TREE = fixtureBase;
        process.env.GIT_INDEX_FILE = path.join(fixtureBase, 'hostile-index');
        process.env.GIT_CONFIG_COUNT = '1';
        process.env.GIT_CONFIG_KEY_0 = 'core.hooksPath';
        process.env.GIT_CONFIG_VALUE_0 = path.join(fixtureBase, 'hostile-hooks');
        process.env.GIT_TRACE_SETUP = path.join(fixtureBase, 'hostile-trace');
      });
      expect(f.request.sha).toMatch(shaPattern);
      await expect(stat(path.join(f.paths.sourceRoot, '.git'))).resolves.toBeTruthy();
      await expect(stat(hostileDir)).rejects.toMatchObject({ code: 'ENOENT' });
      await expect(stat(path.join(base, 'hostile-trace'))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      for (const key of keys) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    }
  });

  it.each([
    ['SHA', 'core', terminal => { terminal.sha = 'f'.repeat(40); }, request => ({ sha: 'f'.repeat(40), profile: request.profile })],
    ['profile', 'extended', terminal => {
      terminal.profile = 'core';
      terminal.requiredSuites = ids.core;
      terminal.suites = terminal.suites.filter(suite => ids.core.includes(suite.id));
    }, request => ({ sha: request.sha, profile: 'core' })],
  ])('rejects terminal %s mismatch without promoting fixture PASS', async (_label, requestProfile, alterTerminal, expectedTerminal) => {
    const f = await fixture(requestProfile);
    const delivered = [];
    const result = await coordinateRun({ ...f, versions, adapter: adapterFor(f, { alterTerminal, onTerminalWritten: terminal => delivered.push(terminal) }), now: () => new Date('2026-10-18T10:01:00.000Z') });
    expect(delivered).toHaveLength(1);
    expect(delivered[0]).toMatchObject({ status: 'PASS', ...expectedTerminal(f.request) });
    expect(result.status).not.toBe('PASS');
    expect(result.manifest.status).not.toBe('PASS');
    expect(result.reportPath).toContain(f.paths.runsRoot);
  });
});
