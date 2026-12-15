import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { texts } from '../../../../config/texts.config.js';
import { siteConfig } from '../../../../config/site.config.js';
import { formatText } from '../../../shared/formatText.js';
import { photoSrc } from '../../api/photos.js';
import { HeartsScreen } from './HeartsScreen.jsx';
import { fakeWorker, makeQueryClient, Providers } from '../../test-utils.jsx';

const t = texts.admin.hearts;
const renderScreen = () =>
  render(
    <Providers client={makeQueryClient()}>
      <HeartsScreen />
    </Providers>,
  );

const HEARTS = [
  { album: 'sport', albumTitle: 'Sport', photo: 'a.webp', count: 3, lastLikedAt: Date.UTC(2026, 10, 30) },
  { album: 'viaggi', albumTitle: 'Viaggi', photo: 'v.webp', count: 1, lastLikedAt: Date.UTC(2026, 10, 2) },
];

describe('HeartsScreen', () => {
  it('shows a loading state while the hearts are on the way', () => {
    fakeWorker({ 'GET /api/admin/hearts': () => new Promise(() => {}) });
    renderScreen();
    expect(screen.getByRole('status').textContent).toBe(t.loading);
  });

  it('says when there are no hearts yet', async () => {
    fakeWorker({ 'GET /api/admin/hearts': { hearts: [] } });
    renderScreen();
    expect(await screen.findByText(t.empty)).toBeTruthy();
  });

  it('shows a load error distinct from an empty list', async () => {
    fakeWorker({ 'GET /api/admin/hearts': { status: 503, body: { error: 'STORAGE_UNAVAILABLE' } } });
    renderScreen();
    expect((await screen.findByRole('alert')).textContent).toBe(t.loadError);
  });

  it('lists each photo in the order received, with album, hearts and the last one', async () => {
    fakeWorker({ 'GET /api/admin/hearts': { hearts: HEARTS } });
    renderScreen();
    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('img').getAttribute('src')).toBe(photoSrc('sport', 'a.webp'));
    expect(rows[0].textContent).toContain('Sport');
    expect(rows[0].textContent).toContain(formatText(t.count, { n: 3 }));
    expect(rows[1].textContent).toContain(t.countOne);
    const date = new Date(HEARTS[0].lastLikedAt).toLocaleDateString(siteConfig.language ?? 'it-IT');
    expect(rows[0].textContent).toContain(date);
  });

  it('shows the time of the last heart too, not only its day (Davide, 15/12/2026)', async () => {
    const at = Date.UTC(2026, 11, 15, 13, 7);
    fakeWorker({ 'GET /api/admin/hearts': { hearts: [{ ...HEARTS[0], lastLikedAt: at }] } });
    renderScreen();
    const [row] = await screen.findAllByRole('listitem');
    const language = siteConfig.language ?? 'it-IT';
    const day = new Date(at).toLocaleDateString(language);
    const time = new Date(at).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });
    expect(row.querySelector('time').textContent).toBe(formatText(t.lastLiked, { data: `${day} ${time}` }));
  });

  it('shows the count without a date when the date is missing', async () => {
    fakeWorker({ 'GET /api/admin/hearts': { hearts: [{ ...HEARTS[0], lastLikedAt: null }] } });
    renderScreen();
    const [row] = await screen.findAllByRole('listitem');
    expect(row.textContent).toContain(formatText(t.count, { n: 3 }));
    expect(row.querySelector('time')).toBeNull();
  });
});
