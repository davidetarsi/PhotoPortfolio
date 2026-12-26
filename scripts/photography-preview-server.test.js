import { afterEach, describe, expect, it } from 'vitest';
import { createPhotographyPreviewServer } from './photography-preview-server.js';

const servers = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => server.close()));
});

describe('photography preview server', () => {
  it('binds loopback only and serves isolated no-store/noindex demo APIs and images', async () => {
    const server = await createPhotographyPreviewServer({ root: process.cwd(), port: 0, count: 3 });
    servers.push(server);
    await server.listen();
    const address = server.httpServer.address();
    expect(address.address).toBe('127.0.0.1');
    const base = `http://127.0.0.1:${address.port}`;
    const [albums, config] = await Promise.all([
      fetch(`${base}/api/data/albums`).then(response => response.json()),
      fetch(`${base}/api/data/config`).then(response => response.json()),
    ]);
    expect(albums.albums).toHaveLength(3);
    expect(config.r2PublicUrl).toBe(`${base}/__demo-images`);
    const response = await fetch(`${base}/api/data/albums/qa-photo-2/manifest`);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(response.headers.get('x-robots-tag')).toContain('noindex');
    expect(response.status).toBe(200);
    const image = await fetch(`${base}/__demo-images/qa-photo-2/cover-2.webp`);
    expect(image.headers.get('content-type')).toContain('image/svg+xml');
    expect(await image.text()).toContain('<svg');
    const projects = await fetch(`${base}/api/data/collections/software`).then(response => response.json());
    expect(projects.projects).toHaveLength(8);
    const photo = await fetch(`${base}/__demo-images/_collections/software/valigia/insieme.webp`);
    expect(photo.headers.get('content-type')).toContain('image/svg+xml');
    expect((await fetch(`${base}/api/data/unrecognized`)).status).toBe(404);
    expect((await fetch(`${base}/__demo-images/unknown/file.webp`)).status).toBe(404);
    expect((await fetch(`${base}/api/admin/albums`, { method: 'POST' })).status).toBe(404);
  });
});
