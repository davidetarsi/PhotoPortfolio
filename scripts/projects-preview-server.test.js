import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadDraftPreview } from '../custom/software/project-draft-preview.js';
import {
  createDraftPreviewPlugin,
  createProjectsPreviewServer,
  runProjectsPreview,
} from './projects-preview-server.js';

const temporaryDirectories = [];

async function makeDraftDir(root) {
  const draftDir = path.join(root, 'docs', 'drafts', 'software-projects');
  await mkdir(draftDir, { recursive: true });
  await writeFile(
    path.join(draftDir, 'preview.json'),
    JSON.stringify([
      {
        title: 'PackLog',
        slug: 'packlog',
        summary: 'App per inventario e viaggi.',
        technologies: ['Flutter'],
        repositoryUrl: 'https://github.com/davidetarsi/PackLog',
        coverFile: 'packlog-draft-cover.svg',
      },
    ]),
  );
  await writeFile(path.join(draftDir, 'packlog.md'), '## Risultato\n\nDa confermare.');
  await writeFile(path.join(draftDir, 'packlog-draft-cover.svg'), '<svg><text>Bozza</text></svg>');
  return draftDir;
}

async function makeTempDir() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'projects-preview-server-'));
  temporaryDirectories.push(root);
  return root;
}

function responseDouble() {
  const headers = new Map();
  return {
    statusCode: 200,
    body: '',
    ended: false,
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
    },
    getHeader(name) {
      return headers.get(name.toLowerCase());
    },
    end(body = '') {
      this.body += body.toString();
      this.ended = true;
    },
  };
}

function request(url, method = 'GET') {
  return { url, method };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })),
  );
});

