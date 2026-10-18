import { expect, test } from 'vitest';
import { chmod, lstat, mkdtemp, mkdir, readFile, readdir, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildChildEnvironment, inspectSnapshot, pilotSpawn, preparePilot, probeIsolation, runPilot, writePrivateCliDiagnostic } from './runner.js';
import { childEnvironment } from '../../../scripts/qa/pipeline/process.js';

const runId = '00000000-0000-4000-8000-000000000001';
const sha = 'a'.repeat(40);
const safeIsolation = {
  uid: 1000,
  paths: { '/home': false, '/root': false, '/srv/claude': false, '/data': false, '/run/docker.sock': false },
  metadataVisible: { '/home': false, '/root': false, '/srv/claude': false, '/data': false, '/run/docker.sock': false },
  method: 'lstat metadata + access(R_OK|X_OK)',
};

async function fixture() {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa05-pilot-')));
  const input = path.join(root, 'input');
  const state = path.join(root, 'state');
  await mkdir(path.join(input, 'scripts/qa/pipeline'), { recursive: true });
  await mkdir(path.join(input, 'config/qa'), { recursive: true });
  await writeFile(path.join(input, 'wrangler.example.json'), JSON.stringify({ name: 'portfolio', r2_buckets: [{ bucket_name: 'real-bucket', binding: 'ALBUMS' }] }));
  await writeFile(path.join(input, 'package-lock.json'), '{}');
  await writeFile(path.join(input, 'package.json'), JSON.stringify({ name: 'fixture', version: '1.0.0' }));
  await writeFile(path.join(input, 'config/qa/approved-skips.json'), JSON.stringify({ skips: [] }));
  async function seal(directory) {
    for (const name of await readdir(directory)) {
      const item = path.join(directory, name);
      if ((await lstat(item)).isDirectory()) { await seal(item); await chmod(item, 0o555); }
      else await chmod(item, 0o444);
    }
  }
  await seal(input);
  await chmod(input, 0o555);
  await mkdir(state, { mode: 0o700 });
  async function makeWritable(directory) {
    const info = await lstat(directory);
    if (info.isSymbolicLink()) return;
    if (info.isDirectory()) {
      await chmod(directory, 0o700);
      for (const name of await readdir(directory)) await makeWritable(path.join(directory, name));
    } else await chmod(directory, 0o600);
  }
  return { root, input, state, cleanup: async () => { await makeWritable(root); await rm(root, { recursive: true, force: true }); } };
}

async function preparedState(f) {
  await mkdir(path.join(f.state, 'snapshot/config/qa'), { recursive: true });
  await mkdir(path.join(f.state, 'snapshot/node_modules/vitest'), { recursive: true });
  await mkdir(path.join(f.state, 'snapshot/node_modules/wrangler'), { recursive: true });
  await writeFile(path.join(f.state, 'snapshot/config/qa/approved-skips.json'), JSON.stringify({ skips: [] }));
  await writeFile(path.join(f.state, 'snapshot/package.json'), '{}');
  await writeFile(path.join(f.state, 'snapshot/node_modules/vitest/package.json'), JSON.stringify({ version: '4.1.10' }));
  await writeFile(path.join(f.state, 'snapshot/node_modules/wrangler/package.json'), JSON.stringify({ version: '4.149.0' }));
  await writeFile(path.join(f.state, 'pilot-prepare.json'), JSON.stringify({ runId, sha, status: 'PASS' }));
}

const passingUnitReport = {
  success: true, numTotalTestSuites: 1, numPassedTestSuites: 1, numFailedTestSuites: 0,
  numTotalTests: 1, numPassedTests: 1, numFailedTests: 0, numPendingTests: 0,
  testResults: [{ name: 'a.test.js', status: 'passed', assertionResults: [{ fullName: 'works', status: 'passed' }] }],
};

test('child environment has only fixed non-secret values and state-local paths', () => {
  const env = buildChildEnvironment('/state');
  expect(env).toEqual({
    PATH: '/runtime/bin:/usr/bin:/bin', HOME: '/state/home', TMPDIR: '/state/tmp',
    PUBLIC_SITE_ORIGIN: 'https://qa.invalid', ALLOW_PLACEHOLDER_CSP: '1', CI: '1',
  });
});

