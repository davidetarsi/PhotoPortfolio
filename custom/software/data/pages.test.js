// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { softwarePages } from './pages.js';
import { software } from './collection.js';
import { makeSoftwareFixture } from '../../../scripts/qa/software-fixtures.js';

describe('softwarePages', () => {
  it('gives the board and every project their page', () => {
    const { doc } = makeSoftwareFixture({ count: 6 });
    const pages = softwarePages(doc);
    expect(pages.map(({ path }) => path)).toEqual([
      '/software',
      ...doc.projects.map(({ slug }) => `/software/${slug}`),
    ]);
    expect(pages[0]).toEqual({
      path: '/software',
      title: 'Software',
      description: doc.tagline,
      photo: null,
    });
    expect(pages[1]).toEqual({
      path: '/software/valigia',
      title: 'Valigia',
      description: 'Le tue cose tra case e viaggi, senza dimenticare niente.',
      photo: { slug: 'valigia', name: 'insieme.webp' },
    });
    expect(pages[6].photo).toBeNull();
  });

  it('has the board alone with nothing published', () => {
    expect(softwarePages(software.empty)).toEqual([
      { path: '/software', title: 'Software', description: '', photo: null },
    ]);
  });
});
