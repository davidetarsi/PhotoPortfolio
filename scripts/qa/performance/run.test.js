import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, stat, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runChild } from '../pipeline/process.js';
import { runPerformance } from './run.js';
import { buildQualityReport } from '../quality/model.js';
import { importQualityEnvelope } from '../quality/import-envelope.js';

const sha = 'a'.repeat(40);
let root;

afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true });
  root = null;
  vi.unstubAllEnvs();
});

async function createTempDir(prefix) {
  return mkdtemp(path.join(await realpath(os.tmpdir()), prefix));
}

async function fixture({
  observerSupported = false,
  failWait = false,
  failResource = false,
  hangGoto = false,
  nonLoopback = false,
  readinessFailure = false,
} = {}) {
  root = await createTempDir('qx4-run-');
  let closed = { server: false, browser: false, contextsCreated: 0, contextsClosed: 0 };
  let viewport = { width: 390, height: 844 };
  let listeners = {};
  const page = {
    on(name, listener) {
      (listeners[name] ??= []).push(listener);
    },
    async goto() {
      if (hangGoto) return new Promise(() => {});
      if (failResource)
        for (const listener of listeners.response ?? [])
          listener({
            status: () => 503,
            request: () => ({
              url: () => 'http://127.0.0.1:4173/__fixture-images/broken.webp',
              resourceType: () => 'image',
            }),
          });
      return { status: () => 200 };
    },
    async setViewportSize(value) {
      viewport = value;
    },
    viewportSize() {
      return viewport;
    },
    locator() {
      return { async waitFor() {} };
    },
    async evaluate() {
      if (failWait) throw new Error('measurement failed');
      return {
        clsSupported: observerSupported,
        lcpSupported: observerSupported,
        lcp: 1800,
        layoutShiftEntries: [{ startTime: 10, value: 0.2, hadRecentInput: false }],
        resources: [{ transferSize: 0, name: '/assets/app.js' }],
        attribution: [
          {
            id: 'software-home-title',
            dataAttributes: {
              'data-project-select': 'present',
              'data-token': 'abc123',
              'data-client-name': 'alice',
            },
            startTime: 12.5,
            value: 0.1,
            previousRect: { x: 0, y: 0, width: 390, height: 100 },
            currentRect: { x: 0, y: 24, width: 390, height: 100 },
            text: 'DOM text must not be retained',
          },
          {
            id: 'user-alice',
            dataAttributes: { 'data-project-select': 'present' },
            previousRect: { x: 0, y: 0, width: 1, height: 1 },
            currentRect: { x: 0, y: 0, width: 2, height: 2 },
          },
        ],
      };
    },
  };
  const browser = {
    version: () => '155.0.1',
    async newContext() {
      closed.contextsCreated += 1;
      return {
        async addInitScript() {},
        async newPage() {
          listeners = {};
          return page;
        },
        async close() {
          closed.contextsClosed += 1;
        },
      };
    },
    async close() {
      closed.browser = true;
    },
  };
  const deps = {
    async buildImpl(options) {
      await mkdir(options.build.outDir, { recursive: true });
      await import('node:fs/promises').then(fs =>
        fs.writeFile(path.join(options.build.outDir, 'index.html'), '<main/>'),
      );
    },
    async previewImpl(options) {
      expect(options.build.outDir).toContain(path.join(root, 'artifacts', 'run-'));
      return {
        origin: nonLoopback ? 'http://0.0.0.0:4173' : 'http://127.0.0.1:4173',
        async close() {
          closed.server = true;
        },
      };
    },
    browserType: {
      async launch() {
        return browser;
      },
    },
    async fixtureInstaller(_context, origin, blocked) {
      expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
      blocked.push('https://fonts.googleapis.com');
    },
    async waitImpl() {},
    async readinessImpl() {
      if (readinessFailure) throw new Error('readiness selector timed out');
    },
    async gitReader() {
      return { sha, dirty: [] };
    },
  };
  return { deps, closed };
}

