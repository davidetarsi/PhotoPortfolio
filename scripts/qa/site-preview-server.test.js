// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSitePreviewServer } from './site-preview-server.js';

const servers = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => server.close()));
});

describe('site preview server', () => {
  it('stays on this computer, on a free port, out of search engines and caches', async () => {
    const createServerImpl = vi.fn(config => config);
    const extra = { name: 'extra' };
    const { server, plugins } = await createSitePreviewServer({
      root: process.cwd(),
      extraPlugins: [extra],
      createServerImpl,
    });
    expect(server).toMatchObject({ host: '127.0.0.1', strictPort: true, open: false });
    expect(server.port).toBeGreaterThan(0);
    expect(server.headers).toEqual({
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    });
    expect(plugins).toContain(extra);
    const fixed = await createSitePreviewServer({ root: process.cwd(), port: 4999, createServerImpl });
    expect(fixed.server.port).toBe(4999);
  });

  it.each([
    [{ root: '' }],
    [{ root: '/x', port: -1 }],
    [{ root: '/x', port: 70000 }],
    [{ root: '/x', port: 1.5 }],
  ])('refuses %j', async options => {
    await expect(createSitePreviewServer(options)).rejects.toThrow(TypeError);
  });

  it('serves the board and every project with the same page, as the Worker', async () => {
    const server = await createSitePreviewServer({ root: process.cwd() });
    servers.push(server);
    await server.listen();
    const { address, port } = server.httpServer.address();
    expect(address).toBe('127.0.0.1');
    for (const path of ['/software', '/software/packlog', '/software/packlog?preview=1']) {
      const response = await fetch(`http://127.0.0.1:${port}${path}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('x-robots-tag')).toContain('noindex');
      expect(await response.text()).toContain('id="software-root"');
    }
  });
});
