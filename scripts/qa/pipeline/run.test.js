import { expect, test } from 'vitest';
import {
  assertOutputDirectory,
  collectSuiteArtifacts,
  parseCliArgs,
  runPipeline,
  suiteAdapter,
} from './run.js';
import { createManifest, recordSuite } from './manifest.js';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import os from 'node:os';
import path from 'node:path';
import { VISUAL_CASES } from '../visual/cases.js';

test('trusted request CLI accepts only the fixed request file without local flags', () => {
  expect(parseCliArgs(['--request', '/request.json'])).toEqual({
    mode: 'trusted',
    requestFile: '/request.json',
  });
  for (const args of [
    ['--request', '/tmp/request.json'],
    ['--request', '/request.json', '--out', '/tmp/out'],
    ['--request', '/request.json', '--profile', 'extended'],
    ['--request'],
  ])
    expect(() => parseCliArgs(args)).toThrow(/trusted request/i);
});

test('local CLI profile and output options remain unchanged', () => {
  expect(parseCliArgs(['--profile', 'extended', '--out', 'local-run'])).toEqual({
    mode: 'local',
    profile: 'extended',
    outDir: 'local-run',
  });
  expect(() => parseCliArgs(['--profile', 'arbitrary'])).toThrow(/profile/i);
});

