import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import pageConfig from '../pages.config.js';
import { expandCollection, validateCustomPages } from '/src/utils/customPages.js';
import { injectPageMeta } from '/src/utils/injectPageMeta.js';
import { fetchProjectDetail, fetchProjectIndex, primaryProjectAction } from './project-pages.js';
import { readProjectPageEntries } from './project-pages-node.js';

const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function writeIndex(value) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'software-pages-'));
  temporaryDirectories.push(directory);
  const file = path.join(directory, 'projects-index.json');
  await writeFile(file, JSON.stringify(value));
  return file;
}

function response(value, { ok = true, status = 200, contentType = 'application/json', jsonError = null } = {}) {
  return {
    ok,
    status,
    headers: { get: name => name.toLowerCase() === 'content-type' ? contentType : null },
    json: async () => {
      if (jsonError) throw jsonError;
      return value;
    },
  };
}

describe('readProjectPageEntries', () => {
  it('maps an empty index to an empty F3 collection', async () => {
    expect(await readProjectPageEntries(await writeIndex([]))).toEqual([]);
  });

  it('returns only F3 fields and omits bodyHtml and optional metadata', async () => {
    const entries = await readProjectPageEntries(await writeIndex([
      {
        slug: 'packlog',
        title: 'PackLog',
        summary: 'Lista bagagli condivise',
        cover: '/projects/packlog/cover.webp',
        bodyHtml: '<p>case study</p>',
        repositoryUrl: 'https://github.com/a/b',
      },
    ]));

    expect(entries).toEqual([{
      slug: 'packlog',
      title: 'PackLog',
      description: 'Lista bagagli condivise',
      image: '/projects/packlog/cover.webp',
    }]);
  });

  it('maps projects with and without repositories to the exact F3 contract', async () => {
    const indexFile = await writeIndex([
      {
        slug: 'packlog',
        title: 'PackLog',
        summary: 'Liste bagagli condivise',
        cover: '/projects/packlog/cover.webp',
        repositoryUrl: 'https://github.com/davide/packlog',
        bodyHtml: '<p>Case study</p>',
      },
      {
        slug: 'playgirone',
        title: 'L’app "Città" — Pokémon',
        summary: 'Una lega tra amici',
        cover: '/projects/playgirone/cover.webp',
        productUrl: 'https://playgirone.example',
      },
    ]);
    const entries = await readProjectPageEntries(indexFile);
    expect(entries).toEqual([
      { slug: 'packlog', title: 'PackLog', description: 'Liste bagagli condivise', image: '/projects/packlog/cover.webp' },
      { slug: 'playgirone', title: 'L’app "Città" — Pokémon', description: 'Una lega tra amici', image: '/projects/playgirone/cover.webp' },
    ]);
    expect(entries.map((entry) => Object.keys(entry))).toEqual([
      ['slug', 'title', 'description', 'image'],
      ['slug', 'title', 'description', 'image'],
    ]);
    expect(entries[0]).not.toHaveProperty('bodyHtml');
    expect(entries[0]).not.toHaveProperty('repositoryUrl');
  });

  it('expands known project slugs to static detail files and safely injects metadata', async () => {
    const pages = validateCustomPages(pageConfig, { fileExists: () => true });
    expect(pages.map((page) => page.path)).toEqual(['/fotografia', '/software', '/software/:slug']);
    const collection = pages.find((page) => page.path === '/software/:slug');
    expect(collection.entries).toBe(readProjectPageEntries);
    const indexFile = await writeIndex([
      { slug: 'packlog', title: 'PackLog', summary: 'Liste condivise', cover: '/projects/packlog/cover.webp' },
      { slug: 'playgirone', title: 'L’app "Città" — Pokémon', summary: 'Torneo tra amici', cover: '/projects/playgirone/cover.webp' },
    ]);
    const entries = await collection.entries(indexFile);
    const expanded = expandCollection(collection, entries);
    expect(expanded.map(({ outFile }) => outFile)).toEqual([
      'software/packlog.html',
      'software/playgirone.html',
    ]);
    expect(expanded.some(({ outFile }) => outFile.includes('not-declared'))).toBe(false);

    const detail = expanded[1];
    const html = injectPageMeta(
      '<title>{{PAGE_TITLE}} — {{SITE_NAME}}</title><meta name="description" content="{{PAGE_DESCRIPTION}}"><meta property="og:image" content="{{PAGE_IMAGE}}"><link rel="canonical" href="{{PAGE_URL}}"><main data-slug="{{PAGE_SLUG}}"></main>',
      detail.meta,
    );
    expect(html).toContain('L’app &quot;Città&quot; — Pokémon');
    expect(html).toContain('href="/software/playgirone"');
    expect(html).not.toMatch(/{{PAGE_[A-Z]+}}/);
  });

  it('rejects a non-array index and entries missing required F3 metadata', async () => {
    await expect(readProjectPageEntries(await writeIndex({ projects: [] }))).rejects.toThrow(/array/i);
    await expect(readProjectPageEntries(await writeIndex([{ slug: 'packlog', title: 'PackLog' }]))).rejects.toThrow(/description|summary/i);
  });
});

