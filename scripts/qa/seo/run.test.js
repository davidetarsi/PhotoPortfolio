import { afterEach, describe, expect, it, vi } from 'vitest';
import { lstat, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runSeo, runSeoCli } from './run.js';
import { childEnvironment } from '../pipeline/process.js';

const sha = 'a'.repeat(40);
const origin = 'https://portfolio.example';
let temp;
const catalog = {
  schemaVersion: 1,
  checks: [
    ...['home', 'software', 'about', 'fotografia'].flatMap((key, index) => {
      const route = ['/', '/software', '/about', '/fotografia'][index];
      return ['title', 'description', 'h1', 'canonical', 'robots', 'og-url', 'images', 'links']
        .map(name => ({
          id: `seo.${key}.${name}`,
          area: 'seo',
          route,
          flowId: 'technical-seo',
          state: 'normal',
          engines: ['node-vitest'],
          sourceSuite: 'qa:seo',
          sourceCase: `${key}.${name}`,
          required: true,
          manual: false,
        }))
        .concat([
          {
            id: `seo.jsonld.${key}`,
            area: 'seo',
            route,
            flowId: 'technical-seo',
            state: 'normal',
            engines: ['node-vitest'],
            sourceSuite: 'qa:seo',
            sourceCase: `${key}.jsonld`,
            required: true,
            manual: false,
            applicability: { notApplicableReasons: ['Structured data is optional for this route'] },
          },
        ]);
    }),
    {
      id: 'sitemap-public-routes',
      area: 'seo',
      route: '/sitemap.xml',
      flowId: 'technical-seo',
      state: 'normal',
      engines: ['node-vitest'],
      sourceSuite: 'qa:seo',
      sourceCase: 'sitemap-public-routes',
      required: true,
      manual: false,
    },
    {
      id: 'sitemap-origin-blocked',
      area: 'seo',
      route: '/sitemap.xml',
      flowId: 'technical-seo',
      state: 'error',
      engines: ['node-vitest'],
      sourceSuite: 'qa:seo',
      sourceCase: 'sitemap-origin-blocked',
      required: true,
      manual: false,
    },
    {
      id: 'sitemap-empty-index',
      area: 'seo',
      route: '/sitemap.xml',
      flowId: 'technical-seo',
      state: 'empty',
      engines: ['node-vitest'],
      sourceSuite: 'qa:seo',
      sourceCase: 'sitemap-empty-index',
      required: true,
      manual: false,
    },
    {
      id: 'seo.sitemap.runtime',
      area: 'seo',
      route: '/sitemap.xml',
      flowId: 'technical-seo',
      state: 'normal',
      engines: ['node-vitest'],
      sourceSuite: 'qa:seo',
      sourceCase: 'effective-origin-runtime-limitation',
      required: true,
      manual: false,
    },
    {
      id: 'seo.album-head.contract',
      area: 'seo',
      route: '/fixture-album',
      flowId: 'technical-seo',
      state: 'synthetic-contract',
      engines: ['node-vitest'],
      sourceSuite: 'qa:seo',
      sourceCase: 'album-head-contract',
      required: true,
      manual: false,
    },
  ],
};

async function setup(build = () => {}) {
  temp = await mkdtemp(path.join(os.tmpdir(), 'qx5-seo-'));
  const root = path.join(temp, 'repo');
  const outDir = path.join(root, '.superpowers/qa/qx5-seo');
  await mkdir(root, { recursive: true });
  const runChildImpl = vi.fn(async options => {
    const buildDir = options.argv[options.argv.indexOf('--outDir') + 1];
    await mkdir(buildDir, { recursive: true });
    await build(buildDir);
    runChildImpl.effectiveEnv = childEnvironment(options.env);
    return { exitCode: 0, timedOut: false, stdout: '', stderr: '' };
  });
  const gitReader = async () => ({ sha, clean: true });
  return { root, outDir, runChildImpl, gitReader };
}

const html = route =>
  `<html><head><title>${route}</title><meta name="description" content="Page"><link rel="canonical" href="${origin}${route}"><meta property="og:url" content="${origin}${route}"></head><body><h1>${route}</h1></body></html>`;

afterEach(async () => {
  vi.unstubAllEnvs();
  if (temp) await rm(temp, { recursive: true, force: true });
});

