import { describe, expect, it } from 'vitest';
import { injectPublicPageSeo } from './publicPageSeo.js';

const template =
  '<html><head>\n<link rel="canonical" href="{{PAGE_URL}}">\n<meta property="og:url" content="{{PAGE_URL}}">\n<meta property="og:image" content="{{PAGE_IMAGE}}">\n</head><body><script>const marker = "{{PAGE_URL}}";</script><p>{{PAGE_URL}}</p></body></html>';

describe('injectPublicPageSeo', () => {
  it('removes personal URL metadata when no public origin is configured', () => {
    const html = injectPublicPageSeo(template, {
      origin: null,
      path: '/software/packlog',
      image: '/projects/packlog/cover.webp',
    });
    expect(html).not.toMatch(/rel="canonical"/);
    expect(html).not.toMatch(/property="og:url"/);
    expect(html).toContain('<meta property="og:image" content="/projects/packlog/cover.webp">');
  });

  it('sets absolute canonical/social URLs, preserves HTTPS images and escapes attributes', () => {
    const html = injectPublicPageSeo(template, {
      origin: 'https://portfolio.example',
      path: '/software/caffè-"blu"',
      image: '/projects/packlog/copertina.webp',
    });
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain('href="https://portfolio.example/software/caff%C3%A8-%22blu%22"');
    expect(html).toContain('content="https://portfolio.example/software/caff%C3%A8-%22blu%22"');
    expect(html).toContain('content="https://portfolio.example/projects/packlog/copertina.webp"');
    expect(html).toContain('<script>const marker = "{{PAGE_URL}}";</script><p>{{PAGE_URL}}</p>');

    const external = injectPublicPageSeo(template, {
      origin: 'https://portfolio.example',
      path: '/software/packlog',
      image: 'https://cdn.example/cover.webp',
    });
    expect(external).toContain('content="https://cdn.example/cover.webp"');
  });

  it('deduplicates real metadata while preserving raw head text, comments and body byte for byte', () => {
    const raw =
      '<script>const fake = \'<meta property="og:url" content="fake"> </head>\';</script>\n<!-- <link rel="canonical" href="fake"> -->\n';
    const duplicated = template.replace(
      '</head>',
      `${raw}<link rel="canonical" href="/old">\n<meta property="og:url" content="/old">\n</head>`,
    );
    const html = injectPublicPageSeo(duplicated, {
      origin: 'https://portfolio.example',
      path: '/about',
      image: null,
    });
    expect(html.match(/<link rel="canonical" href="https:\/\/portfolio\.example\/about">/g)).toHaveLength(1);
    expect(
      html.match(/<meta property="og:url" content="https:\/\/portfolio\.example\/about">/g),
    ).toHaveLength(1);
    expect(html).toContain(raw);
    expect(html.slice(html.indexOf('<body>'))).toBe(duplicated.slice(duplicated.indexOf('<body>')));
  });

  it('keeps an existing image when no image override is provided', () => {
    const existing = template.replace('{{PAGE_IMAGE}}', 'https://cdn.example/current.webp');
    const html = injectPublicPageSeo(existing, { origin: null, path: '/about' });
    expect(html).toContain('content="https://cdn.example/current.webp"');
  });

  it('finds the real head close when a raw script contains a fake one', () => {
    const source =
      '<html><head><script>const fake = "</head>";</script><meta property="og:image" content="https://cdn.example/a.webp"></head><body>BODY</body></html>';
    const html = injectPublicPageSeo(source, { origin: 'https://portfolio.example', path: '/about' });
    expect(html).toContain('<meta property="og:url" content="https://portfolio.example/about">');
    expect(html.slice(html.indexOf('<body>'))).toBe('<body>BODY</body></html>');
  });

  it('does not treat script close prefixes or data attributes as real metadata', () => {
    const fake =
      '<script>const fake = "</scripture><meta property=\\"og:url\\" content=\\"fake\\">";</script>\n<link data-rel="canonical" rel="stylesheet" href="site.css">\n<meta data-property="og:url" content="fake">';
    const source = `<html><head>${fake}<meta property="og:image" content="https://cdn.example/a.webp"></head><body>BODY</body></html>`;
    const html = injectPublicPageSeo(source, { origin: 'https://portfolio.example', path: '/about' });
    expect(html).toContain(fake);
    expect(html).toContain('<link rel="canonical" href="https://portfolio.example/about">');
    expect(html).toContain('<meta property="og:url" content="https://portfolio.example/about">');
  });
});
