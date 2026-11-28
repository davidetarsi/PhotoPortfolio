import { expect, test } from 'vitest';
import { spawn } from 'node:child_process';
import { access, mkdtemp, mkdir, realpath, rm, symlink } from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { normalizeVisualReport } from '../pipeline/adapters.js';
import { childEnvironment, runChild } from '../pipeline/process.js';
import { VISUAL_CASES } from './cases.js';
import {
  buildVisualEnvironmentId,
  expectedVisualBrowserVersions,
  runCli,
  runVisual,
  sanitizedEnvironment,
  summarizeCases,
} from './run.js';

const startedAt = '2026-10-12T00:00:00.000Z';
const expected = ['chromium', 'webkit'].flatMap(engine =>
  VISUAL_CASES.map(visualCase => ({
    engine,
    name: visualCase.name,
    status: 'PASS',
    reason: null,
  })),
);
const outcome = (report, exitCode = 0) =>
  normalizeVisualReport({
    id: 'visual',
    exitCode,
    startedAt,
    finishedAt: startedAt,
    artifacts: [],
    report,
  });
const comparePass = {
  schemaVersion: 1,
  mode: 'compare',
  result: 'PASS',
  environmentId: 'env-v1',
  expectedCases: expected.length,
  cases: expected,
  stats: { passed: expected.length, failed: 0, skipped: 0 },
  diffFailures: 0,
};

test('only complete comparison evidence with a zero exit can pass visual suite', () => {
  expect(outcome(comparePass).status).toBe('PASS');
  expect(
    outcome({ ...comparePass, cases: expected.slice(0, -1), expectedCases: expected.length - 1 }).status,
  ).toBe('UNVERIFIED');
  expect(outcome(comparePass, 1).status).toBe('UNVERIFIED');
});

test('candidate captures and unavailable engines remain unverified', () => {
  expect(outcome({ ...comparePass, mode: 'capture', result: 'CAPTURED' }).status).toBe('UNVERIFIED');
  const unavailable = expected.map((item, index) =>
    index < VISUAL_CASES.length
      ? { ...item, status: 'UNVERIFIED', reason: 'browser executable unavailable' }
      : item,
  );
  expect(
    outcome(
      {
        ...comparePass,
        result: 'UNVERIFIED',
        cases: unavailable,
        stats: { passed: VISUAL_CASES.length, failed: 0, skipped: VISUAL_CASES.length },
        missingEngines: ['chromium'],
      },
      3,
    ).status,
  ).toBe('UNVERIFIED');
});

test('a verified screenshot difference is a visual failure', () => {
  const cases = expected.map((item, index) =>
    index === 0 ? { ...item, status: 'FAIL', reason: 'screenshot diff' } : item,
  );
  expect(
    outcome(
      {
        ...comparePass,
        result: 'FAIL',
        cases,
        stats: { passed: expected.length - 1, failed: 1, skipped: 0 },
        diffFailures: 1,
      },
      1,
    ).status,
  ).toBe('FAIL');
});

test('missing or incoherent visual reports cannot pass', () => {
  expect(outcome(null).status).toBe('UNVERIFIED');
  expect(outcome({ ...comparePass, stats: { passed: expected.length, failed: 1, skipped: 0 } }).status).toBe(
    'UNVERIFIED',
  );
  expect(outcome({ ...comparePass, diffFailures: 1 }).status).toBe('UNVERIFIED');
  expect(outcome({ ...comparePass, schemaVersion: 2 }).status).toBe('UNVERIFIED');
});

test('capture and compare use one platform-aware engine fingerprint', async () => {
  const fontDigest = 'f'.repeat(64);
  const pinnedRuntimeVersions = expectedVisualBrowserVersions();
  const preflight = await buildVisualEnvironmentId({ fontDigest });
  const captured = await buildVisualEnvironmentId({ fontDigest, engineVersions: pinnedRuntimeVersions });
  const systemChrome = await buildVisualEnvironmentId({
    channel: 'chrome',
    fontDigest,
    engineVersions: { ...pinnedRuntimeVersions, chromium: '155.0.8059.39' },
  });
  expect(captured).toBe(preflight);
  expect(systemChrome).not.toBe(preflight);
  expect(pinnedRuntimeVersions.chromium).not.toContain('+r');
});

