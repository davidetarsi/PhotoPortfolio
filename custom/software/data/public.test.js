import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSoftwareFixture } from '../../../scripts/qa/software-fixtures.js';

const api = vi.hoisted(() => ({
  fetchSite: vi.fn(),
  fetchConfig: vi.fn(),
  fetchCollection: vi.fn(),
  collectionPhotoUrl: vi.fn((base, collection, slug, name) => `${base}/${collection}/${slug}/${name}`),
}));
vi.mock('/src/api/index.js', () => ({
  ...api,
  resolveSiteContent: response => (response.ok ? response.data : { name: 'Davide Tarsi', links: [] }),
  siteConfig: { r2PublicUrl: 'https://build.example' },
  linkKind: url => (new URL(url).hostname === 'github.com' ? 'github' : null),
}));

const { featuredProjects, kicker, languageColor, loadSoftware, projectPhotoUrl } =
  await import('./public.js');
const { software } = await import('./collection.js');
const fixture = options => makeSoftwareFixture(options).doc;

beforeEach(() => {
  api.fetchSite.mockResolvedValue({ ok: true, data: { name: 'Sito', links: [] } });
  api.fetchConfig.mockResolvedValue({ ok: true, data: { r2PublicUrl: 'https://photos.test' } });
  api.fetchCollection.mockResolvedValue({ ok: true, data: fixture() });
});

describe('loadSoftware', () => {
  it('reads the site and the published projects', async () => {
    const data = await loadSoftware();
    expect(data.site.name).toBe('Sito');
    expect(data.r2PublicUrl).toBe('https://photos.test');
    expect(data.projects).toEqual({ ok: true, doc: fixture() });
    expect(api.fetchCollection).toHaveBeenCalledWith('software', software.validate);
  });

  it('reads nothing published yet as the empty document', async () => {
    api.fetchCollection.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    expect((await loadSoftware()).projects).toEqual({ ok: true, doc: software.empty });
  });

  it('tells an error apart, and never rejects', async () => {
    api.fetchCollection.mockResolvedValue({ ok: false, error: 'MALFORMED' });
    expect((await loadSoftware()).projects).toEqual({ ok: false, error: 'MALFORMED' });
    api.fetchCollection.mockRejectedValue(new TypeError('offline'));
    api.fetchSite.mockRejectedValue(new TypeError('offline'));
    api.fetchConfig.mockRejectedValue(new TypeError('offline'));
    const data = await loadSoftware();
    expect(data.projects).toEqual({ ok: false, error: 'NETWORK' });
    expect(data.site.name).toBe('Davide Tarsi');
  });
});

describe('featuredProjects', () => {
  it('gives at most three, in the order of the list', () => {
    expect(featuredProjects(fixture()).map(({ slug }) => slug)).toEqual(['valigia', 'onda', 'modello']);
    expect(featuredProjects(fixture({ count: 4, featured: 1 }))).toHaveLength(1);
    expect(featuredProjects(fixture({ count: 0 }))).toEqual([]);
    const crowded = { projects: Array.from({ length: 5 }, (_, i) => ({ slug: `p${i}`, featured: true })) };
    expect(featuredProjects(crowded)).toHaveLength(3);
  });
});

describe('kicker', () => {
  const categories = [{ slug: 'app', title: 'App' }];
  const project = (category, repository) => ({ category, links: { repository, store: null, product: null } });
  it.each([
    ['app', 'https://github.com/a/b', 'App · Open source'],
    ['app', null, 'App'],
    [null, 'https://github.com/a/b', 'Open source'],
    [null, null, ''],
    ['app', 'https://gitlab.example/a/b', 'App'],
  ])('%s, %s → "%s"', (category, repository, text) =>
    expect(kicker(project(category, repository), categories)).toBe(text),
  );
});

describe('languageColor', () => {
  it("knows GitHub's colours, whatever the case", () => {
    expect(languageColor('Dart')).toBe('#00b4ab');
    expect(languageColor('javascript')).toBe('#f1e05a');
    expect(languageColor(' Python ')).toBe('#3572a5');
    expect(languageColor('Elm')).toBeNull();
    expect(languageColor('constructor')).toBeNull();
    expect(languageColor('')).toBeNull();
  });
});

it('gives the address of a photo of a project', () => {
  expect(projectPhotoUrl('https://photos.test', 'onda', 'a.webp')).toBe(
    'https://photos.test/software/onda/a.webp',
  );
});
