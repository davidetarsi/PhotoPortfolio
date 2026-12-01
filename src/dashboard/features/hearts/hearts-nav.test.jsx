import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { texts } from '../../../../config/texts.config.js';
import { fakeWorker, makeQueryClient, Providers } from '../../test-utils.jsx';

// App.test.jsx covers the dashboard with hearts off, as the template ships it.
vi.mock('../../../../config/site.config.js', async importOriginal => {
  const actual = await importOriginal();
  return { siteConfig: { ...actual.siteConfig, hearts: true } };
});

const { routes } = await import('../../App.jsx');

describe('dashboard with hearts on', () => {
  it('has a Hearts section that opens the list', async () => {
    fakeWorker({
      'GET /api/admin/draft': { site: { name: 'D', bio: '', hero: null }, albums: [], hasDraft: false },
      'GET /api/admin/draft/status': { hasDraft: false, publishing: false, changes: [] },
      'GET /api/admin/hearts': { hearts: [] },
    });
    const router = createMemoryRouter(routes, { initialEntries: ['/hearts'] });
    render(
      <Providers client={makeQueryClient()}>
        <RouterProvider router={router} />
      </Providers>,
    );
    expect(await screen.findByRole('link', { name: texts.admin.common.navHearts })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: texts.admin.hearts.sectionTitle })).toBeTruthy();
  });
});
