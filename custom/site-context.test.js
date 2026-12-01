import { describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ fetchSite: vi.fn(), fetchConfig: vi.fn() }));

vi.mock('/src/api/index.js', () => ({
  fetchSite: api.fetchSite,
  fetchConfig: api.fetchConfig,
  resolveSiteContent: (_res, fallback) => ({ name: 'Davide Tarsi', ...fallback }),
  siteConfig: { r2PublicUrl: 'https://build.example', turnstileSitekey: 'build-key' },
}));

const { loadSiteContext } = await import('./site-context.js');

describe('loadSiteContext', () => {
  it('reads the anti-spam key at runtime, as the photo origin', async () => {
    api.fetchSite.mockResolvedValue({ ok: true, data: {} });
    api.fetchConfig.mockResolvedValue({
      ok: true,
      data: { r2PublicUrl: 'https://runtime.example', turnstileSitekey: 'runtime-key' },
    });
    const context = await loadSiteContext();
    expect(context.r2PublicUrl).toBe('https://runtime.example');
    expect(context.turnstileSitekey).toBe('runtime-key');
  });

  it('falls back to the build values when the config is unreachable', async () => {
    api.fetchSite.mockRejectedValue(new TypeError('offline'));
    api.fetchConfig.mockRejectedValue(new TypeError('offline'));
    const context = await loadSiteContext();
    expect(context.turnstileSitekey).toBe('build-key');
  });
});
