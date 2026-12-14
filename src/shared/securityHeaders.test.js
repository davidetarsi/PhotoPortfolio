import { describe, expect, it, vi } from 'vitest';
import { applySecurityHeaders, buildSecurityHeaders } from './securityHeaders.js';

describe('buildSecurityHeaders', () => {
  it('builds CSP from only the active runtime origins and site key', () => {
    const headers = buildSecurityHeaders({
      photoOrigins: ['https://photos.example'],
      turnstileSiteKey: 'stage-key',
    });
    expect(headers['Content-Security-Policy']).toContain('https://photos.example');
    expect(headers['Content-Security-Policy']).toContain('https://challenges.cloudflare.com');
    expect(headers['Content-Security-Policy']).toContain("font-src 'self'");
    expect(headers['Content-Security-Policy']).not.toContain('unsafe-inline');
    expect(headers['Content-Security-Policy']).not.toContain("'unsafe-eval'");
    expect(headers['Content-Security-Policy']).toContain("'wasm-unsafe-eval'");
  });

  it('allows Google Fonts origins only when the fonts come from Google', () => {
    const own = buildSecurityHeaders({ googleFonts: false })['Content-Security-Policy'];
    expect(own).not.toContain('fonts.googleapis.com');
    expect(own).not.toContain('fonts.gstatic.com');
    const google = buildSecurityHeaders({ googleFonts: true })['Content-Security-Policy'];
    expect(google).toContain("style-src 'self' https://fonts.googleapis.com");
    expect(google).toContain("font-src 'self' https://fonts.gstatic.com");
  });

  it('opens the CSP to Cloudflare Web Analytics only when it is on', () => {
    const off = buildSecurityHeaders({ cloudflareAnalytics: false })['Content-Security-Policy'];
    expect(off).not.toContain('cloudflareinsights.com');
    const on = buildSecurityHeaders({ cloudflareAnalytics: true })['Content-Security-Policy'];
    expect(on).toMatch(/script-src[^;]* https:\/\/static\.cloudflareinsights\.com/);
    expect(on).toMatch(/connect-src[^;]* https:\/\/cloudflareinsights\.com/);
  });

  it('follows siteConfig.analytics by default, also for the pages the Worker serves', async () => {
    vi.resetModules();
    vi.doMock('../../config/site.config.js', async importOriginal => {
      const { siteConfig } = await importOriginal();
      return {
        siteConfig: { ...siteConfig, analytics: { cloudflareToken: 'a'.repeat(32), hostname: 'x.com' } },
      };
    });
    const fresh = await import('./securityHeaders.js');
    vi.doUnmock('../../config/site.config.js');
    const csp = fresh
      .applySecurityHeaders(new Response('x'), {}, '/sport')
      .headers.get('Content-Security-Policy');
    expect(csp).toContain('https://static.cloudflareinsights.com');
  });

  it('lets the site frame its own pages for the dashboard preview, never the dashboard', () => {
    const page = applySecurityHeaders(new Response('x'), {}, '/fotografia');
    expect(page.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'self'");
    expect(page.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(page.headers.get('X-Robots-Tag')).toBeNull();
    for (const path of ['/admin', '/admin/', '/admin.html', '/admin/messages']) {
      const admin = applySecurityHeaders(new Response('x'), {}, path);
      expect(admin.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
      expect(admin.headers.get('Content-Security-Policy')).not.toContain("frame-ancestors 'self'");
      expect(admin.headers.get('X-Frame-Options')).toBe('DENY');
      expect(admin.headers.get('X-Robots-Tag')).toBe('noindex');
    }
    expect(applySecurityHeaders(new Response('x'), {}, '/administrator').headers.get('X-Frame-Options')).toBe(
      'SAMEORIGIN',
    );
  });

  it('lets the dashboard frame the site for its preview also with Turnstile on (Davide, 14/12/2026)', () => {
    // frame-src replaces default-src for iframes: with only Turnstile's origin the preview
    // stayed blank in production.
    const admin = applySecurityHeaders(new Response('x'), { TURNSTILE_SITEKEY: 'k' }, '/admin');
    expect(admin.headers.get('Content-Security-Policy')).toMatch(
      /frame-src 'self' https:\/\/challenges\.cloudflare\.com/,
    );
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