describe('createDraftPreviewPlugin', () => {
  it.each([
    ['/generated/software/projects-index.json?fresh=1', 'application/json'],
    ['/generated/software/projects/packlog.json?fresh=1', 'application/json'],
    ['/projects/packlog/packlog-draft-cover.svg?fresh=1', 'image/svg+xml'],
  ])('serves an allowlisted preview resource at %s', async (url, contentType) => {
    const draftDir = await makeTempDir();
    const catalog = await loadDraftPreview({ draftDir: await makeDraftDir(draftDir) });
    const plugin = createDraftPreviewPlugin(catalog);
    const middleware = vi.fn();
    plugin.configureServer({ middlewares: { use: middleware } });
    const handler = middleware.mock.calls[0][0];
    const response = responseDouble();
    const next = vi.fn();

    handler(request(url), response, next);

    expect(response.statusCode).toBe(200);
    expect(response.getHeader('Content-Type')).toBe(contentType);
    expect(response.getHeader('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(response.getHeader('Cache-Control')).toBe('no-store');
    expect(response.ended).toBe(true);
    expect(next).not.toHaveBeenCalled();
  });

  it('serves HEAD metadata without a response body', async () => {
    const draftDir = await makeTempDir();
    const plugin = createDraftPreviewPlugin(
      await loadDraftPreview({ draftDir: await makeDraftDir(draftDir) }),
    );
    const middleware = vi.fn();
    plugin.configureServer({ middlewares: { use: middleware } });
    const response = responseDouble();

    middleware.mock.calls[0][0](
      request('/generated/software/projects/packlog.json', 'HEAD'),
      response,
      vi.fn(),
    );

    expect(response.statusCode).toBe(200);
    expect(response.getHeader('Content-Type')).toBe('application/json');
    expect(response.body).toBe('');
    expect(response.ended).toBe(true);
  });

  it('returns 405 for a non-GET request to a known resource', async () => {
    const draftDir = await makeTempDir();
    const plugin = createDraftPreviewPlugin(
      await loadDraftPreview({ draftDir: await makeDraftDir(draftDir) }),
    );
    const middleware = vi.fn();
    plugin.configureServer({ middlewares: { use: middleware } });
    const response = responseDouble();

    middleware.mock.calls[0][0](
      request('/generated/software/projects/packlog.json', 'POST'),
      response,
      vi.fn(),
    );

    expect(response.statusCode).toBe(405);
    expect(response.getHeader('Allow')).toBe('GET, HEAD');
    expect(JSON.parse(response.body)).toMatchObject({ error: 'Method not allowed' });
  });

  it.each([
    '/generated/software/projects/missing.json',
    '/generated/software/projects/%ZZ.json',
    '/generated/software/projects/packlog/extra.json',
    '/projects/packlog/unknown.svg',
    '/projects/packlog/%ZZ.svg',
    '/projects/photo-portfolio-template/packlog-draft-cover.svg',
  ])('returns JSON 404 for an unknown preview resource %s without falling through', async url => {
    const draftDir = await makeTempDir();
    const plugin = createDraftPreviewPlugin(
      await loadDraftPreview({ draftDir: await makeDraftDir(draftDir) }),
    );
    const middleware = vi.fn();
    plugin.configureServer({ middlewares: { use: middleware } });
    const response = responseDouble();
    const next = vi.fn();

    middleware.mock.calls[0][0](request(url), response, next);

    expect(response.statusCode).toBe(404);
    expect(response.getHeader('Content-Type')).toBe('application/json; charset=utf-8');
    expect(JSON.parse(response.body)).toMatchObject({ error: 'Preview resource not found' });
    expect(next).not.toHaveBeenCalled();
  });

  it('adds privacy headers and delegates ordinary site assets to Vite', async () => {
    const draftDir = await makeTempDir();
    const plugin = createDraftPreviewPlugin(
      await loadDraftPreview({ draftDir: await makeDraftDir(draftDir) }),
    );
    const middleware = vi.fn();
    plugin.configureServer({ middlewares: { use: middleware } });
    const response = responseDouble();
    const next = vi.fn();

    middleware.mock.calls[0][0](request('/assets/base.css'), response, next);

    expect(response.getHeader('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(response.getHeader('Cache-Control')).toBe('no-store');
    expect(next).toHaveBeenCalledOnce();
  });

  it('marks software shells and injects preview-only metadata for a deep link without a canonical URL', async () => {
    const draftDir = await makeTempDir();
    const catalog = await loadDraftPreview({ draftDir: await makeDraftDir(draftDir) });
    const plugin = createDraftPreviewPlugin(catalog);
    const htmlHook = plugin.transformIndexHtml.handler;
    const source =
      '<html><head><title>{{PAGE_TITLE}}</title><meta name="description" content="{{PAGE_DESCRIPTION}}"><meta property="og:url" content="{{PAGE_URL}}"><link rel="canonical" href="{{PAGE_URL}}"></head><body><main id="software-root"></main></body></html>';

    const result = await htmlHook(source, { originalUrl: '/software/packlog?fresh=1' });

    expect(result).toContain('<title>PackLog</title>');
    expect(result).toContain('<meta name="description" content="App per inventario e viaggi."');
    expect(result).toContain('Bozza locale — contenuti e cover da approvare.');
    expect(result.match(/aria-label="Stato della preview"/g)).toHaveLength(1);
    expect(result).toContain('role="status"');
    expect(result).toContain('margin-top:var(--nav-height,4rem)');
    expect(result.indexOf('Stato della preview')).toBeLessThan(result.indexOf('<main'));
    expect(result).not.toContain('rel="canonical"');
    expect(result).not.toContain('property="og:url"');
    expect(result).toContain('<main id="software-root"></main>');
  });

  it('keeps the exact readable preview warning once when the shell is transformed repeatedly', async () => {
    const draftDir = await makeTempDir();
    const plugin = createDraftPreviewPlugin(
      await loadDraftPreview({ draftDir: await makeDraftDir(draftDir) }),
    );
    const htmlHook = plugin.transformIndexHtml.handler;
    const source = '<html><head></head><body><main id="software-root"></main></body></html>';
    const context = { originalUrl: '/software' };
    const first = await htmlHook(source, context);
    const result = await htmlHook(first, context);

    expect(result.match(/aria-label="Stato della preview"/g)).toHaveLength(1);
    expect(result).toContain('role="status"');
    expect(result).toContain(
      'Bozza locale — contenuti e cover da approvare. Questa preview non pubblica i progetti.',
    );
    expect(result).toContain('margin-top:var(--nav-height,4rem)');
  });

  it('marks an unknown software deep link as a noindex preview without leaving placeholders', async () => {
    const draftDir = await makeTempDir();
    const plugin = createDraftPreviewPlugin(
      await loadDraftPreview({ draftDir: await makeDraftDir(draftDir) }),
    );
    const result = await plugin.transformIndexHtml.handler(
      '<html><head><title>{{PAGE_TITLE}}</title><link rel="canonical" href="{{PAGE_URL}}"></head><body></body></html>',
      { originalUrl: '/software/not-found' },
    );

    expect(result).toContain('<title>Preview progetto</title>');
    expect(result).not.toContain('{{PAGE_');
    expect(result).not.toContain('rel="canonical"');
  });

  it('is serve-only, runs before the normal fallback, and has no build output hook', () => {
    const plugin = createDraftPreviewPlugin({ projects: [], resources: new Map() });

    expect(plugin.apply).toBe('serve');
    expect(plugin.enforce).toBe('pre');
    expect(plugin.generateBundle).toBeUndefined();
  });

  it('rejects CLI arguments before constructing or binding a server', () => {
    const cliPath = path.resolve('scripts/preview-projects.js');
    let error;
    try {
      execFileSync(process.execPath, [cliPath, '--unexpected'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (caught) {
      error = caught;
    }

    expect(error?.status).toBe(1);
    expect(String(error?.stderr)).toMatch(/non accetta argomenti/i);
    expect(String(error?.stderr)).not.toMatch(/EADDRINUSE|EPERM|EACCES/i);
  });
});

describe('createProjectsPreviewServer', () => {
  it('resolves port 0 to an available ephemeral loopback port', async () => {
    const root = await makeTempDir();
    await makeDraftDir(root);
    const createServerImpl = vi.fn(async () => ({ listen: vi.fn(), close: vi.fn() }));

    await createProjectsPreviewServer({ root, port: 0, createServerImpl });

    const config = createServerImpl.mock.calls[0][0].server;
    expect(config.port).toBeGreaterThan(0);
    expect(config.port).toBeLessThanOrEqual(65535);
    expect(config.port).not.toBe(5173);
    expect(config.port).not.toBe(4175);
    expect(config).toMatchObject({ host: '127.0.0.1', strictPort: true });
  });

  it('accepts the explicit default preview port 4175', async () => {
    const root = await makeTempDir();
    await makeDraftDir(root);
    const createServerImpl = vi.fn(async () => ({ listen: vi.fn(), close: vi.fn() }));

    await createProjectsPreviewServer({ root, port: 4175, createServerImpl });

    expect(createServerImpl.mock.calls[0][0].server.port).toBe(4175);
  });

  it('defaults the preview port to 4175', async () => {
    const root = await makeTempDir();
    await makeDraftDir(root);
    const createServerImpl = vi.fn(async () => ({ listen: vi.fn(), close: vi.fn() }));

    await createProjectsPreviewServer({ root, createServerImpl });

    expect(createServerImpl.mock.calls[0][0].server.port).toBe(4175);
  });

  it.each([-1, 65536, 1.5, '4175'])('rejects invalid preview port %s', async port => {
    const root = await makeTempDir();
    await makeDraftDir(root);
    await expect(createProjectsPreviewServer({ root, port, createServerImpl: vi.fn() })).rejects.toThrow(
      /port/i,
    );
  });

  it('uses a loopback-only strict server and does not listen during construction', async () => {
    const root = await makeTempDir();
    await makeDraftDir(root);
    const fakeServer = { listen: vi.fn(), close: vi.fn() };
    const createServerImpl = vi.fn(async () => fakeServer);

    const server = await createProjectsPreviewServer({ root, createServerImpl });

    expect(server).toBe(fakeServer);
    expect(fakeServer.listen).not.toHaveBeenCalled();
    const options = createServerImpl.mock.calls[0][0];
    expect(options.root).toBe(root);
    expect(options.configFile).toBe(path.join(root, 'vite.config.js'));
    expect(options.server).toMatchObject({
      host: '127.0.0.1',
      port: 4175,
      strictPort: true,
      open: false,
      fs: { strict: true },
    });
    expect(options.server.headers).toMatchObject({
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    });
    expect(options.plugins[0].apply).toBe('serve');
  });

  it('does not create preview or generated files while constructing the Vite server', async () => {
    const root = await makeTempDir();
    const draftDir = await makeDraftDir(root);
    const before = await readFile(path.join(draftDir, 'preview.json'), 'utf8');
    await createProjectsPreviewServer({ root, createServerImpl: async () => ({}) });

    expect(await readFile(path.join(draftDir, 'preview.json'), 'utf8')).toBe(before);
    await expect(
      readFile(path.join(root, 'public', 'generated', 'software', 'projects-index.json')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

describe('runProjectsPreview', () => {
  it('starts the server, prints only loopback preview routes, and closes once for repeated signals', async () => {
    const server = { listen: vi.fn(async () => {}), close: vi.fn(async () => {}) };
    const createServer = vi.fn(async () => server);
    const log = vi.fn();
    const handlers = new Map();
    const registerSignal = vi.fn((signal, handler) => handlers.set(signal, handler));

    await runProjectsPreview({ createServer, log, registerSignal });
    await handlers.get('SIGINT')();
    await handlers.get('SIGTERM')();

    expect(server.listen).toHaveBeenCalledOnce();
    expect(log.mock.calls.map(([message]) => message)).toEqual([
      'Preview bozze disponibile solo in locale:',
      'http://127.0.0.1:4175/software',
      'http://127.0.0.1:4175/software/packlog',
      'http://127.0.0.1:4175/software/photo-portfolio-template',
    ]);
    expect(registerSignal.mock.calls.map(([signal]) => signal)).toEqual(['SIGINT', 'SIGTERM']);
    expect(server.close).toHaveBeenCalledOnce();
  });

  it('closes the Vite server and propagates a loopback listen error', async () => {
    const error = Object.assign(new Error('listen EPERM'), { code: 'EPERM' });
    const server = {
      listen: vi.fn(async () => {
        throw error;
      }),
      close: vi.fn(async () => {}),
    };

    await expect(
      runProjectsPreview({ createServer: async () => server, log: vi.fn(), registerSignal: vi.fn() }),
    ).rejects.toBe(error);
    expect(server.close).toHaveBeenCalledOnce();
  });
});