test('rejects output outside the authorized root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'qa-out-'));
  try {
    await expect(assertOutputDirectory(root, outside)).rejects.toThrow(/outside|within/i);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('rejects symlink components in output path', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const target = await mkdtemp(path.join(os.tmpdir(), 'qa-target-'));
  try {
    const link = path.join(root, 'linked');
    await symlink(await realpath(target), link, 'dir');
    await expect(assertOutputDirectory(root, path.join(link, 'run'))).rejects.toThrow(/symlink/i);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(target, { recursive: true, force: true });
  }
});

test('runPipeline does not spawn or write anywhere when output escapes root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'qa-parent-'));
  const target = path.join(outside, 'must-not-exist');
  let spawned = false;
  try {
    const result = await runPipeline({
      request: {
        schemaVersion: 1,
        runId: '00000000-0000-4000-8000-000000000001',
        sha: 'a'.repeat(40),
        profile: 'core',
      },
      root,
      outDir: target,
      spawnImpl: () => {
        spawned = true;
        throw new Error('must not run');
      },
    });
    expect(result.status).toBe('UNVERIFIED');
    expect(spawned).toBe(false);
    await expect(readFile(path.join(target, 'manifest.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('runPipeline refuses an existing output containing stale PASS reports before spawn', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const outDir = path.join(root, 'old-run');
  await mkdir(outDir);
  const stale = path.join(outDir, 'manifest.json');
  await writeFile(stale, '{"status":"PASS"}');
  let spawned = false;
  try {
    const result = await runPipeline({
      request: {
        schemaVersion: 1,
        runId: '00000000-0000-4000-8000-000000000001',
        sha: 'a'.repeat(40),
        profile: 'core',
      },
      root,
      outDir,
      spawnImpl: () => {
        spawned = true;
        throw new Error('must not run');
      },
    });
    expect(result.status).toBe('UNVERIFIED');
    expect(spawned).toBe(false);
    expect(await readFile(stale, 'utf8')).toBe('{"status":"PASS"}');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('suite artifacts are actual relative paths inside the run directory', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const reportDir = path.join(root, 'browser-webkit');
  await mkdir(path.join(reportDir, 'screenshots'), { recursive: true });
  await writeFile(path.join(reportDir, 'report.json'), '{}');
  await writeFile(path.join(reportDir, 'screenshots', 'page.png'), 'png');
  try {
    expect(await collectSuiteArtifacts({ reportPath: path.join(reportDir, 'report.json') }, root)).toEqual([
      'browser-webkit/report.json',
      'browser-webkit/screenshots/page.png',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('suite artifact collection excludes Wrangler logs and TLS key material', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-sensitive-artifacts-'));
  const reportDir = path.join(root, 'worker');
  await mkdir(path.join(reportDir, '.wrangler', 'logs'), { recursive: true });
  await writeFile(path.join(reportDir, 'report.json'), '{}');
  await writeFile(path.join(reportDir, '.wrangler', 'logs', 'wrangler.log'), 'synthetic path');
  await writeFile(path.join(reportDir, 'certificate.pem'), 'synthetic certificate');
  await writeFile(path.join(reportDir, 'private.key'), 'synthetic key');
  try {
    expect(await collectSuiteArtifacts({ reportPath: path.join(reportDir, 'report.json') }, root)).toEqual([
      'worker/report.json',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('build suite adapter emits a strict SuiteOutcome accepted by the manifest', () => {
  const startedAt = '2026-10-11T00:00:00.000Z';
  const outcome = suiteAdapter(
    { id: 'build' },
    { exitCode: 0, timedOut: false, stderr: '' },
    { startedAt, finishedAt: startedAt },
    null,
  );
  const manifest = createManifest({
    request: {
      schemaVersion: 1,
      runId: '00000000-0000-4000-8000-000000000001',
      sha: 'a'.repeat(40),
      profile: 'core',
    },
    versions: {},
    startedAt,
  });
  expect(recordSuite(manifest, outcome).suites).toHaveLength(1);
});

test('two pipelines competing for one output path have a single exclusive owner', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-race-')));
  const outDir = path.join(root, 'nested', 'runs', 'shared');
  const sentinel = path.join(root, 'sentinel.txt');
  await writeFile(sentinel, 'keep');
  let spawnCalls = 0;
  const spawnImpl = () => {
    spawnCalls += 1;
    throw new Error('synthetic spawn failure');
  };
  const request = runId => ({ schemaVersion: 1, runId, sha: 'a'.repeat(40), profile: 'core' });
  try {
    const results = await Promise.all([
      runPipeline({ request: request('00000000-0000-4000-8000-000000000001'), root, outDir, spawnImpl }),
      runPipeline({ request: request('00000000-0000-4000-8000-000000000002'), root, outDir, spawnImpl }),
    ]);
    expect(spawnCalls).toBe(6);
    const manifest = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8'));
    expect(results.filter(result => result.runId === manifest.runId)).toHaveLength(1);
    expect(['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002']).toContain(
      manifest.runId,
    );
    expect(await readFile(sentinel, 'utf8')).toBe('keep');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('report publication failure cannot leave a final PASS manifest', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-report-fail-')));
  const outDir = path.join(root, 'run');
  let createdReportDirectory = false;
  const request = {
    schemaVersion: 1,
    runId: '00000000-0000-4000-8000-000000000003',
    sha: 'a'.repeat(40),
    profile: 'core',
  };
  try {
    const result = await runPipeline({
      request,
      root,
      outDir,
      spawnImpl: (...args) => {
        if (!createdReportDirectory) {
          createdReportDirectory = true;
          mkdirSync(path.join(outDir, 'report.md'));
        }
        throw new Error('synthetic child failure');
      },
    });
    expect(result.status).toBe('UNVERIFIED');
    await expect(readFile(path.join(outDir, 'manifest.json'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('runPipeline writes current-run quality supplement without starting another child', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-quality-')));
  const outDir = path.join(root, 'run');
  const request = {
    schemaVersion: 1,
    runId: '00000000-0000-4000-8000-000000000004',
    sha: 'a'.repeat(40),
    profile: 'core',
  };
  await mkdir(path.join(root, 'docs/qa'), { recursive: true });
  await writeFile(
    path.join(root, 'docs/qa/quality-catalog.json'),
    JSON.stringify({
      schemaVersion: 1,
      checks: [
        {
          id: 'home-390',
          area: 'functional',
          route: '/',
          flowId: 'home',
          state: 'normal',
          engines: ['chromium', 'webkit'],
          sourceSuite: 'browser-chromium/browser-webkit',
          sourceCase: 'baseline@390x844',
          required: true,
          manual: false,
        },
      ],
    }),
  );
  let spawnCalls = 0;
  const spawnImpl = (command, args) => {
    spawnCalls += 1;
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    (async () => {
      if (args[0] === 'scripts/qa/public-pages-browser.js') {
        const reportDir = args[args.indexOf('--out') + 1];
        const engine = args[args.indexOf('--engine') + 1];
        await mkdir(reportDir, { recursive: true });
        const screenshot = 'home-390x844.png';
        await writeFile(path.join(reportDir, screenshot), 'synthetic screenshot');
        await writeFile(
          path.join(reportDir, 'report.json'),
          JSON.stringify({
            result: 'PASS',
            engine,
            browser: engine,
            browserVersion: `test-${engine}`,
            errors: [],
            pages: [
              {
                route: '/',
                viewport: { width: 390, height: 844 },
                scenario: 'baseline',
                status: 200,
                heading: 'Home',
                smoke: true,
                axeViolations: [],
                keyboard: { operable: true, focusVisible: true, inViewport: true },
                performance: { layoutShiftScore: 0.1 },
                screenshot,
              },
            ],
          }),
        );
      }
      setImmediate(() => {
        child.stdout.end();
        child.stderr.end();
        child.emit('close', 0, null);
      });
    })();
    return child;
  };
  try {
    const result = await runPipeline({ request, root, outDir, spawnImpl });
    const core = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8'));
    const quality = JSON.parse(await readFile(path.join(outDir, 'quality.json'), 'utf8'));
    expect(spawnCalls).toBe(6);
    expect(core.status).toBe(result.status);
    expect(quality.coreStatus).toBe(core.status);
    expect(quality.cells.filter(cell => cell.checkId === 'home-390').map(cell => cell.status)).toEqual([
      'PASS',
      'PASS',
    ]);
    expect(quality.cells[0].evidencePaths).toEqual([
      'browser-chromium/report.json',
      'browser-chromium/home-390x844.png',
    ]);
    expect(await readFile(path.join(outDir, 'quality.md'), 'utf8')).toContain('Copertura qualità');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('malformed quality catalog does not stop required QA01 children or status recording', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-bad-catalog-')));
  const outDir = path.join(root, 'run');
  const request = {
    schemaVersion: 1,
    runId: '00000000-0000-4000-8000-000000000005',
    sha: 'a'.repeat(40),
    profile: 'core',
  };
  await mkdir(path.join(root, 'docs/qa'), { recursive: true });
  await writeFile(
    path.join(root, 'docs/qa/quality-catalog.json'),
    JSON.stringify({ schemaVersion: 1, checks: [null] }),
  );
  let spawnCalls = 0;
  const spawnImpl = () => {
    spawnCalls += 1;
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    setImmediate(() => {
      child.stdout.end();
      child.stderr.end();
      child.emit('close', 0, null);
    });
    return child;
  };
  try {
    const result = await runPipeline({ request, root, outDir, spawnImpl });
    const core = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8'));
    expect(spawnCalls).toBe(6);
    expect(core.suites).toHaveLength(6);
    expect(core.status).toBe(result.status);
    expect(await readFile(path.join(outDir, 'report.md'), 'utf8')).toContain(
      'Copertura supplementare: incompleta',
    );
    await expect(readFile(path.join(outDir, 'quality.json'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('raw browser PASS with nonzero child exit cannot create quality PASS cells', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-browser-exit-')));
  const outDir = path.join(root, 'run');
  const request = {
    schemaVersion: 1,
    runId: '00000000-0000-4000-8000-000000000006',
    sha: 'a'.repeat(40),
    profile: 'core',
  };
  await mkdir(path.join(root, 'docs/qa'), { recursive: true });
  await writeFile(
    path.join(root, 'docs/qa/quality-catalog.json'),
    JSON.stringify({
      schemaVersion: 1,
      checks: [
        {
          id: 'home-390',
          area: 'functional',
          route: '/',
          flowId: 'home',
          state: 'normal',
          engines: ['chromium'],
          sourceSuite: 'browser-chromium',
          sourceCase: 'baseline@390x844',
          required: true,
          manual: false,
        },
      ],
    }),
  );
  const spawnImpl = (command, args) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    (async () => {
      if (
        args[0] === 'scripts/qa/public-pages-browser.js' &&
        args[args.indexOf('--engine') + 1] === 'chromium'
      ) {
        const reportDir = args[args.indexOf('--out') + 1];
        await mkdir(reportDir, { recursive: true });
        const screenshot = 'home-390x844.png';
        await writeFile(path.join(reportDir, screenshot), 'synthetic');
        await writeFile(
          path.join(reportDir, 'report.json'),
          JSON.stringify({
            result: 'PASS',
            engine: 'chromium',
            browser: 'chromium',
            browserVersion: 'test-chromium',
            errors: [],
            pages: [
              {
                route: '/',
                viewport: { width: 390, height: 844 },
                scenario: 'baseline',
                status: 200,
                heading: 'Home',
                smoke: true,
                axeViolations: [],
                keyboard: { operable: true, focusVisible: true, inViewport: true },
                performance: { layoutShiftScore: 0.1 },
                screenshot,
              },
            ],
          }),
        );
      }
      setImmediate(() => {
        child.stdout.end();
        child.stderr.end();
        child.emit('close', args[0] === 'scripts/qa/public-pages-browser.js' ? 1 : 0, null);
      });
    })();
    return child;
  };
  try {
    await runPipeline({ request, root, outDir, spawnImpl });
    const quality = JSON.parse(await readFile(path.join(outDir, 'quality.json'), 'utf8'));
    expect(quality.cells.find(cell => cell.checkId === 'home-390').status).toBe('UNVERIFIED');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('timed-out browser child cannot create quality PASS cells from raw PASS report', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-browser-timeout-')));
  const outDir = path.join(root, 'run');
  const request = {
    schemaVersion: 1,
    runId: '00000000-0000-4000-8000-000000000007',
    sha: 'a'.repeat(40),
    profile: 'core',
  };
  await mkdir(path.join(root, 'docs/qa'), { recursive: true });
  await writeFile(
    path.join(root, 'docs/qa/quality-catalog.json'),
    JSON.stringify({
      schemaVersion: 1,
      checks: [
        {
          id: 'home-390',
          area: 'functional',
          route: '/',
          flowId: 'home',
          state: 'normal',
          engines: ['chromium'],
          sourceSuite: 'browser-chromium',
          sourceCase: 'baseline@390x844',
          required: true,
          manual: false,
        },
      ],
    }),
  );
  const spawnImpl = (command, args) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () =>
      setImmediate(() => {
        child.stdout.end();
        child.stderr.end();
        child.emit('close', null, 'SIGTERM');
      });
    (async () => {
      if (
        args[0] === 'scripts/qa/public-pages-browser.js' &&
        args[args.indexOf('--engine') + 1] === 'chromium'
      ) {
        const reportDir = args[args.indexOf('--out') + 1];
        await mkdir(reportDir, { recursive: true });
        const screenshot = 'home-390x844.png';
        await writeFile(path.join(reportDir, screenshot), 'synthetic');
        await writeFile(
          path.join(reportDir, 'report.json'),
          JSON.stringify({
            result: 'PASS',
            engine: 'chromium',
            browser: 'chromium',
            browserVersion: 'test-chromium',
            errors: [],
            pages: [
              {
                route: '/',
                viewport: { width: 390, height: 844 },
                scenario: 'baseline',
                status: 200,
                heading: 'Home',
                smoke: true,
                axeViolations: [],
                keyboard: { operable: true, focusVisible: true, inViewport: true },
                performance: { layoutShiftScore: 0.1 },
                screenshot,
              },
            ],
          }),
        );
        return;
      }
      setImmediate(() => {
        child.stdout.end();
        child.stderr.end();
        child.emit('close', 0, null);
      });
    })();
    return child;
  };
  try {
    await runPipeline({ request, root, outDir, timeoutMs: 250, spawnImpl });
    const core = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8'));
    const quality = JSON.parse(await readFile(path.join(outDir, 'quality.json'), 'utf8'));
    expect(core.suites.find(item => item.id === 'browser-chromium').status).toBe('UNVERIFIED');
    expect(quality.cells.find(cell => cell.checkId === 'home-390').status).toBe('UNVERIFIED');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('visual supplement binds raw report PASS to the visual child exit outcome', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-visual-exit-')));
  const outDir = path.join(root, 'run');
  const request = {
    schemaVersion: 1,
    runId: '00000000-0000-4000-8000-000000000008',
    sha: 'a'.repeat(40),
    profile: 'extended',
  };
  await mkdir(path.join(root, 'docs/qa'), { recursive: true });
  await writeFile(
    path.join(root, 'docs/qa/quality-catalog.json'),
    JSON.stringify({
      schemaVersion: 1,
      checks: [
        {
          id: 'visual-home-390',
          area: 'visual',
          route: '/',
          flowId: 'home',
          state: 'page',
          engines: ['chromium'],
          sourceSuite: 'visual',
          sourceCase: 'home-390x844',
          required: true,
          manual: false,
        },
      ],
    }),
  );
  try {
    const cases = ['chromium', 'webkit'].flatMap(engine =>
      VISUAL_CASES.map(item => ({ engine, name: item.name, status: 'PASS', reason: null })),
    );
    for (const [index, visualExit] of [0, 1].entries()) {
      const currentOutDir = path.join(root, `run-${index}`);
      const currentRequest = {
        ...request,
        runId: `00000000-0000-4000-8000-${String(index + 8).padStart(12, '0')}`,
      };
      const spawnImpl = (command, args) => {
        const child = new EventEmitter();
        child.stdout = new PassThrough();
        child.stderr = new PassThrough();
        (async () => {
          let exitCode = 0;
          if (args[0] === 'scripts/qa/visual/run.js') {
            const visualOut = args[args.indexOf('--out') + 1];
            await mkdir(visualOut, { recursive: true });
            await writeFile(
              path.join(visualOut, 'report.json'),
              JSON.stringify({
                schemaVersion: 1,
                mode: 'compare',
                result: 'PASS',
                environmentId: 'run-env',
                baselineApproved: true,
                baselineEnvironmentId: 'run-env',
                fonts: { digest: 'font-fingerprint' },
                browserBuilds: { chromium: '155', webkit: '26.6' },
                expectedCases: cases.length,
                cases,
                stats: { passed: cases.length, failed: 0, skipped: 0 },
                diffFailures: 0,
                geometry: [],
              }),
            );
            exitCode = visualExit;
          }
          setImmediate(() => {
            child.stdout.end();
            child.stderr.end();
            child.emit('close', exitCode, null);
          });
        })();
        return child;
      };
      await runPipeline({ request: currentRequest, root, outDir: currentOutDir, spawnImpl });
      const quality = JSON.parse(await readFile(path.join(currentOutDir, 'quality.json'), 'utf8'));
      expect(quality.cells.find(cell => cell.checkId === 'visual-home-390').status).toBe(
        visualExit === 0 ? 'PASS' : 'UNVERIFIED',
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
