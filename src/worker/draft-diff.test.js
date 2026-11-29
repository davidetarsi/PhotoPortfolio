// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { diffDraft } from './draft-diff.js';

const site = { name: 'Davide', bio: '', hero: null, links: [] };
const album = (slug, extra = {}) => ({ slug, title: slug, description: '', coverName: null, ...extra });
const photo = name => ({ name, width: 4, height: 3 });
const state = (albums, manifests = {}, s = site, categories = undefined) => ({
  site: s,
  albums,
  ...(categories ? { categories } : {}),
  manifests: new Map(Object.entries(manifests)),
});
const cat = (slug, extra = {}) => ({ slug, title: slug, marker: 1, ...extra });

describe('diffDraft', () => {
  it('no changes when the draft equals the published site', () => {
    const pub = state([album('notte')], { notte: [photo('a.webp')] });
    expect(diffDraft(pub, state([album('notte')], { notte: [photo('a.webp')] }))).toEqual([]);
  });

  it('reports site, added, changed and removed albums', () => {
    const pub = state([album('notte'), album('sport')], { notte: [], sport: [] });
    const eff = state(
      [album('notte', { title: 'Notte in montagna' }), album('viaggio')],
      { notte: [], viaggio: [] },
      { ...site, bio: 'Nuova bio' },
    );
    expect(diffDraft(pub, eff)).toEqual([
      { type: 'site' },
      { type: 'album-changed', slug: 'notte', title: 'Notte in montagna' },
      { type: 'album-added', slug: 'viaggio', title: 'viaggio' },
      { type: 'album-removed', slug: 'sport', title: 'sport' },
    ]);
  });

  it('counts photos added and removed, and notices a new order', () => {
    const pub = state([album('notte')], { notte: [photo('a.webp'), photo('b.webp'), photo('c.webp')] });
    const eff = state([album('notte')], {
      notte: [photo('c.webp'), photo('a.webp'), photo('d.webp'), photo('e.webp')],
    });
    expect(diffDraft(pub, eff)).toEqual([
      { type: 'photos-added', slug: 'notte', title: 'notte', count: 2 },
      { type: 'photos-removed', slug: 'notte', title: 'notte', count: 1 },
      { type: 'photos-reordered', slug: 'notte', title: 'notte' },
    ]);
  });

  it('notices albums put in a new order, ignoring added and removed ones', () => {
    const pub = state([album('a'), album('b'), album('c')], { a: [], b: [], c: [] });
    expect(diffDraft(pub, state([album('b'), album('a'), album('c')], { a: [], b: [], c: [] }))).toEqual([
      { type: 'albums-reordered' },
    ]);
    expect(diffDraft(pub, state([album('a'), album('c')], { a: [], c: [] }))).toEqual([
      { type: 'album-removed', slug: 'b', title: 'b' },
    ]);
  });

  it('the order of the keys of an object is not a change', () => {
    const pub = state([album('notte')], { notte: [photo('a.webp')] });
    const reordered = { links: [], hero: null, bio: '', name: 'Davide' };
    const eff = state(
      [{ coverName: null, description: '', title: 'notte', slug: 'notte' }],
      { notte: [{ height: 3, width: 4, name: 'a.webp' }] },
      reordered,
    );
    expect(diffDraft(pub, eff)).toEqual([]);
  });

  it('a first installation: nothing published yet', () => {
    const pub = { site: null, albums: [], manifests: new Map() };
    const eff = state([album('notte')], { notte: [photo('a.webp')] });
    expect(diffDraft(pub, eff)).toEqual([
      { type: 'site' },
      { type: 'album-added', slug: 'notte', title: 'notte' },
      { type: 'photos-added', slug: 'notte', title: 'notte', count: 1 },
    ]);
  });

  it('names each album change by the album title', () => {
    const pub = state([album('calcio', { title: 'Calcio' }), album('vecchio', { title: 'Album vecchio' })], {
      calcio: [photo('a.webp')],
    });
    const eff = state([album('calcio', { title: 'Calcio a 5' }), album('islanda', { title: 'Islanda' })], {
      calcio: [photo('a.webp'), photo('b.webp')],
    });
    expect(diffDraft(pub, eff)).toEqual([
      { type: 'album-changed', slug: 'calcio', title: 'Calcio a 5' },
      { type: 'photos-added', slug: 'calcio', title: 'Calcio a 5', count: 1 },
      { type: 'album-added', slug: 'islanda', title: 'Islanda' },
      { type: 'album-removed', slug: 'vecchio', title: 'Album vecchio' },
    ]);
  });

  it('reports categories added, removed and renamed', () => {
    const pub = state([], {}, site, [cat('sport'), cat('eventi', { marker: 2 })]);
    const eff = state([], {}, site, [cat('sport', { title: 'Sport e mare' }), cat('viaggi', { marker: 3 })]);
    expect(diffDraft(pub, eff)).toEqual([
      { type: 'category-renamed', slug: 'sport', from: 'sport', title: 'Sport e mare' },
      { type: 'category-added', slug: 'viaggi', title: 'viaggi' },
      { type: 'category-removed', slug: 'eventi', title: 'eventi' },
    ]);
  });

  it('reports a new marker apart from a new title', () => {
    const pub = state([], {}, site, [cat('sport'), cat('viaggi', { marker: 3 })]);
    const eff = state([], {}, site, [
      cat('sport', { marker: 3 }),
      cat('viaggi', { marker: 1, title: 'Viaggi lontani' }),
    ]);
    expect(diffDraft(pub, eff)).toEqual([
      { type: 'category-marker-changed', slug: 'sport', title: 'sport' },
      { type: 'category-renamed', slug: 'viaggi', from: 'viaggi', title: 'Viaggi lontani' },
      { type: 'category-marker-changed', slug: 'viaggi', title: 'Viaggi lontani' },
    ]);
  });

  it('notices categories put in a new order, and nothing else', () => {
    const pub = state([], {}, site, [cat('sport'), cat('viaggi', { marker: 2 })]);
    const eff = state([], {}, site, [cat('viaggi', { marker: 2 }), cat('sport')]);
    expect(diffDraft(pub, eff)).toEqual([{ type: 'categories-reordered' }]);
  });

  it('missing categories on either side mean none', () => {
    expect(diffDraft(state([]), state([], {}, site, []))).toEqual([]);
  });
});