describe('software project fetchers', () => {
  it('rejects non-ok index responses and non-array JSON', async () => {
    await expect(fetchProjectIndex(async () => response(null, { ok: false, status: 503 })))
      .rejects.toThrow('Software index unavailable');
    await expect(fetchProjectIndex(async () => response({ projects: [] })))
      .rejects.toThrow('Software index unavailable');
  });

  it('rejects non-ok or non-object detail responses', async () => {
    await expect(fetchProjectDetail('packlog', async () => response(null, { ok: false, status: 404 })))
      .rejects.toMatchObject({ message: 'Software project unavailable', status: 404 });
    await expect(fetchProjectDetail('packlog', async () => response(['not', 'an object'])))
      .rejects.toThrow('Software project unavailable');
  });

  it('preserves HTTP status and distinguishes server failures from network failures', async () => {
    await expect(fetchProjectDetail('packlog', async () => response(null, { ok: false, status: 503 })))
      .rejects.toMatchObject({ message: 'Software project unavailable', status: 503 });
    await expect(fetchProjectDetail('packlog', async () => { throw new Error('offline'); }))
      .rejects.toMatchObject({ message: 'Software project unavailable', status: null });
  });

  it('treats the development server HTML fallback as not found, not malformed JSON or offline', async () => {
    await expect(fetchProjectDetail('not-there', async () => response('<!doctype html><html></html>', {
      ok: true,
      status: 200,
      contentType: 'text/html',
      jsonError: new SyntaxError('Unexpected token <'),
    }))).rejects.toMatchObject({
      message: 'Software project unavailable',
      status: 404,
    });

    await expect(fetchProjectDetail('broken-json', async () => response(null, {
      contentType: 'application/json',
      jsonError: new SyntaxError('Unexpected end of JSON input'),
    }))).rejects.toMatchObject({
      message: 'Software project unavailable',
      status: null,
    });
  });

  it('loads only a safe slug from the generated detail path', async () => {
    const fetchImpl = vi.fn(async () => response({ slug: 'packlog', bodyHtml: '' }));
    await fetchProjectDetail('packlog', fetchImpl);
    expect(fetchImpl).toHaveBeenCalledWith('/generated/software/projects/packlog.json');

    const unsafeFetch = vi.fn();
    await expect(fetchProjectDetail('../packlog', unsafeFetch)).rejects.toThrow('Software project unavailable');
    expect(unsafeFetch).not.toHaveBeenCalled();
  });
});

describe('primaryProjectAction', () => {
  it('chooses product, store, then case study, and never promotes a repository', () => {
    expect(primaryProjectAction({ productUrl: 'https://demo.example' }))
      .toEqual({ href: 'https://demo.example', label: 'Apri il progetto' });
    expect(primaryProjectAction({ storeUrl: 'https://store.example', repositoryUrl: 'https://github.com/a/b' }))
      .toEqual({ href: 'https://store.example', label: 'Vai allo store' });
    expect(primaryProjectAction({ caseStudyUrl: 'https://case.example', repositoryUrl: 'https://github.com/a/b' }))
      .toEqual({ href: 'https://case.example', label: 'Leggi il case study' });
    expect(primaryProjectAction({ repositoryUrl: 'https://github.com/a/b' })).toBeNull();
    expect(primaryProjectAction({})).toBeNull();
  });

  it('does not mutate or discard input fields', () => {
    const project = Object.freeze({
      title: 'Progetto "Città" — naïve',
      productUrl: 'https://demo.example',
      repositoryUrl: 'https://github.com/a/b',
    });
    expect(primaryProjectAction(project)).toEqual({ href: 'https://demo.example', label: 'Apri il progetto' });
    expect(project).toEqual({
      title: 'Progetto "Città" — naïve',
      productUrl: 'https://demo.example',
      repositoryUrl: 'https://github.com/a/b',
    });
  });
});
