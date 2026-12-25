import { describe, expect, it, vi } from 'vitest';
import { customPagesPlugin } from './customPagesPlugin.js';

const single = {
  kind: 'single',
  path: '/archive',
  html: 'custom/pages/archive.html',
  name: 'archive',
  outFile: 'archive.html',
};
const collection = entries => ({
  kind: 'collection',
  path: '/projects/:slug',
  html: 'custom/pages/project.html',
  name: 'projects-collection',
  prefix: 'projects',
  entries,
});
const asset = source => ({ type: 'asset', source });

function run(pages, bundle, options) {
  const emitted = [];
  const ctx = {
    emitFile: vi.fn(file => emitted.push(file)),
    error: message => {
      throw new Error(message);
    },
  };
  return customPagesPlugin(pages, options)
    .generateBundle.handler.call(ctx, {}, bundle)
    .then(() => emitted);
}

describe('customPagesPlugin', () => {
  it('serves the reserved first segments as a virtual module', () => {
    const plugin = customPagesPlugin([single, collection([])]);
    const id = plugin.resolveId('virtual:custom-pages');
    expect(id).toBe('\0virtual:custom-pages');
    expect(plugin.load(id)).toBe('export const CUSTOM_PAGE_SLUGS = ["archive","projects"];');
    expect(plugin.resolveId('other')).toBeNull();
    expect(plugin.load('other')).toBeNull();
  });

  it('serves an empty list without pages', () => {
    const plugin = customPagesPlugin([]);
    expect(plugin.load(plugin.resolveId('virtual:custom-pages'))).toBe(
      'export const CUSTOM_PAGE_SLUGS = [];',
    );
  });

  it('moves a single page to its public path', async () => {
    const bundle = { 'custom/pages/archive.html': asset('<h1>Archive</h1>'), 'index.html': asset('home') };
    const emitted = await run([single], bundle);
    expect(emitted).toEqual([{ type: 'asset', fileName: 'archive.html', source: '<h1>Archive</h1>' }]);
    expect(Object.keys(bundle)).toEqual(['index.html']);
  });

  it('expands a collection, from an array or an async function', async () => {
    const source = '<title>{{PAGE_TITLE}}</title>';
    for (const entries of [
      [
        { slug: 'a', title: 'A' },
        { slug: 'b', title: 'B' },
      ],
      async () => [
        { slug: 'a', title: 'A' },
        { slug: 'b', title: 'B' },
      ],
    ]) {
      const bundle = { 'custom/pages/project.html': asset(source) };
      const emitted = await run([collection(entries)], bundle);
      expect(emitted.map(f => [f.fileName, f.source])).toEqual([
        ['projects/a.html', '<title>A</title>'],
        ['projects/b.html', '<title>B</title>'],
      ]);
      expect(bundle).toEqual({});
    }
  });

  it('keeps generic helper behavior when the SEO option is omitted', async () => {
    const source =
      '<head><link rel="canonical" href="{{PAGE_URL}}"><meta property="og:url" content="{{PAGE_URL}}"></head>';
    const bundle = { 'custom/pages/project.html': asset(source) };
    const [entry] = await run([collection([{ slug: 'a', title: 'A' }])], bundle);
    expect(entry.source).toContain('href="/projects/a"');
    expect(entry.source).toContain('content="/projects/a"');
  });

  it('treats an undefined SEO option like the legacy omitted option', async () => {
    const source = '<head><link rel="canonical" href="{{PAGE_URL}}"></head>';
    const bundle = { 'custom/pages/project.html': asset(source) };
    const [entry] = await run([collection([{ slug: 'a', title: 'A' }])], bundle, {
      publicSiteOrigin: undefined,
    });
    expect(entry.source).toContain('href="/projects/a"');
  });

  it('removes relative personal URL metadata when explicitly disabled', async () => {
    const source =
      '<head><title>{{PAGE_TITLE}}</title><link rel="canonical" href="{{PAGE_URL}}"><meta property="og:url" content="{{PAGE_URL}}"><meta property="og:image" content="{{PAGE_IMAGE}}"></head>';
    const bundle = { 'custom/pages/project.html': asset(source) };
    const [entry] = await run([collection([{ slug: 'a', title: 'A', image: '/a.webp' }])], bundle, {
      publicSiteOrigin: null,
    });
    expect(entry.source).not.toContain('rel="canonical"');
    expect(entry.source).not.toContain('property="og:url"');
    expect(entry.source).toContain('content="/a.webp"');
  });

  it('makes collection canonical and local images absolute when configured', async () => {
    const source =
      '<head><title>{{PAGE_TITLE}}</title><link rel="canonical" href="{{PAGE_URL}}"><meta property="og:url" content="{{PAGE_URL}}"><meta property="og:image" content="{{PAGE_IMAGE}}"></head>';
    const bundle = { 'custom/pages/project.html': asset(source) };
    const [entry] = await run([collection([{ slug: 'a', title: 'A & B', image: '/a.webp' }])], bundle, {
      publicSiteOrigin: 'https://portfolio.example',
    });
    expect(entry.source).toContain('<link rel="canonical" href="https://portfolio.example/projects/a">');
    expect(entry.source).toContain('<meta property="og:url" content="https://portfolio.example/projects/a">');
    expect(entry.source).toContain('<meta property="og:image" content="https://portfolio.example/a.webp">');
    expect(entry.source).toContain('<title>A &amp; B</title>');
  });

  it('writes the absolute share image of a single page, once', async () => {
    const bundle = {
      'custom/pages/archive.html': asset(
        '<head><meta property="og:image" content="old.jpg"></head><h1>A</h1>',
      ),
    };
    const [page] = await run([{ ...single, image: '/og/archive.jpg' }], bundle, {
      publicSiteOrigin: 'https://portfolio.example',
    });
    expect(page.source).toContain(
      '<meta property="og:image" content="https://portfolio.example/og/archive.jpg">',
    );
    expect(page.source.match(/og:image/g)).toHaveLength(1);
  });

  it('makes the scripts of a page block its rendering only when it asks for it', async () => {
    const html = '<head><script type="module" crossorigin src="/assets/a.js"></script></head>';
    const build = async page => (await run([page], { 'custom/pages/archive.html': asset(html) }))[0].source;
    expect(await build({ ...single, renderBlocking: true })).toContain(
      '<script type="module" blocking="render" crossorigin src="/assets/a.js">',
    );
    expect(await build(single)).toContain(html);
  });

  it('leaves the share image of a single page without one as it was', async () => {
    const bundle = {
      'custom/pages/archive.html': asset('<head><meta property="og:image" content="/kept.jpg"></head>'),
    };
    const [page] = await run([single], bundle, { publicSiteOrigin: 'https://portfolio.example' });
    expect(page.source).toContain('<meta property="og:image" content="/kept.jpg">');
  });

  it('fails the build when a declared page was not built', async () => {
    await expect(run([single], {})).rejects.toThrow(
      'custom/pages.config.js: custom/pages/archive.html was not built.',
    );
  });
});