test('coordinator browser cache is preserved by the visual child environment', () => {
  const previous = process.env.PLAYWRIGHT_BROWSERS_PATH;
  process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/qa02/browsers';
  try {
    expect(
      sanitizedEnvironment({ mode: 'capture', outDir: '/tmp/visual-run', origin: 'http://127.0.0.1:4173' })
        .PLAYWRIGHT_BROWSERS_PATH,
    ).toBe('/opt/qa02/browsers');
  } finally {
    if (previous === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    else process.env.PLAYWRIGHT_BROWSERS_PATH = previous;
  }
});

test('duplicate engine/case entries cannot hide a screenshot failure', () => {
  const summary = summarizeCases([
    { engine: 'chromium', name: VISUAL_CASES[0].name, status: 'FAIL', reason: 'pixel diff', diff: true },
    { engine: 'chromium', name: VISUAL_CASES[0].name, status: 'PASS', reason: null, diff: false },
  ]);
  expect(summary.cases[0]).toMatchObject({ status: 'FAIL' });
  expect(summary.stats.failed).toBe(1);
  expect(summary.diffFailures).toBe(1);
});

test('missing owner approval is unverified before Playwright can start', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa02-run-'));
  const outDir = path.join(root, 'visual');
  await mkdir(outDir);
  const previousApproval = process.env.QA_VISUAL_APPROVAL_PATH;
  const previousBaseline = process.env.QA_VISUAL_BASELINE_ROOT;
  delete process.env.QA_VISUAL_APPROVAL_PATH;
  delete process.env.QA_VISUAL_BASELINE_ROOT;
  let spawned = false;
  try {
    const result = await runVisual({
      mode: 'compare',
      outDir,
      spawnImpl: async () => {
        spawned = true;
        return { exitCode: 0, timedOut: false, log: '' };
      },
    });
    expect(result.report.result).toBe('UNVERIFIED');
    expect(result.exitCode).toBe(3);
    expect(spawned).toBe(false);
  } finally {
    if (previousApproval === undefined) delete process.env.QA_VISUAL_APPROVAL_PATH;
    else process.env.QA_VISUAL_APPROVAL_PATH = previousApproval;
    if (previousBaseline === undefined) delete process.env.QA_VISUAL_BASELINE_ROOT;
    else process.env.QA_VISUAL_BASELINE_ROOT = previousBaseline;
    await rm(root, { recursive: true, force: true });
  }
});

