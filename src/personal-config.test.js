import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { describe, expect, it, vi } from 'vitest';
import { adminConfig } from '../config/admin.config.js';
import { albums } from '../config/albums.config.js';
import { siteConfig } from '../config/site.config.js';
import { texts } from '../config/texts.config.js';
import customPages from '../custom/pages.config.js';

const wrangler = JSON.parse(readFileSync(new URL('../wrangler.json', new URL(import.meta.url)), 'utf8'));

describe('personal site seed configuration', () => {
  it('keeps the personal identity and the new hero shape', () => {
    expect(siteConfig.name).toBe('Davide Tarsi');
    expect(siteConfig.bio).toBe('Fotografo sportivo e di viaggio.');
    expect(siteConfig.language).toBe('it');
    expect(siteConfig.links).toEqual(expect.any(Array));
    expect(siteConfig).toHaveProperty('provider', 'r2');
    expect(siteConfig).toHaveProperty('r2PublicUrl');
    expect(siteConfig.heroImage).toEqual({ album: 'sport', name: '4x5-crop-7302.webp' });
    expect(siteConfig).not.toHaveProperty('heroImageUrl');
    expect(siteConfig).not.toHaveProperty('web3formsAccessKey');
  });

  it('keeps the personal albums in the template seed schema', () => {
    const bySlug = new Map(albums.map(album => [album.slug, album]));

    expect([...bySlug.keys()]).toEqual(['sport', 'around-the-world']);
    expect(bySlug.get('sport')).toMatchObject({
      coverName: '4x5-crop-IMG_8689-.webp',
    });
    expect(bySlug.get('around-the-world')).toMatchObject({
      coverName: '4x5-2637.webp',
    });
    for (const album of albums) {
      expect(album).not.toHaveProperty('coverUrl');
    }
  });

  it('uses the about copy and keeps the admin fallback copy', () => {
    expect(texts).not.toHaveProperty('contatti');
    expect(texts.nav).not.toHaveProperty('contattiLabel');
    expect(texts.about.form.subjectPlaceholder).toBeTruthy();
    expect(texts.album.error.noImage).toBeTruthy();
    expect(texts.album.error).not.toHaveProperty('forbidden');
    expect(texts.admin.messages).toMatchObject({
      sectionTitle: expect.any(String),
      empty: expect.any(String),
      loadError: expect.any(String),
      confirmDelete: expect.any(String),
      deleted: expect.any(String),
      reply: expect.any(String),
      delete: expect.any(String),
    });
  });

  it('keeps the dashboard on categories and points it at no photo of the staging bucket', () => {
    expect(adminConfig.categories).toBe(true);
    expect(JSON.stringify(adminConfig)).not.toContain('r2.dev');
  });

  it('gives the production Worker its public address, for the sitemap and the album canonical URLs', () => {
    expect(wrangler.vars.PUBLIC_SITE_ORIGIN).toBe('https://davidetarsi.com');
    // Staging sits behind Cloudflare Access: no sitemap to offer, and no canonical of its own.
    expect(wrangler.env.staging.vars.PUBLIC_SITE_ORIGIN).toBeUndefined();
  });

  it('configures one public Turnstile sitekey without committing secrets', () => {
    const production = wrangler.vars.TURNSTILE_SITEKEY;
    const staging = wrangler.env.staging.vars.TURNSTILE_SITEKEY;

    expect(production).toEqual(expect.any(String));
    expect(production.length).toBeGreaterThan(10);
    expect(staging).toBe(production);

    const serialized = JSON.stringify(wrangler);
    expect(serialized).not.toContain('TURNSTILE_SECRET');
    expect(serialized).not.toContain('CONTACT_NOTIFY_URL');
  });

  it('turns hearts on, at most 10 a minute from one address, in production and staging', () => {
    const example = JSON.parse(
      readFileSync(new URL('../wrangler.example.json', new URL(import.meta.url)), 'utf8'),
    );
    const hearts = list => list?.find(limit => limit.name === 'HEARTS_RATE_LIMITER');
    expect(siteConfig.hearts).toBe(true);
    expect(hearts(wrangler.ratelimits)).toEqual({
      name: 'HEARTS_RATE_LIMITER',
      namespace_id: '1003',
      simple: { limit: 10, period: 60 },
    });
    expect(hearts(wrangler.env.staging.ratelimits)).toEqual({
      name: 'HEARTS_RATE_LIMITER',
      namespace_id: '1004',
      simple: { limit: 10, period: 60 },
    });
    // npm run infra:sync rebuilds wrangler.json from the example: the limiter must be there too.
    expect(hearts(example.ratelimits)).toEqual(hearts(wrangler.ratelimits));
  });

  it('gives the share image a path on the site when the build does not know the site', async () => {
    vi.stubEnv('PUBLIC_SITE_ORIGIN', '');
    vi.resetModules();
    try {
      const { default: pages } = await import('../custom/pages.config.js');
      const image = pages.find(entry => entry.path === '/fotografia').image;
      expect(image).toMatch(/^\/og\/carta-nautica\.jpg\?v=[0-9a-f]{10}$/);
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it('gives the share image its full address, version included, when the build knows the site', async () => {
    vi.stubEnv('PUBLIC_SITE_ORIGIN', 'https://davidetarsi.com');
    vi.resetModules();
    try {
      const { default: pages } = await import('../custom/pages.config.js');
      const image = pages.find(entry => entry.path === '/fotografia').image;
      expect(image).toMatch(/^https:\/\/davidetarsi\.com\/og\/carta-nautica\.jpg\?v=[0-9a-f]{10}$/);
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it('shares /fotografia and /contatti with the chart, /software with the board, name and texts from the dashboard', () => {
    const example = JSON.parse(
      readFileSync(new URL('../wrangler.example.json', new URL(import.meta.url)), 'utf8'),
    );
    for (const [path, picture] of [
      ['/fotografia', 'carta-nautica.jpg'],
      ['/contatti', 'carta-nautica.jpg'],
      ['/software', 'scheda-software.jpg'],
    ]) {
      const page = customPages.find(entry => entry.path === path);
      // Versioned by its bytes: Telegram and WhatsApp keep images by URL, so a new picture
      // needs a new address to be fetched again.
      const version = createHash('sha256')
        .update(readFileSync(new URL(`../public/og/${picture}`, new URL(import.meta.url))))
        .digest('hex')
        .slice(0, 10);
      // A full address when the build knows the site (Cloudflare sets PUBLIC_SITE_ORIGIN).
      expect(page.image.endsWith(`/og/${picture}?v=${version}`)).toBe(true);
      // The build writes the image: no second og:image from the HTML.
      const html = readFileSync(new URL(`../${page.html}`, new URL(import.meta.url)), 'utf8');
      expect(html).not.toContain('og:image');
    }
    // The Worker fills their title and description with site.json (src/worker/page-heads.js),
    // and infra:sync rebuilds wrangler.json from the example: both must list them.
    // robots.txt gets its Sitemap line there too (src/worker/robots.js).
    for (const config of [wrangler, example]) {
      expect(config.assets.run_worker_first).toEqual([
        '/robots.txt',
        '/fotografia',
        '/contatti',
        '/software',
      ]);
    }
  });
});