describe('runPerformance', () => {
  it('records real sample distributions and keeps attribution to allowlisted identifiers and rectangles', async () => {
    const { deps, closed } = await fixture({ observerSupported: true });
    await mkdir(path.join(root, 'dist'), { recursive: true });
    await import('node:fs/promises').then(fs =>
      fs.writeFile(path.join(root, 'dist/index.html'), '<title>stale dist must not be served</title>'),
    );
    const outDir = path.join(root, 'artifacts', 'run-1');
    const report = await runPerformance({ root, outDir, sha, engine: 'chromium', ...deps });

    expect(report.observations).toHaveLength(10);
    expect(report.observations[0].status).toBe('UNVERIFIED');
    expect(report.observations[0].metrics.cls.median).toBe(0.2);
    expect(report.observations[0].metrics.inp).toBeNull();
    expect(report.observations[0].metrics.resourceTransferSubtotal.status).toBe('UNVERIFIED');
    expect(report.rawSamples).toHaveLength(30);
    expect(report.run.errors).toEqual([]);
    expect(report.rawSamples.every(sample => !sample.error && sample.resourceFailureCount === 0)).toBe(true);
    expect(
      report.observations.every(
        item => item.metrics.sampleCounts.attempted === 3 && item.metrics.sampleCounts.valid === 3,
      ),
    ).toBe(true);
    expect(
      report.observations.every(item => item.metrics.cls.count === 3 && item.metrics.lcp.count === 3),
    ).toBe(true);
    expect(JSON.stringify(report)).not.toMatch(
      /Contenuto sintetico|Titolo esteso|Nessun progetto|DOM text must not be retained|abc123|alice|user-alice/,
    );
    expect(report.rawSamples[0].attribution[0]).toMatchObject({
      id: 'software-home-title',
      dataAttributes: ['data-project-select'],
      startTime: 12.5,
      value: 0.1,
      previousRect: { x: 0, y: 0, width: 390, height: 100 },
    });
    expect(report.rawSamples[0].attribution[1].id).toBeNull();
    expect(await stat(outDir).then(item => item.mode & 0o777)).toBe(0o700);
    expect(await stat(path.join(outDir, 'envelope.json')).then(item => item.mode & 0o777)).toBe(0o600);
    expect(JSON.parse(await readFile(path.join(outDir, 'envelope.json'), 'utf8'))).toEqual(report);
    expect((await readdir(outDir)).sort()).toEqual(['envelope.json', 'production-dist', 'raw-samples.json']);
    expect(closed).toEqual({ server: true, browser: true, contextsCreated: 30, contextsClosed: 30 });
    const imported = importQualityEnvelope({
      envelope: report,
      expectedSha: sha,
      expectedEnvironment: report.environment,
    });
    const catalog = JSON.parse(
      await readFile(path.join(process.cwd(), 'docs/qa/quality-catalog.json'), 'utf8'),
    );
    const quality = buildQualityReport({
      manifest: { runId: 'test-run', sha, status: 'PASS' },
      catalog,
      observations: imported,
      environment: report.environment,
    });
    expect(quality.cells.filter(cell => cell.checkId.startsWith('performance-'))).toHaveLength(10);
  });

  it('represents unsupported observer APIs as null and closes browser and preview', async () => {
    const { deps, closed } = await fixture();
    const report = await runPerformance({
      root,
      outDir: path.join(root, 'artifacts', 'run-2'),
      sha,
      engine: 'chromium',
      ...deps,
    });
    expect(report.observations[0].status).toBe('UNVERIFIED');
    expect(report.observations[0].metrics.cls).toBeNull();
    expect(report.observations[0].metrics.lcp).toBeNull();
    expect(report.rawSamples).toHaveLength(30);
    expect(report.rawSamples.every(sample => !sample.error)).toBe(true);
    expect(report.observations.every(item => item.metrics.sampleCounts.valid === 3)).toBe(true);
    expect(closed.server).toBe(true);
    expect(closed.browser).toBe(true);
  });

  it('keeps readiness failures incomplete rather than counting them as valid metrics', async () => {
    const { deps, closed } = await fixture({ readinessFailure: true });
    const report = await runPerformance({
      root,
      outDir: path.join(root, 'artifacts', 'run-readiness'),
      sha,
      engine: 'chromium',
      ...deps,
    });
    const photo = report.observations.find(item => item.checkId === 'performance-fotografia-390x844');
    expect(photo.reason).toMatch(/incomplete/i);
    expect(photo.metrics.sampleCounts).toEqual({ attempted: 3, valid: 0 });
    expect(photo.metrics.cls).toBeNull();
    expect(closed.contextsCreated).toBe(30);
    expect(closed.contextsClosed).toBe(30);
  });

  it('persists an incomplete report when the fresh production build omitted index.html', async () => {
    const { deps, closed } = await fixture();
    deps.buildImpl = vi.fn();
    const report = await runPerformance({
      root,
      outDir: path.join(root, 'artifacts', 'run-3'),
      sha,
      engine: 'chromium',
      ...deps,
    });
    expect(report.run.errors.join(' ')).toMatch(/index\.html/i);
    expect(closed.browser).toBe(false);
  });

  it('runs the standard npm production build through the real filtered child runner', async () => {
    const { deps } = await fixture();
    deps.buildImpl = null;
    vi.stubEnv('PUBLIC_SITE_ORIGIN', 'https://portfolio.example');
    vi.stubEnv('ALLOW_PLACEHOLDER_CSP', '1');
    vi.stubEnv('OPENAI_API_KEY', 'must-not-be-forwarded');
    let childInvocation;
    let childArgv;
    const fakeSpawn = (file, args, options) => {
      childArgv = [file, ...args];
      childInvocation = options;
      const listeners = {};
      return {
        pid: 789,
        stdout: { on() {}, setEncoding() {} },
        stderr: { on() {}, setEncoding() {} },
        once(name, listener) {
          listeners[name] = listener;
          if (name === 'close') queueMicrotask(() => listener(0, null));
        },
        kill() {},
      };
    };
    const report = await runPerformance({
      root,
      outDir: path.join(root, 'artifacts', 'run-standard-build'),
      sha,
      engine: 'chromium',
      ...deps,
      runChildImpl: options => runChild({ ...options, spawnImpl: fakeSpawn }),
    });
    const packageJson = JSON.parse(await readFile(path.join(process.cwd(), 'package.json'), 'utf8'));
    expect(packageJson.scripts.prebuild).toContain('content:build');
    expect(packageJson.scripts.prebuild).toContain('islands:check');
    expect(childArgv.slice(0, 3)).toEqual(['npm', 'run', 'build']);
    expect(childArgv).toContain('--outDir');
    expect(childArgv).toContain(path.join(root, 'artifacts', 'run-standard-build', 'production-dist'));
    expect(childInvocation.env.PATH).toBe(process.env.PATH);
    expect(childInvocation.env.HOME).toBe(process.env.HOME);
    expect(childInvocation.env.TMPDIR).toBe(process.env.TMPDIR);
    expect(childInvocation.env.PUBLIC_SITE_ORIGIN).toBe('https://portfolio.example');
    expect(childInvocation.env.ALLOW_PLACEHOLDER_CSP).toBe('1');
    expect(childInvocation.env).not.toHaveProperty('OPENAI_API_KEY');
    expect(childInvocation.shell).toBe(false);
    expect(report.run.errors.join(' ')).toMatch(/index\.html/i);
  });

  it('times out a hung build, persists a partial envelope, and closes owned resources', async () => {
    const { deps, closed } = await fixture();
    deps.buildImpl = () => new Promise(() => {});
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setConfig({ testTimeout: 15000 });
      const outDir = path.join(root, 'artifacts', 'run-4');
      let signalBuildStarted;
      const buildStarted = new Promise(resolve => {
        signalBuildStarted = resolve;
      });
      deps.buildImpl = () => {
        signalBuildStarted();
        return new Promise(() => {});
      };
      const pending = runPerformance({ root, outDir, sha, engine: 'chromium', timeoutMs: 30, ...deps });
      await buildStarted;
      await vi.advanceTimersByTimeAsync(31);
      const report = await pending;
      expect(report.run.status).toBe('UNVERIFIED');
      expect(report.observations).toHaveLength(10);
      expect(report.observations.every(item => item.status === 'UNVERIFIED' && item.metrics === null)).toBe(
        true,
      );
      expect(report.run.errors.join(' ')).toMatch(/deadline/i);
      expect(JSON.parse(await readFile(path.join(outDir, 'envelope.json'), 'utf8'))).toEqual(report);
      expect(closed.contextsClosed).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  }, 15000);

  it('closes the active context when navigation hangs past the total deadline', async () => {
    const { deps, closed } = await fixture({ hangGoto: true });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setConfig({ testTimeout: 15000 });
      const pending = runPerformance({
        root,
        outDir: path.join(root, 'artifacts', 'run-5'),
        sha,
        engine: 'chromium',
        timeoutMs: 30,
        ...deps,
      });
      while (closed.contextsCreated < 1) await new Promise(resolve => setImmediate(resolve));
      await vi.advanceTimersByTimeAsync(31);
      const report = await pending;
      expect(report.run.status).toBe('UNVERIFIED');
      expect(closed.contextsCreated).toBe(1);
      expect(closed.contextsClosed).toBe(1);
      expect(closed.server).toBe(true);
      expect(closed.browser).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  }, 15000);

  it('closes a preview server that resolves after its deadline', async () => {
    const { deps, closed } = await fixture();
    let beginPreview;
    let resolvePreview;
    const previewStarted = new Promise(resolve => {
      beginPreview = resolve;
    });
    const lateServer = new Promise(resolve => {
      resolvePreview = resolve;
    });
    deps.previewImpl = () => {
      beginPreview();
      return lateServer;
    };
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const pending = runPerformance({
        root,
        outDir: path.join(root, 'artifacts', 'run-preview-late'),
        sha,
        engine: 'chromium',
        timeoutMs: 50,
        ...deps,
      });
      await previewStarted;
      await vi.advanceTimersByTimeAsync(51);
      const report = await pending;
      expect(report.run.status).toBe('UNVERIFIED');
      expect(closed.server).toBe(false);
      resolvePreview({
        origin: 'http://127.0.0.1:4173',
        async close() {
          closed.server = true;
        },
      });
      for (let index = 0; index < 10; index += 1) await Promise.resolve();
      expect(closed.server).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  }, 15000);

  it('marks failed local resources incomplete even when the document returns 200', async () => {
    const { deps } = await fixture({ failResource: true });
    const report = await runPerformance({
      root,
      outDir: path.join(root, 'artifacts', 'run-6'),
      sha,
      engine: 'chromium',
      ...deps,
    });
    expect(report.rawSamples[0].httpStatus).toBe(200);
    expect(report.rawSamples[0].resourceFailures).toHaveLength(1);
    expect(report.observations[0].reason).toMatch(/resource/i);
    expect(report.observations[0].metrics.sampleCounts).toEqual({ attempted: 3, valid: 0 });
    expect(report.observations[0].metrics.cls).toBeNull();
  });

  it('rejects stale SHA and dirty revisions before building while preserving a blocked report', async () => {
    const { deps, closed } = await fixture();
    deps.gitReader = async () => ({ sha: 'b'.repeat(40), dirty: ['source.js'] });
    const build = vi.fn(deps.buildImpl);
    deps.buildImpl = build;
    const report = await runPerformance({
      root,
      outDir: path.join(root, 'artifacts', 'run-7'),
      sha,
      engine: 'chromium',
      ...deps,
    });
    expect(build).not.toHaveBeenCalled();
    expect(report.run.status).toBe('UNVERIFIED');
    expect(report.observations.every(item => item.status === 'UNVERIFIED')).toBe(true);
    expect(report.run.errors.join(' ')).toMatch(/SHA|dirty/i);
    expect(closed.browser).toBe(false);
  });

  it('rejects a source SHA change found after the fresh build before starting preview', async () => {
    const { deps, closed } = await fixture();
    let readCount = 0;
    deps.gitReader = async () =>
      ++readCount === 1 ? { sha, dirty: [] } : { sha: 'b'.repeat(40), dirty: ['source.js'] };
    const report = await runPerformance({
      root,
      outDir: path.join(root, 'artifacts', 'run-9'),
      sha,
      engine: 'chromium',
      ...deps,
    });
    expect(readCount).toBe(2);
    expect(report.run.errors.join(' ')).toMatch(/changed|dirty|SHA/i);
    expect(closed.server).toBe(false);
    expect(closed.browser).toBe(false);
  });

  it('rejects a symlink output and refuses a non-loopback preview origin', async () => {
    const { deps, closed } = await fixture({ nonLoopback: true });
    const link = path.join(root, 'artifacts-link');
    await symlink(root, link);
    await expect(
      runPerformance({ root, outDir: path.join(link, 'run'), sha, engine: 'chromium', ...deps }),
    ).rejects.toThrow(/symlink/i);
    const report = await runPerformance({
      root,
      outDir: path.join(root, 'artifacts', 'run-8'),
      sha,
      engine: 'chromium',
      ...deps,
    });
    expect(report.run.status).toBe('UNVERIFIED');
    expect(report.run.errors.join(' ')).toMatch(/loopback/i);
    expect(closed.server).toBe(true);
    expect(closed.browser).toBe(false);
  });
});