test('spawn wrapper adds only fixed QA values after the QA01 environment allowlist', () => {
  let captured;
  const filtered = childEnvironment({
    PATH: '/runtime/bin:/usr/bin:/bin', HOME: '/state/home', TMPDIR: '/state/tmp', CI: '1',
    PUBLIC_SITE_ORIGIN: 'https://real.example', ALLOW_PLACEHOLDER_CSP: '0', CLOUDFLARE_API_TOKEN: 'synthetic-secret',
  });
  pilotSpawn('/runtime/bin/node', ['script.js'], { env: filtered }, (_command, _args, options) => { captured = options.env; return { pid: 0 }; });
  expect(captured).toEqual({
    PATH: '/runtime/bin:/usr/bin:/bin', HOME: '/state/home', TMPDIR: '/state/tmp', CI: '1',
    PUBLIC_SITE_ORIGIN: 'https://qa.invalid', ALLOW_PLACEHOLDER_CSP: '1',
  });
});

test('CLI diagnostics stay in canonical state, are private, and cannot overwrite', async () => {
  const f = await fixture();
  try {
    const file = await writePrivateCliDiagnostic(runId, 'run', new Error('private failure details'), { stateRoot: f.state });
    expect(file).toBe('pilot-cli-run-error.log');
    const target = path.join(f.state, file);
    expect(await readFile(target, 'utf8')).toContain('private failure details');
    expect((await stat(target)).mode & 0o777).toBe(0o600);
    expect(await writePrivateCliDiagnostic(runId, 'run', new Error('replace attempt'), { stateRoot: f.state })).toBeNull();
    expect(await readFile(target, 'utf8')).toContain('private failure details');
    expect(await writePrivateCliDiagnostic('../escape', 'run', new Error('unsafe'), { stateRoot: f.state })).toBeNull();
    expect(await readdir(f.state)).toEqual(['pilot-cli-run-error.log']);
  } finally { await f.cleanup(); }
});

test('snapshot inspection rejects secrets, dependencies, repository metadata and links', async () => {
  const f = await fixture();
  try {
    await expect(inspectSnapshot(f.input)).resolves.toBe(true);
    await chmod(f.input, 0o700);
    await writeFile(path.join(f.input, '.env'), 'synthetic=1');
    await chmod(path.join(f.input, '.env'), 0o444);
    await chmod(f.input, 0o555);
    await expect(inspectSnapshot(f.input)).rejects.toThrow(/\.env/i);
    await chmod(f.input, 0o700);
    await rm(path.join(f.input, '.env'));
    await symlink(path.join(f.input, 'package.json'), path.join(f.input, 'linked'));
    await chmod(f.input, 0o555);
    await expect(inspectSnapshot(f.input)).rejects.toThrow(/symlink/i);
  } finally { await f.cleanup(); }
});

test('prepare copies to a new snapshot and writes synthetic Wrangler configuration without touching input', async () => {
  const f = await fixture();
  try {
    const calls = [];
    const prepared = await preparePilot({ runId, sha, inputRoot: f.input, stateRoot: f.state,
      runChildImpl: async options => { calls.push(options); return { exitCode: 0, timedOut: false, stdout: 'npm output', stderr: 'npm diagnostics' }; } });
    expect(prepared.status).toBe('PASS');
    expect(calls).toHaveLength(1);
    expect(calls[0].argv.slice(2, 5)).toEqual(['ci', '--ignore-scripts', '--no-audit']);
    expect(calls[0].argv).toContain('--no-fund');
    expect(new Set(calls[0].argv.filter(value => value.startsWith('--userconfig=') || value.startsWith('--globalconfig='))).size).toBe(2);
    expect(calls[0].cwd).toBe(path.join(f.state, 'snapshot'));
    const config = JSON.parse(await readFile(path.join(f.state, 'snapshot/wrangler.json'), 'utf8'));
    expect(config.r2_buckets[0].bucket_name).toMatch(/^qa-placeholder-/);
    expect(JSON.parse(await readFile(path.join(f.input, 'wrangler.example.json'), 'utf8')).r2_buckets[0].bucket_name).toBe('real-bucket');
    const prepareLog = path.join(f.state, 'pilot-prepare.log');
    expect(await readFile(prepareLog, 'utf8')).toContain('npm diagnostics');
    expect((await stat(prepareLog)).mode & 0o777).toBe(0o600);
    expect(await realpath(path.join(f.state, 'snapshot'))).toBe(path.join(f.state, 'snapshot'));
    await expect(preparePilot({ runId, sha, inputRoot: f.input, stateRoot: f.state,
      runChildImpl: async () => { throw new Error('must not reinstall'); } })).rejects.toThrow(/exist/i);
  } finally { await f.cleanup(); }
});

