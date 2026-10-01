import { describe, expect, it } from 'vitest';
import { applySecurityHeaders, buildSecurityHeaders } from './securityHeaders.js';

describe('buildSecurityHeaders', () => {
  it('builds CSP from only the active runtime origins and site key', () => {
    const headers = buildSecurityHeaders({
      photoOrigins: ['https://photos.example'], turnstileSiteKey: 'stage-key',
    });
    expect(headers['Content-Security-Policy']).toContain('https://photos.example');
    expect(headers['Content-Security-Policy']).toContain('https://challenges.cloudflare.com');
    expect(headers['Content-Security-Policy']).toContain("font-src 'self'");
    expect(headers['Content-Security-Policy']).not.toContain('unsafe-inline');
    expect(headers['Content-Security-Policy']).not.toContain('unsafe-eval');
  });

  it('preserves status, body, content type, cache policy and streams', async () => {
    const original = new Response('content', {
      status: 418,
      headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=30' },
    });
    const secured = applySecurityHeaders(original, { R2_PUBLIC_URL: 'https://photos.example' });
    expect(secured.status).toBe(418);
    expect(await secured.text()).toBe('content');
    expect(secured.headers.get('Content-Type')).toBe('text/plain');
    expect(secured.headers.get('Cache-Control')).toBe('public, max-age=30');
    expect(secured.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });
});
