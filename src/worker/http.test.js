// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { jsonResponse } from './http.js';
import { handleDataRequest } from './data-routes.js';
import { makeFakeBucket } from './test-helpers.js';

describe('API responses', () => {
  it('JSON responses are never stored nor indexed', () => {
    const res = jsonResponse({ ok: true });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('data read straight from R2 is not indexed either', async () => {
    const env = { BUCKET: makeFakeBucket({ '_site/site.json': { name: 'X' } }) };
    const res = await handleDataRequest(new Request('https://x.dev/api/data/site'), env);
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
  });
});

describe('robots.txt', () => {
  it('keeps crawlers out of the dashboard and the API', () => {
    const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8');
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).toMatch(/^Disallow: \/admin$/m);
    expect(robots).toMatch(/^Disallow: \/api\/$/m);
  });
});
