import { describe, expect, it } from 'vitest';
import { headTemplates, pageHeads } from './pageHeads.js';

const source = `<!doctype html>
<html lang="{{SITE_LANG}}">
  <head>
    <title>Archivio — {{SITE_NAME}}</title>
    <meta name="description" content="{{SITE_BIO}}" />
    <meta property="og:title" content="Archivio &amp; foto — {{SITE_NAME}}" />
    <meta property="og:description" content="{{SITE_BIO}}" />
    <meta property="og:image" content="{{SITE_IMAGE}}" />
  </head>
  <body><h1>{{SITE_NAME}}</h1></body>
</html>`;

describe('headTemplates', () => {
  it('keeps the title and descriptions written with the name or the bio, as plain text', () => {
    expect(headTemplates(source)).toEqual({
      title: 'Archivio — {{SITE_NAME}}',
      description: '{{SITE_BIO}}',
      ogTitle: 'Archivio & foto — {{SITE_NAME}}',
      ogDescription: '{{SITE_BIO}}',
    });
  });

  it('leaves out fixed texts and texts with other placeholders', () => {
    const html = `<head><title>Archivio</title>
      <meta name="description" content="{{SITE_BIO}} {{SITE_LANG}}" /></head>`;
    expect(headTemplates(html)).toEqual({});
  });
});

describe('pageHeads', () => {
  const single = (path, html, outFile) => ({ kind: 'single', path, html, outFile });

  it('lists the single pages whose head follows the name or the bio, with their built file', async () => {
    const sources = {
      'custom/pages/archive.html': source,
      'custom/pages/fixed.html': '<head><title>Fisso</title></head>',
    };
    const pages = [
      single('/archive', 'custom/pages/archive.html', 'archive.html'),
      single('/fixed', 'custom/pages/fixed.html', 'fixed.html'),
      { kind: 'collection', path: '/projects/:slug', html: 'custom/pages/archive.html', prefix: 'projects' },
    ];
    expect(await pageHeads(pages, file => sources[file])).toEqual({
      '/archive': { file: '/archive.html', ...headTemplates(source) },
    });
  });
});
