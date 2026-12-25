import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { texts } from '../../config/texts.config.js';
import { formatText } from '../shared/formatText.js';
import { routes } from './App.jsx';
import { describeChange, describeProblem } from './features/publish/PublishBar.jsx';
import { fakeWorker, installDialogPolyfill, makeQueryClient, Providers } from './test-utils.jsx';

vi.mock('./lib/custom-dashboard.js', async () => {
  // Hoisted above the imports: React is loaded here.
  const { createElement } = await import('react');
  return {
    customDashboard: {
      default: {
        mainLabel: 'Photos',
        areas: [
          {
            id: 'recipes',
            label: 'Recipes',
            collection: 'recipes',
            sections: [
              { path: '/recipes', label: 'All recipes', icon: 'M4 4h7' },
              { path: '/recipes/courses', label: 'Courses', icon: 'M5 5h7' },
            ],
            routes: [
              { path: 'recipes', element: createElement('h1', null, 'Recipes screen') },
              { path: 'recipes/courses', element: createElement('h1', null, 'Courses screen') },
            ],
            sitePanel: createElement('p', null, 'Recipes panel'),
            describeChange: ({ type, title }) => (type === 'recipe-added' ? `New recipe: ${title}` : null),
          },
        ],
      },
    },
  };
});

beforeAll(installDialogPolyfill);

const t = texts.admin;
const ANSWERS = {
  'GET /api/admin/draft': { site: { name: 'D', bio: '', hero: null }, albums: [], hasDraft: true },
  'GET /api/admin/draft/status': { hasDraft: true, publishing: false, changes: [{ type: 'site' }] },
};
function open(path) {
  fakeWorker(ANSWERS);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Providers client={makeQueryClient()}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}
const areas = () => screen.getByRole('navigation', { name: t.common.areasLabel });
const chosen = () => areas().querySelector('[aria-current]').textContent;
const sections = () =>
  [...screen.getByRole('navigation', { name: t.common.navLabel }).querySelectorAll('a')].map(
    a => a.textContent,
  );

describe('the areas of a fork', () => {
  it('switches part: its sections take the place of the albums’, the shared ones stay', async () => {
    open('/');
    expect(chosen()).toBe('Photos');
    expect(sections()).toContain(t.common.navAlbums);
    fireEvent.click(within(areas()).getByRole('link', { name: 'Recipes' }));
    expect(await screen.findByRole('heading', { name: 'Recipes screen' })).toBeTruthy();
    expect(chosen()).toBe('Recipes');
    expect(sections().slice(0, 3)).toEqual(['All recipes', 'Courses', t.common.navSite]);
    expect(sections()).not.toContain(t.common.navAlbums);
    fireEvent.click(within(areas()).getByRole('link', { name: 'Photos' }));
    expect(chosen()).toBe('Photos');
  });

  it('keeps the part chosen on the shared sections, and shows the area’s panel in Site', async () => {
    open('/recipes/courses');
    expect(chosen()).toBe('Recipes');
    fireEvent.click(screen.getByRole('link', { name: t.common.navSite }));
    expect(await screen.findByText('Recipes panel')).toBeTruthy();
    expect(chosen()).toBe('Recipes');
    expect(sections()).toContain('Courses');
  });

  it('offers the preview only where the area has one', async () => {
    open('/recipes');
    expect(await screen.findByRole('button', { name: t.publish.publish })).toBeTruthy();
    expect(screen.queryByRole('link', { name: t.publish.preview })).toBeNull();
    fireEvent.click(within(areas()).getByRole('link', { name: 'Photos' }));
    expect((await screen.findByRole('link', { name: t.publish.preview })).getAttribute('href')).toBe(
      '/?preview=1',
    );
  });
});

describe('what a collection would publish', () => {
  it('uses the area’s words, else says what changed anyway', () => {
    const change = { collection: 'recipes', type: 'recipe-added', title: 'Soup' };
    expect(describeChange(change)).toBe('New recipe: Soup');
    expect(describeChange({ collection: 'recipes', type: 'changed' })).toBe(
      formatText(t.publish.changeCollection, { name: 'Recipes' }),
    );
    expect(describeChange({ collection: 'unknown', type: 'changed' })).toContain('unknown');
  });

  it('names the photo missing, or the reason a document is refused', () => {
    expect(
      describeProblem({ collection: 'recipes', slug: 'soup', name: 'a.webp', reason: 'PHOTO_MISSING' }),
    ).toBe(formatText(t.publish.problemPhotoMissing, { album: 'soup', name: 'a.webp' }));
    expect(
      describeProblem({ collection: 'recipes', reason: 'DOCUMENT_INVALID', message: 'items: no' }),
    ).toContain('items: no');
  });
});
