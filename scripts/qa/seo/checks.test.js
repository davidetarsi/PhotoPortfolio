import { describe, expect, it } from 'vitest';
import { inspectSeoDocument, inspectSitemap } from './checks.js';

const origin = 'https://portfolio.example';
const doc = overrides =>
  `<html><head><title>Home</title><meta name="description" content="Intro"><link rel="canonical" href="${origin}/"></head><body><h1>Home</h1><img src="/hero.jpg" alt="Paesaggio"><a href="/about">About</a><a href="https://external.example">External</a>${overrides ?? ''}</body></html>`;
const observation = (items, suffix) => items.find(item => item.checkId.includes(suffix));

describe('inspectSeoDocument', () => {
  it('checks the initial HTML head without executing scripts or making requests', () => {
    const html = doc('<script>fetch("https://external.example/track");document.title="Changed"</script>');
    const results = inspectSeoDocument({ html, route: '/', origin, expectedRoutes: ['/', '/about'] });
    expect(observation(results, '.title').metrics.title).toBe('Home');
    expect(observation(results, '.canonical').status).toBe('PASS');
    expect(observation(results, '.links').metrics.external).toEqual(['https://external.example/']);
    expect(observation(results, '.title').status).toBe('PASS');
  });

  it('fails missing, duplicated, and empty titles, missing description, and ambiguous H1', () => {
    const html =
      '<html><head><title></title><title>Again</title></head><body><h1>A</h1><h1>B</h1></body></html>';
    const results = inspectSeoDocument({ html, route: '/', origin, expectedRoutes: ['/'] });
    for (const suffix of ['.title', '.description', '.h1', '.canonical'])
      expect(observation(results, suffix).status).toBe('FAIL');
  });

  it('does not overlook an empty second h1 or an unknown html link in a complete manifest', () => {
    const results = inspectSeoDocument({
      html: doc('<h1></h1><a href="/missing.html">Missing</a>'),
      route: '/',
      origin,
      expectedRoutes: ['/'],
    });
    expect(observation(results, '.h1').status).toBe('FAIL');
    expect(observation(results, '.links').status).toBe('FAIL');
  });

  it('fails a single empty h1', () => {
    const results = inspectSeoDocument({
      html: doc().replace('<h1>Home</h1>', '<h1></h1>'),
      route: '/',
      origin,
      expectedRoutes: ['/'],
    });
    expect(observation(results, '.h1').status).toBe('FAIL');
  });

  it('blocks origin-dependent canonical checks and never accepts localhost or preview canonical', () => {
    expect(
      observation(inspectSeoDocument({ html: doc(), route: '/', origin: null }), '.canonical').status,
    ).toBe('BLOCKED');
    for (const bad of ['http://localhost:4173/', 'https://preview.pages.dev/']) {
      const results = inspectSeoDocument({ html: doc().replace(`${origin}/`, bad), route: '/', origin });
      expect(observation(results, '.canonical').status).toBe('FAIL');
    }
    const localhostWithoutOrigin = inspectSeoDocument({
      html: doc().replace(`${origin}/`, 'http://localhost:4173/'),
      route: '/',
      origin: null,
    });
    expect(observation(localhostWithoutOrigin, '.canonical').status).toBe('FAIL');
  });

  it('flags noindex, mismatched og:url, missing alt, broken internal links, and malformed JSON-LD', () => {
    const html = doc(
      '<meta name="robots" content="noindex"><meta property="og:url" content="https://other.example/"><img src="/bad.jpg"><a href="/missing">Missing</a><script type="application/ld+json">{bad}</script>',
    );
    const results = inspectSeoDocument({ html, route: '/', origin, expectedRoutes: ['/', '/about'] });
    for (const suffix of ['.robots', '.og-url', '.images', '.links', '.jsonld'])
      expect(observation(results, suffix).status).toBe('FAIL');
  });

  it('marks absent optional JSON-LD not applicable with the catalog policy reason', () => {
    const results = inspectSeoDocument({ html: doc(), route: '/', origin, expectedRoutes: ['/'] });
    const jsonld = observation(results, '.jsonld');
    expect(jsonld.status).toBe('NOT_APPLICABLE');
    expect(jsonld.reason).toBe('Structured data is optional for this route');
  });

  it('does not treat syntactically valid JSON-LD as proof of semantic relevance', () => {
    const results = inspectSeoDocument({
      html: doc('<script type="application/ld+json">{"@type":"Thing"}</script>'),
      route: '/',
      origin,
    });
    expect(observation(results, '.jsonld').status).toBe('UNVERIFIED');
  });

  it('leaves internal links unverified without a known route manifest and accepts decorative empty alt', () => {
    const results = inspectSeoDocument({ html: doc('<img src="/ornament.svg" alt="">'), route: '/', origin });
    expect(observation(results, '.links').status).toBe('UNVERIFIED');
    expect(observation(results, '.images').status).toBe('PASS');
  });
});

describe('inspectSitemap', () => {
  it('accepts local public sitemap URLs with exact expected route coverage', () => {
    const xml = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url><url><loc>${origin}/about</loc></url></urlset>`;
    expect(inspectSitemap({ xml, origin, expectedRoutes: ['/', '/about'] })[0].status).toBe('PASS');
  });

  it('fails duplicate, external, non-indexable, or missing route entries', () => {
    const xml = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url><url><loc>${origin}/</loc></url><url><loc>https://elsewhere.example/private</loc></url><url><loc>${origin}/admin</loc></url></urlset>`;
    const result = inspectSitemap({ xml, origin, expectedRoutes: ['/', '/about'] })[0];
    expect(result.status).toBe('FAIL');
    expect(result.reason).toMatch(/duplicate|external|non-indexable|missing/i);
  });

  it('requires the sitemap namespace and urlset structure and excludes admin html and QA fixture routes', () => {
    for (const xml of [
      '<foo/>',
      '<urlset/>',
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/admin.html</loc></url></urlset>`,
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/qa-photo-1</loc></url></urlset>`,
    ]) {
      expect(inspectSitemap({ xml, origin, expectedRoutes: [] })[0].status).toBe('FAIL');
    }
  });

  it('blocks when the public origin is unknown and rejects malformed XML', () => {
    expect(inspectSitemap({ xml: '<urlset/>', origin: null, expectedRoutes: [] })[0].status).toBe('BLOCKED');
    expect(inspectSitemap({ xml: '<urlset><url>', origin, expectedRoutes: [] })[0].status).toBe('FAIL');
  });
});