test('symlinked output ancestors are rejected without creating the target leaf', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa02-output-')));
  const alias = path.join(root, 'alias');
  await symlink(root, alias);
  let spawned = false;
  try {
    const result = await runVisual({
      mode: 'capture',
      outDir: path.join(alias, 'visual'),
      spawnImpl: async () => {
        spawned = true;
        return { exitCode: 0, timedOut: false, log: '' };
      },
    });
    expect(result.report.result).toBe('UNVERIFIED');
    expect(result.exitCode).toBe(3);
    expect(spawned).toBe(false);
    await expect(access(path.join(root, 'visual'))).rejects.toThrow();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

function listeningServer() {
  const server = net.createServer();
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function canConnect(port) {
  return new Promise(resolve => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

function signalOwnedChild(child, signal) {
  try {
    if (child.pid && process.platform !== 'win32') process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}

async function stopOwnedChild(child, closePromise, closed) {
  if (closed()) return;
  const waitForClose = async durationMs => {
    let timer;
    const didClose = await Promise.race([
      closePromise.then(() => true),
      new Promise(resolve => {
        timer = setTimeout(() => resolve(false), durationMs);
      }),
    ]);
    clearTimeout(timer);
    return didClose;
  };
  signalOwnedChild(child, 'SIGTERM');
  if (await waitForClose(100)) return;
  signalOwnedChild(child, 'SIGKILL');
  if (!(await waitForClose(1000)))
    throw Object.assign(new Error('FIXTURE_CLEANUP_TIMEOUT'), { code: 'FIXTURE_CLEANUP_TIMEOUT' });
}

async function startOwnedListener({
  startupDelayMs = 0,
  startupTimeoutMs = 5000,
  signalReady = true,
  exitBeforeReady = false,
  env,
  onSpawn,
} = {}) {
  const startedAt = performance.now();
  const script = exitBeforeReady
    ? 'setImmediate(()=>process.exit(17));'
    : `const net=require('node:net');process.on('SIGTERM',()=>{});setTimeout(()=>{${signalReady ? "const s=net.createServer();s.listen(0,'127.0.0.1',()=>process.stdout.write('OWNED_PORT:'+s.address().port+'\\n'));" : 'setInterval(()=>{},1000);'}},${startupDelayMs});`;
  const child = spawn(process.execPath, ['-e', script], {
    cwd: process.cwd(),
    env: childEnvironment(
      env ??
        sanitizedEnvironment({
          mode: 'capture',
          outDir: path.join(os.tmpdir(), 'qa02-owned-fixture'),
          origin: 'http://127.0.0.1',
        }),
    ),
    shell: false,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let isClosed = false;
  let settled = false;
  let pending = '';
  let startupTimer;
  let resolveClosed;
  const closePromise = new Promise(resolve => {
    resolveClosed = resolve;
  });
  const closed = () => isClosed;
  child.once('close', () => {
    isClosed = true;
    resolveClosed();
  });
  try {
    onSpawn?.(child);
  } catch (error) {
    await stopOwnedChild(child, closePromise, closed);
    throw error;
  }

  const ready = new Promise((resolve, reject) => {
    const finish = (error, port) => {
      if (settled) return;
      settled = true;
      clearTimeout(startupTimer);
      child.stdout.off('data', onData);
      child.off('error', onError);
      child.off('exit', onExit);
      child.stdout.off('error', onError);
      if (error) reject(error);
      else resolve({ port, startupMs: performance.now() - startedAt });
    };
    const onData = chunk => {
      pending += chunk.toString();
      const match = pending.match(/OWNED_PORT:(\d+)/);
      if (match) finish(null, Number(match[1]));
      else if (pending.length > 128) pending = pending.slice(-128);
    };
    const onError = () =>
      finish(Object.assign(new Error('FIXTURE_SPAWN_ERROR'), { code: 'FIXTURE_SPAWN_ERROR' }));
    const onExit = () =>
      finish(Object.assign(new Error('FIXTURE_EXIT_BEFORE_READY'), { code: 'FIXTURE_EXIT_BEFORE_READY' }));
    child.stdout.on('data', onData);
    child.stdout.once('error', onError);
    child.once('error', onError);
    child.once('exit', onExit);
    startupTimer = setTimeout(
      () => finish(Object.assign(new Error('FIXTURE_STARTUP_TIMEOUT'), { code: 'FIXTURE_STARTUP_TIMEOUT' })),
      startupTimeoutMs,
    );
  });

  try {
    const { port, startupMs } = await ready;
    return { child, port, startupMs, cleanup: () => stopOwnedChild(child, closePromise, closed) };
  } catch (error) {
    await stopOwnedChild(child, closePromise, closed);
    throw error;
  }
}

async function runWithOwnedListener({ root, signal, timeoutMs, onReady, startupDelayMs = 0 }) {
  let fixture;
  try {
    const result = await runVisual({
      mode: 'capture',
      outDir: path.join(root, 'visual'),
      signal,
      playwrightTimeoutMs: timeoutMs,
      runChildImpl: async options => {
        fixture = await startOwnedListener({ startupDelayMs, env: options.env });
        return runChild({
          ...options,
          timeoutMs,
          killGraceMs: 100,
          spawnImpl: () => {
            onReady?.();
            return fixture.child;
          },
        });
      },
    });
    return { result, port: fixture.port, startupMs: fixture.startupMs };
  } finally {
    if (fixture) await fixture.cleanup();
  }
}

test('visual fixture rejects a child that exits before reporting its port', async () => {
  let child;
  let closed;
  const result = startOwnedListener({
    exitBeforeReady: true,
    onSpawn: processChild => {
      child = processChild;
      closed = new Promise(resolve => child.once('close', resolve));
    },
  });
  await expect(result).rejects.toMatchObject({ code: 'FIXTURE_EXIT_BEFORE_READY' });
  await closed;
  expect(child.exitCode).toBe(17);
}, 10_000);

test('visual fixture bounds and cleans up a child that never reports its port', async () => {
  let child;
  let closed;
  const result = startOwnedListener({
    signalReady: false,
    startupTimeoutMs: 100,
    onSpawn: processChild => {
      child = processChild;
      closed = new Promise(resolve => child.once('close', resolve));
    },
  });
  await expect(result).rejects.toMatchObject({ code: 'FIXTURE_STARTUP_TIMEOUT' });
  await closed;
  expect(['SIGTERM', 'SIGKILL']).toContain(child.signalCode);
}, 10_000);

test.each(['SIGINT', 'SIGTERM'])('CLI removes %s handler after completion', async signalName => {
  const source = new EventEmitter();
  const expectedCount = source.listenerCount(signalName);
  let passedSignal;
  const running = runCli(['--mode', 'capture', '--out', '/tmp/unused'], {
    signalSource: source,
    runImpl: async options => {
      passedSignal = options.signal;
      source.emit(signalName);
      return { exitCode: 3 };
    },
  });
  const code = await running;
  expect(code).toBe(3);
  expect(passedSignal).toBeInstanceOf(AbortSignal);
  expect(passedSignal.aborted).toBe(true);
  expect(source.listenerCount(signalName)).toBe(expectedCount);
});

test('cancelling the visual subprocess kills only its process group and reports UNVERIFIED', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa02-cancel-')));
  const unrelated = await listeningServer();
  const unrelatedPort = unrelated.address().port;
  const controller = new AbortController();
  try {
    const { result, port } = await runWithOwnedListener({
      root,
      signal: controller.signal,
      timeoutMs: 10_000,
      onReady: () => controller.abort(new Error('SIGTERM')),
    });
    expect(result.exitCode).toBe(3);
    expect(result.report.result).toBe('UNVERIFIED');
    expect(result.report.reason).toMatch(/cancel/i);
    expect(result.report.cases.every(item => item.status === 'UNVERIFIED')).toBe(true);
    expect(await canConnect(port)).toBe(false);
    expect(await canConnect(unrelatedPort)).toBe(true);
  } finally {
    unrelated.close();
    await rm(root, { recursive: true, force: true });
  }
}, 15_000);

test('visual subprocess timeout kills its process group and reports UNVERIFIED', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa02-timeout-')));
  const unrelated = await listeningServer();
  const unrelatedPort = unrelated.address().port;
  try {
    const { result, port, startupMs } = await runWithOwnedListener({
      root,
      timeoutMs: 100,
      startupDelayMs: 175,
    });
    expect(startupMs).toBeGreaterThanOrEqual(100);
    expect(result.exitCode).toBe(3);
    expect(result.report.result).toBe('UNVERIFIED');
    expect(result.report.reason).toMatch(/timed out/i);
    expect(result.report.cases.every(item => item.status === 'UNVERIFIED')).toBe(true);
    expect(await canConnect(port)).toBe(false);
    expect(await canConnect(unrelatedPort)).toBe(true);
  } finally {
    unrelated.close();
    await rm(root, { recursive: true, force: true });
  }
}, 15_000);
