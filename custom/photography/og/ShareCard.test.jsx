import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ShareCard, SHARE_ROUTE } from './ShareCard.jsx';
import { createAtlasFrame } from '../geo/projection.js';
import { tornOutline } from '../paper/torn.js';

afterEach(cleanup);

const geometry = {
  frame: createAtlasFrame([11.5, 42, 16, 45]),
  landPaths: [],
  coastPaths: [],
  gridPaths: [],
  gridLabels: [],
  isobates: [],
  depthBands: [],
  validWaterPaths: [],
  depthLabels: [{ x: 600, y: 500, depth: 20, text: '20 m' }],
  soundings: [{ x: 620, y: 520, depth: 31 }],
};
const site = { name: 'Davide Tarsi' };

describe('ShareCard', () => {
  it('frames the chart at 1200 × 630 with the title block, the big rose and the one-curve route', () => {
    const { container } = render(
      <ShareCard geometry={geometry} site={site} eyebrow="Foglio di rotta · Carta n. 01" />,
    );
    const card = container.querySelector('[data-share-card]');
    expect(card.style.width).toBe('1200px');
    expect(card.style.height).toBe('630px');
    // A still picture: never hidden like the page while it loads (photo-atlas.css).
    expect(card.hasAttribute('data-revealed')).toBe(true);
    expect(SHARE_ROUTE).toBe('M565,455 C745,440 605,50 895,34');
    expect(container.querySelector('[data-share-route]').getAttribute('d')).toBe(SHARE_ROUTE);
    // The route runs between two free islands, as on the chart.
    expect(container.querySelectorAll('[data-island][data-free]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-share-route-end]')).toHaveLength(0);
    expect(container.querySelector('.photo-atlas__grid-labels text')).toBeNull();
    expect(container.querySelector('.photo-atlas__compass-artwork')).not.toBeNull();
    const cartouche = container.querySelector('[data-share-cartouche]');
    expect(cartouche.textContent).toContain('Foglio di rotta · Carta n. 01');
    expect(cartouche.textContent).toContain('Davide Tarsi');
    // No bio: it changes from the dashboard, and the shared link shows it under the image.
    expect(cartouche.querySelector('.share-card__bio')).toBeNull();
    expect(cartouche.textContent).not.toContain('davidetarsi.com');
    expect(cartouche.querySelector('.share-card__url')).toBeNull();
    expect(cartouche.querySelector('.photo-atlas__paper').style.clipPath).toBe(tornOutline(311, 0.4));
  });

  it('shows no album, link, menu or depth: only the chart, the title block, the rose and the route', () => {
    const { container } = render(<ShareCard geometry={geometry} site={site} eyebrow="E" />);
    expect(container.querySelectorAll('a, button')).toHaveLength(0);
    expect(container.querySelector('[data-atlas-print]')).toBeNull();
    expect(container.querySelector('[data-share-card]').hasAttribute('data-no-depths')).toBe(true);
  });

  it('says it is ready only once the chart is drawn and the fonts are in', async () => {
    const { container, rerender } = render(<ShareCard geometry={null} site={site} eyebrow="E" fontsReady />);
    expect(container.querySelector('[data-share-ready]')).toBeNull();
    rerender(<ShareCard geometry={geometry} site={site} eyebrow="E" fontsReady={false} />);
    expect(container.querySelector('[data-share-ready]')).toBeNull();
    rerender(<ShareCard geometry={geometry} site={site} eyebrow="E" fontsReady />);
    expect(container.querySelector('[data-share-ready]')).not.toBeNull();
  });
});