test('prepare refuses a pre-existing log before spawning and preserves it', async () => {
  const f = await fixture();
  const previous = 'keep previous diagnostic';
  try {
    await writeFile(path.join(f.state, 'pilot-prepare.log'), previous, { mode: 0o600 });
    let spawned = false;
    await expect(preparePilot({ runId, sha, inputRoot: f.input, stateRoot: f.state,
      runChildImpl: async () => { spawned = true; return { exitCode: 0, timedOut: false, stdout: '', stderr: '' }; } })).rejects.toThrow(/overwrite/i);
    expect(spawned).toBe(false);
    expect(await readFile(path.join(f.state, 'pilot-prepare.log'), 'utf8')).toBe(previous);
    await expect(readFile(path.join(f.state, 'snapshot/package.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await f.cleanup(); }
});

test('prepare rejects malformed snapshot before any child is spawned', async () => {
  const f = await fixture();
  try {
    await chmod(f.input, 0o700);
    await mkdir(path.join(f.input, '.git'));
    await chmod(path.join(f.input, '.git'), 0o555);
    await chmod(f.input, 0o555);
    let called = false;
    await expect(preparePilot({ runId, sha, inputRoot: f.input, stateRoot: f.state,
      runChildImpl: async () => { called = true; return {}; } })).rejects.toThrow(/\.git/i);
    expect(called).toBe(false);
    await expect(readFile(path.join(f.state, 'snapshot/package.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await f.cleanup(); }
});

test('run records unit/build results and explicit browser BLOCKED statuses in the canonical report', async () => {
  const f = await fixture();
  try {
    await preparedState(f);
    const calls = [];
    const output = await runPilot({ runId, sha, inputRoot: f.input, stateRoot: f.state,
      uid: 1000, runChildImpl: async options => {
        calls.push(options);
        if (options.argv[1]?.includes('vitest.mjs')) {
          const reportPath = options.argv.find(arg => arg.startsWith('--outputFile='))?.slice('--outputFile='.length);
          await mkdir(path.dirname(reportPath), { recursive: true });
          await writeFile(reportPath, JSON.stringify(passingUnitReport));
        }
        return { exitCode: 0, timedOut: false, stdout: options.argv[1]?.includes('vitest.mjs') ? 'unit stdout' : 'build stdout', stderr: '' };
      },
      isolationProbe: async () => ({ ...safeIsolation, metadataVisible: { ...safeIsolation.metadataVisible, '/root': true } }),
    });
    expect(output.status).toBe('BLOCKED');
    expect(output.requiredSuites).toEqual(['unit', 'build', 'browser-chromium', 'browser-webkit', 'footer', 'readiness-contract']);
    expect(output.suites.map(item => [item.id, item.status])).toEqual([
      ['unit', 'PASS'], ['build', 'PASS'], ['browser-chromium', 'BLOCKED'], ['browser-webkit', 'BLOCKED'], ['footer', 'BLOCKED'], ['readiness-contract', 'BLOCKED'],
    ]);
    expect(calls).toHaveLength(2);
    const pilot = JSON.parse(await readFile(path.join(f.state, 'pilot-run.json'), 'utf8'));
    expect(pilot.optionalSuites).toEqual([{ id: 'visual', status: 'NOT_RUN' }, { id: 'worker', status: 'NOT_RUN' }]);
    expect(pilot.isolation.uid).toBe(1000);
    expect(pilot.isolation.paths['/root']).toBe(false);
    expect(pilot.isolation.metadataVisible['/root']).toBe(true);
    expect(pilot.isolation.method).toBe('lstat metadata + access(R_OK|X_OK)');
    expect(JSON.parse(await readFile(path.join(f.state, 'qa/manifest.json'), 'utf8')).status).toBe('BLOCKED');
    expect(await readFile(path.join(f.state, 'qa/logs/unit.log'), 'utf8')).toContain('unit stdout');
    expect(await readFile(path.join(f.state, 'qa/logs/build.log'), 'utf8')).toContain('build stdout');
    expect(await readFile(path.join(f.state, 'qa/logs/unit.log'), 'utf8')).toContain('closeObserved=false\nrawExitCode=null\nrawSignal=null');
    expect((await stat(path.join(f.state, 'qa/logs/unit.log'))).mode & 0o777).toBe(0o600);
    expect(output.suites.find(item => item.id === 'unit').artifacts).toContain('logs/unit.log');
    expect(output.suites.find(item => item.id === 'build').artifacts).toContain('logs/build.log');
  } finally { await f.cleanup(); }
});

test('run stores observed raw closes privately while missing browser suites keep the core BLOCKED', async () => {
  const f = await fixture();
  try {
    await preparedState(f);
    const output = await runPilot({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation,
      runChildImpl: async options => {
        const isUnit = options.argv[1]?.includes('vitest.mjs');
        const exitCode = 0;
        if (typeof options.onChildClose === 'function') options.onChildClose({ code: exitCode, signal: null });
        if (isUnit) {
          const reportPath = options.argv.find(arg => arg.startsWith('--outputFile='))?.slice('--outputFile='.length);
          await mkdir(path.dirname(reportPath), { recursive: true });
          await writeFile(reportPath, JSON.stringify(passingUnitReport));
        }
        return { exitCode, timedOut: false, stdout: '', stderr: '' };
      },
    });
    expect(output.status).toBe('BLOCKED');
    expect(output.suites.find(item => item.id === 'unit').status).toBe('PASS');
    const log = path.join(f.state, 'qa/logs/unit.log');
    expect(await readFile(log, 'utf8')).toContain('closeObserved=true\nrawExitCode=0\nrawSignal=null');
    expect((await stat(log)).mode & 0o777).toBe(0o600);
    expect(output.suites.find(item => item.id === 'unit').artifacts).toContain('logs/unit.log');
  } finally { await f.cleanup(); }
});

test.each([
  ['numeric exit', { code: 1, signal: null }],
  ['signal close', { code: null, signal: 'SIGTERM' }],
])('a passing unit JSON with normalized exit 1 remains FAIL for %s and preserves raw close', async (_label, rawClose) => {
  const f = await fixture();
  try {
    await preparedState(f);
    const output = await runPilot({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation,
      runChildImpl: async options => {
        const isUnit = options.argv[1]?.includes('vitest.mjs');
        const exitCode = isUnit ? 1 : 0;
        if (typeof options.onChildClose === 'function') options.onChildClose(isUnit ? rawClose : { code: 0, signal: null });
        if (isUnit) {
          const reportPath = options.argv.find(arg => arg.startsWith('--outputFile='))?.slice('--outputFile='.length);
          await mkdir(path.dirname(reportPath), { recursive: true });
          await writeFile(reportPath, JSON.stringify(passingUnitReport));
        }
        return { exitCode, timedOut: false, stdout: '', stderr: '' };
      },
    });
    expect(output.suites.find(item => item.id === 'unit').status).toBe('FAIL');
    expect(output.status).toBe('FAIL');
    expect(await readFile(path.join(f.state, 'qa/logs/unit.log'), 'utf8'))
      .toContain(`closeObserved=true\nrawExitCode=${rawClose.code}\nrawSignal=${rawClose.signal}`);
  } finally { await f.cleanup(); }
});

test('run rejects root and fails closed when a sensitive host path is visible', async () => {
  const f = await fixture();
  try {
    let calls = 0;
    await expect(runPilot({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 0,
      runChildImpl: async () => { calls += 1; } })).rejects.toThrow(/uid0/i);
    await mkdir(path.join(f.state, 'snapshot'));
    await writeFile(path.join(f.state, 'pilot-prepare.json'), JSON.stringify({ runId, sha, status: 'PASS' }));
    const blocked = await runPilot({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => ({ ...safeIsolation, paths: { ...safeIsolation.paths, '/home': true }, metadataVisible: { ...safeIsolation.metadataVisible, '/home': true } }),
      runChildImpl: async () => { calls += 1; } });
    expect(blocked.status).toBe('BLOCKED');
    expect(blocked.suites.every(item => item.status === 'BLOCKED')).toBe(true);
    expect(calls).toBe(0);
  } finally { await f.cleanup(); }
});

test('probe allows an existing protected directory when metadata is visible but R_OK and X_OK are denied', async () => {
  const target = '/root';
  const info = { isDirectory: () => true, isSymbolicLink: () => false };
  const observation = await probeIsolation(62815, [target], {
    lstatImpl: async () => info,
    accessImpl: async (_path, mode) => { throw Object.assign(new Error('denied'), { code: 'EACCES', mode }); },
  });
  expect(observation.paths).toEqual({ [target]: false });
  expect(observation.metadataVisible).toEqual({ [target]: true });
  expect(observation.method).toBe('lstat metadata + access(R_OK|X_OK)');
});

test.each([['readable', 4], ['executable', 1]])('probe marks a protected path accessible when %s', async (_name, allowedMode) => {
  const target = '/root';
  const info = { isDirectory: () => true, isSymbolicLink: () => false };
  const observation = await probeIsolation(62815, [target], {
    lstatImpl: async () => info,
    accessImpl: async (_path, mode) => { if (mode !== allowedMode) throw Object.assign(new Error('denied'), { code: 'EACCES' }); },
  });
  expect(observation.paths[target]).toBe(true);
});

test('probe fails closed on unexpected access errors and anomalous protected paths', async () => {
  await expect(probeIsolation(62815, ['/root'], {
    lstatImpl: async () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
    accessImpl: async () => { throw Object.assign(new Error('io'), { code: 'EIO' }); },
  })).rejects.toMatchObject({ code: 'EIO' });
  await expect(probeIsolation(62815, ['/root'], {
    lstatImpl: async () => { throw Object.assign(new Error('stat io'), { code: 'EIO' }); },
    accessImpl: async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); },
  })).rejects.toMatchObject({ code: 'EIO' });
  await expect(probeIsolation(62815, ['/root'], {
    lstatImpl: async () => ({ isDirectory: () => false, isSymbolicLink: () => false }),
    accessImpl: async () => {},
  })).rejects.toThrow(/anomalous/i);
});

test.each([
  ['unit report absent', { unitExit: 0 }, 'UNVERIFIED', 'BLOCKED'],
  ['unit report failure', { unitExit: 1, unitReport: { ...passingUnitReport, success: false, numFailedTestSuites: 1, numPassedTestSuites: 0, numFailedTests: 1, numPassedTests: 0, testResults: [{ name: 'a.test.js', status: 'failed', assertionResults: [{ fullName: 'fails', status: 'failed' }] }] } }, 'FAIL', 'FAIL'],
  ['unit timeout', { unitExit: null, unitTimedOut: true }, 'UNVERIFIED', 'BLOCKED'],
  ['build failure', { buildExit: 1, unitReport: passingUnitReport }, 'PASS', 'FAIL'],
])('preserves real outcome for %s', async (_name, scenario, unitStatus, overallStatus) => {
  const f = await fixture();
  try {
    await preparedState(f);
    const result = await runPilot({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation,
      runChildImpl: async ({ argv }) => {
        const isUnit = argv[1]?.includes('vitest.mjs');
        if (isUnit && scenario.unitReport) {
          const reportPath = argv.find(arg => arg.startsWith('--outputFile='))?.slice('--outputFile='.length);
          await mkdir(path.dirname(reportPath), { recursive: true });
          await writeFile(reportPath, JSON.stringify(scenario.unitReport));
        }
        return {
          exitCode: isUnit ? (Object.hasOwn(scenario, 'unitExit') ? scenario.unitExit : 0) : (scenario.buildExit ?? 0),
          timedOut: isUnit && Boolean(scenario.unitTimedOut), stdout: '', stderr: '',
        };
      },
    });
    expect(result.suites.find(item => item.id === 'unit').status).toBe(unitStatus);
    expect(result.status).toBe(overallStatus);
  } finally { await f.cleanup(); }
});
