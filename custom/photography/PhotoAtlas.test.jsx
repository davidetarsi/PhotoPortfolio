import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PhotoAtlas } from './PhotoAtlas.jsx';

const roots = [];
const site = { name: 'Davide Tarsi', bio: 'Fotografo', heroUrl: '/hero.webp' };
const cards = [
  { slug: 'sport', title: 'Sport', description: 'Foto sportive', coverUrl: '/sport.webp' },
  { slug: 'around-the-world', title: 'Around the world', description: 'Viaggio', coverUrl: '/travel.webp' },
];

async function render(props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () => root.render(<PhotoAtlas site={site} cards={cards} albumsError={null} {...props} />));
  return container;
}

beforeEach(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('PhotoAtlas', () => {
  it('shows a real image and both existing albums as links', async () => {
    const el = await render();
    expect(el.querySelector('img')?.getAttribute('src')).toBe('/hero.webp');
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Fotografia in evidenza dal portfolio di Davide Tarsi');
    expect([...el.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/sport', '/around-the-world']);
    expect(el.querySelector('svg[aria-hidden="true"][focusable="false"]')).not.toBeNull();
  });

  it('uses a cover only when the configured hero is missing', async () => {
    const el = await render({ site: { ...site, heroUrl: null } });
    expect(el.querySelector('img')?.getAttribute('src')).toBe('/sport.webp');
  });

  it('never renders a broken image or invented album', async () => {
    const el = await render({ site: { ...site, heroUrl: null }, cards: [] });
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('Le serie fotografiche non sono ancora disponibili.');
  });

  it('shows a loading failure without hiding identity', async () => {
    const el = await render({ cards: null, albumsError: 'NETWORK' });
    expect(el.textContent).toContain('Davide Tarsi');
    expect(el.textContent).toContain('Impossibile caricare le serie fotografiche.');
  });

  it('keeps every album reachable when the map has more than three', async () => {
    const four = [...cards, { ...cards[0], slug: 'third', title: 'Third' }, { ...cards[1], slug: 'fourth', title: 'Fourth' }];
    const el = await render({ cards: four });
    expect([...el.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/sport', '/around-the-world', '/third', '/fourth']);
  });
});