describe('runSeo', () => {
  it('builds fresh production HTML, filters child environment, and imports the SHA-bound envelope into the QX1 model', async () => {
    const setupResult = await setup(async buildDir => {
      for (const [file, route] of [
        ['index.html', '/'],
        ['software.html', '/software'],
        ['about.html', '/about'],
        ['fotografia.html', '/fotografia'],
      ])
        await writeFile(path.join(buildDir, file), html(route));
      await writeFile(
        path.join(buildDir, 'album.html'),
        '<html><head><title>Album</title><meta name="description" content="Album"></head><body></body></html>',
      );
    });
    vi.stubEnv('PUBLIC_SITE_ORIGIN', origin);
    vi.stubEnv('ALLOW_PLACEHOLDER_CSP', '1');
    vi.stubEnv('ANTHROPIC_API_KEY', 'must-not-be-forwarded');
    const envelope = await runSeo({ ...setupResult, sha, origin, catalog, timeoutMs: 1000 });
    expect(setupResult.runChildImpl).toHaveBeenCalledOnce();
    const invocation = setupResult.runChildImpl.mock.calls[0][0];
    expect(invocation.argv.slice(0, 3)).toEqual(['npm', 'run', 'build']);
    expect(setupResult.runChildImpl.effectiveEnv.PATH).toBe(process.env.PATH);
    expect(setupResult.runChildImpl.effectiveEnv.PUBLIC_SITE_ORIGIN).toBe(origin);
    expect(setupResult.runChildImpl.effectiveEnv.ALLOW_PLACEHOLDER_CSP).toBe('1');
    expect(setupResult.runChildImpl.effectiveEnv.ANTHROPIC_API_KEY).toBeUndefined();
    expect(envelope.sha).toBe(sha);
    expect(
      envelope.observations.some(item => item.checkId === 'seo.home.canonical' && item.status === 'PASS'),
    ).toBe(true);
    expect(
      envelope.observations.some(item => item.checkId === 'sitemap-public-routes' && item.status === 'PASS'),
    ).toBe(true);
    expect(
      envelope.observations.some(
        item => item.checkId === 'seo.sitemap.runtime' && item.status === 'UNVERIFIED',
      ),
    ).toBe(true);
    expect(
      envelope.observations.some(
        item => item.checkId === 'seo.album-head.contract' && item.status === 'PASS',
      ),
    ).toBe(true);
    const report = JSON.parse(await readFile(path.join(setupResult.outDir, 'quality.json'), 'utf8'));
    const savedEnvelope = JSON.parse(await readFile(path.join(setupResult.outDir, 'envelope.json'), 'utf8'));
    expect(savedEnvelope.sha).toBe(sha);
    expect(savedEnvelope.environment.toolVersions).toEqual({ vite: null, jsdom: null });
    expect((await lstat(path.join(setupResult.outDir, 'envelope.json'))).mode & 0o777).toBe(0o600);
    expect(
      await readFile(path.join(setupResult.outDir, 'worker-contracts/empty-index-sitemap.xml'), 'utf8'),
    ).toMatch(/<urlset/i);
    expect(
      JSON.parse(await readFile(path.join(setupResult.outDir, 'worker-contracts/contracts.json'), 'utf8'))
        .effectiveOrigin,
    ).toMatch(/valid origin supplied/i);
    expect(
      JSON.parse(await readFile(path.join(setupResult.outDir, 'worker-contracts/contracts.json'), 'utf8'))
        .missingOrigin,
    ).toEqual({ status: 503, cacheControl: 'no-store' });
    expect(envelope.observations.find(item => item.checkId === 'sitemap-origin-blocked').metrics).toEqual({
      status: 503,
      cacheControl: 'no-store',
    });
    expect(report.cells.find(cell => cell.checkId === 'seo.home.canonical').status).toBe('PASS');
    expect(await readFile(path.join(setupResult.outDir, 'seo-review.md'), 'utf8')).toMatch(/HTML iniziale/i);
  });

  it('marks missing dist routes UNVERIFIED and does not mistake absent dist sitemap for a missing Worker endpoint', async () => {
    const setupResult = await setup(async buildDir => {
      await writeFile(path.join(buildDir, 'index.html'), html('/'));
      await writeFile(
        path.join(buildDir, 'album.html'),
        '<html><head><title>Album</title><meta name="description" content="Album"></head><body></body></html>',
      );
    });
    const envelope = await runSeo({ ...setupResult, sha, origin: null, catalog, timeoutMs: 1000 });
    expect(
      envelope.observations.some(item => item.checkId === 'seo.home.canonical' && item.status === 'BLOCKED'),
    ).toBe(true);
    expect(
      envelope.observations.some(item => item.checkId === 'seo.about.title' && item.status === 'UNVERIFIED'),
    ).toBe(true);
    expect(
      envelope.observations.some(item => item.checkId === 'sitemap-public-routes' && item.status === 'PASS'),
    ).toBe(true);
    expect(
      envelope.observations.some(item => item.checkId === 'sitemap-origin-blocked' && item.status === 'PASS'),
    ).toBe(true);
    expect(
      envelope.observations.some(item => item.checkId === 'seo.sitemap.runtime' && item.status === 'BLOCKED'),
    ).toBe(true);
  });

  it('does not report PASS after source changes during the build, build failure, or timeout', async () => {
    for (const result of [
      { exitCode: 1, timedOut: false },
      { exitCode: null, timedOut: true },
    ]) {
      const setupResult = await setup(async buildDir => {
        await writeFile(path.join(buildDir, 'index.html'), html('/'));
        await writeFile(
          path.join(buildDir, 'album.html'),
          '<html><head><title>Album</title><meta name="description" content="Album"></head></html>',
        );
      });
      setupResult.runChildImpl.mockImplementationOnce(async options => {
        const buildDir = options.argv[options.argv.indexOf('--outDir') + 1];
        await mkdir(buildDir, { recursive: true });
        await writeFile(path.join(buildDir, 'index.html'), html('/'));
        return result;
      });
      const envelope = await runSeo({ ...setupResult, sha, origin, catalog });
      expect(
        envelope.observations
          .filter(item => item.checkId.startsWith('seo.home.'))
          .every(item => item.status === 'UNVERIFIED'),
      ).toBe(true);
    }
    const setupResult = await setup(async buildDir => {
      await writeFile(path.join(buildDir, 'index.html'), html('/'));
      await writeFile(
        path.join(buildDir, 'album.html'),
        '<html><head><title>Album</title><meta name="description" content="Album"></head></html>',
      );
    });
    let calls = 0;
    const envelope = await runSeo({
      ...setupResult,
      sha,
      origin,
      catalog,
      gitReader: async () => ({ sha, clean: ++calls === 1 }),
    });
    expect(
      envelope.observations
        .filter(item => item.checkId.startsWith('seo.home.'))
        .every(item => item.status === 'UNVERIFIED'),
    ).toBe(true);
  });

  it('rejects symlinked route HTML instead of inspecting it', async () => {
    const setupResult = await setup(async buildDir => {
      const outside = path.join(setupResult.root, 'outside.html');
      await writeFile(outside, html('/'));
      await symlink(outside, path.join(buildDir, 'index.html'));
      await writeFile(
        path.join(buildDir, 'album.html'),
        '<html><head><title>Album</title><meta name="description" content="Album"></head></html>',
      );
    });
    const envelope = await runSeo({ ...setupResult, sha, origin, catalog });
    expect(
      envelope.observations
        .filter(item => item.checkId.startsWith('seo.home.'))
        .every(item => item.status === 'UNVERIFIED'),
    ).toBe(true);
  });

  it('parses CLI arguments and rejects output outside the resolved repository before invoking the runner', async () => {
    const setupResult = await setup();
    const runSeoImpl = vi.fn(async () => ({ sha, observations: [] }));
    const gitReader = vi.fn(async () => ({ sha, clean: true }));
    await expect(
      runSeoCli({ args: ['--out', '../escape'], root: setupResult.root, gitReader, runSeoImpl }),
    ).rejects.toThrow(/inside/i);
    for (const args of [
      ['--unknown', 'x', '--out', 'run'],
      ['--out', '--origin'],
      ['--out', 'run', '--out', 'again'],
      ['--out', 'run', '--origin', origin, '--origin', origin],
    ])
      await expect(runSeoCli({ args, root: setupResult.root, gitReader, runSeoImpl })).rejects.toThrow();
    expect(gitReader).not.toHaveBeenCalled();
    const output = vi.fn();
    await runSeoCli({
      args: ['--out', '.superpowers/qa/qx5-cli', '--origin', origin],
      root: setupResult.root,
      gitReader,
      runSeoImpl,
      env: {},
      writeOutput: output,
    });
    expect(runSeoImpl).toHaveBeenCalledWith(
      expect.objectContaining({ sha, origin, outDir: expect.stringMatching(/\.superpowers\/qa\/qx5-cli$/) }),
    );
    expect(output).toHaveBeenCalledOnce();
  });

  it('lets the quality model reject SEO observations omitted from the catalog', async () => {
    for (const omitted of ['seo.home.title', 'seo.album-head.contract']) {
      const setupResult = await setup(async buildDir => {
        for (const [file, route] of [
          ['index.html', '/'],
          ['software.html', '/software'],
          ['about.html', '/about'],
          ['fotografia.html', '/fotografia'],
        ])
          await writeFile(path.join(buildDir, file), html(route));
        await writeFile(
          path.join(buildDir, 'album.html'),
          '<html><head><title>Album</title><meta name="description" content="Album"></head></html>',
        );
      });
      const incompleteCatalog = { ...catalog, checks: catalog.checks.filter(check => check.id !== omitted) };
      await expect(runSeo({ ...setupResult, sha, origin, catalog: incompleteCatalog })).rejects.toThrow(
        /unknown quality observation/i,
      );
    }
  });

  it('rejects uncertain SHA, changed tree, escaped output, and symlink output before build', async () => {
    const setupResult = await setup();
    await expect(runSeo({ ...setupResult, sha: 'unknown', catalog })).rejects.toThrow(/SHA/i);
    await expect(
      runSeo({ ...setupResult, sha, catalog, gitReader: async () => ({ sha, clean: false }) }),
    ).rejects.toThrow(/clean/i);
    await expect(
      runSeo({ ...setupResult, sha, catalog, outDir: path.join(temp, 'outside') }),
    ).rejects.toThrow(/inside|under/i);
    const link = path.join(setupResult.root, 'linked');
    const target = path.join(setupResult.root, 'target');
    await mkdir(target);
    await (await import('node:fs/promises')).symlink(target, link);
    await expect(runSeo({ ...setupResult, sha, catalog, outDir: path.join(link, 'run') })).rejects.toThrow(
      /symlink/i,
    );
    expect(setupResult.runChildImpl).not.toHaveBeenCalled();
  });
});
