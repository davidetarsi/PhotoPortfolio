import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { texts } from '../../config/texts.config.js';
import { formatText } from '../shared/formatText.js';
import { renderSkeletons, renderGrid, aspectRatio } from './PhotoGrid.js';

const photos = [
  {
    name: '01.jpg',
    gridUrl: 'https://example.com/g1.jpg',
    fullUrl: 'https://example.com/f1.jpg',
    width: 800,
    height: 600,
  },
  {
    name: '02.jpg',
    gridUrl: 'https://example.com/g2.jpg',
    fullUrl: 'https://example.com/f2.jpg',
    width: 600,
    height: 800,
  },
];

describe('aspectRatio', () => {
  it('formatta width/height validi come stringa CSS', () => {
    expect(aspectRatio(800, 600)).toBe('800 / 600');
  });

  it('fallback a 1/1 con dimensioni non valide', () => {
    expect(aspectRatio(undefined, undefined)).toBe('1 / 1');
    expect(aspectRatio(NaN, 600)).toBe('1 / 1');
    expect(aspectRatio(0, 600)).toBe('1 / 1');
    expect(aspectRatio(-4, 3)).toBe('1 / 1');
  });
});

describe('renderSkeletons', () => {
  let container;
  beforeEach(() => {
    container = document.createElement('div');
  });

  it('renders the requested number of skeletons', () => {
    renderSkeletons(container, 5);
    expect(container.querySelectorAll('.photo-grid__skeleton').length).toBe(5);
  });

  it('clears previous content before rendering', () => {
    container.innerHTML = '<p>old</p>';
    renderSkeletons(container, 3);
    expect(container.querySelector('p')).toBeNull();
  });

  it('renderizza esattamente count skeleton (fino a max 12)', () => {
    renderSkeletons(container, 6);
    expect(container.querySelectorAll('.photo-grid__skeleton').length).toBe(6);
    renderSkeletons(container, 20);
    expect(container.querySelectorAll('.photo-grid__skeleton').length).toBe(12);
  });

  it('imposta aspect-ratio inline su ogni skeleton', () => {
    renderSkeletons(container, 3);
    [...container.querySelectorAll('.photo-grid__skeleton')].forEach(div =>
      expect(div.style.aspectRatio).not.toBe(''),
    );
  });
});

describe('renderGrid', () => {
  let container;
  beforeEach(() => {
    container = document.createElement('div');
  });

  it('renders one figure per photo', () => {
    renderGrid(container, photos, () => {});
    expect(container.querySelectorAll('.photo-grid__item').length).toBe(2);
  });

  it('sets img src to gridUrl', () => {
    renderGrid(container, photos, () => {});
    const imgs = container.querySelectorAll('img');
    expect(imgs[0].src).toBe('https://example.com/g1.jpg');
    expect(imgs[1].src).toBe('https://example.com/g2.jpg');
  });

  it('sets loading="lazy" on all images', () => {
    renderGrid(container, photos, () => {});
    [...container.querySelectorAll('img')].forEach(img => expect(img.loading).toBe('lazy'));
  });

  it('imposta aspect-ratio inline da width/height della foto', () => {
    renderGrid(container, photos, () => {});
    const imgs = container.querySelectorAll('img');
    expect(imgs[0].style.aspectRatio).toBe('800 / 600');
    expect(imgs[1].style.aspectRatio).toBe('600 / 800');
  });

  it('calls onPhotoClick with the correct index on click', () => {
    const clicks = [];
    renderGrid(container, photos, i => clicks.push(i));
    container.querySelectorAll('.photo-grid__open')[1].click();
    expect(clicks).toEqual([1]);
  });

  it('opens each photo from a real button named after it', () => {
    renderGrid(container, photos, () => {});
    const figure = container.querySelector('.photo-grid__item');
    const button = figure.querySelector('button.photo-grid__open');
    expect(figure.hasAttribute('role')).toBe(false);
    expect(figure.hasAttribute('tabindex')).toBe(false);
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.getAttribute('aria-label')).toBe(formatText(texts.lightbox.openPhoto, { nome: '01.jpg' }));
  });

  it('leaves the image alt empty, since the button and the caption already name the photo', () => {
    renderGrid(container, photos, () => {});
    expect(container.querySelector('.photo-grid__open img').getAttribute('alt')).toBe('');
  });

  it('hands the button to onPhotoClick, so focus can come back to it', () => {
    const clicks = [];
    renderGrid(container, photos, (index, opener) => clicks.push([index, opener]));
    const button = container.querySelectorAll('.photo-grid__open')[1];
    button.click();
    expect(clicks).toEqual([[1, button]]);
  });

  it('keeps photo names as text in captions and accessible labels', () => {
    const name = '<img src=x onerror=alert(1)> & alba';
    renderGrid(container, [{ ...photos[0], name }], () => {});
    const figure = container.querySelector('.photo-grid__item');
    expect(figure.querySelector('.photo-grid__open').getAttribute('aria-label')).toBe(
      formatText(texts.lightbox.openPhoto, { nome: name }),
    );
    expect(figure.querySelector('figcaption').textContent).toBe(name);
    expect(figure.querySelector('figcaption img')).toBeNull();
  });

  it('clears previous content before rendering', () => {
    container.innerHTML = '<p>old</p>';
    renderGrid(container, photos, () => {});
    expect(container.querySelector('p')).toBeNull();
  });
});

describe('renderGrid hearts', () => {
  let container;
  let hearts;
  let listeners;
  const albumPhotos = photos.map(photo => ({ ...photo, album: 'sport' }));
  const heartOf = index =>
    container.querySelectorAll('.photo-grid__item')[index].querySelector('.photo-grid__heart');

  beforeEach(() => {
    container = document.createElement('div');
    document.body.replaceChildren(container);
    // Like the real client: isLiked changes once a heart is saved, then listeners hear it.
    const liked = new Set(['sport/02.jpg']);
    listeners = new Set();
    hearts = {
      isLiked: vi.fn((album, name) => liked.has(`${album}/${name}`)),
      toggle: vi.fn(async (album, name) => {
        const key = `${album}/${name}`;
        if (liked.has(key)) liked.delete(key);
        else liked.add(key);
        for (const listener of listeners) listener({ album, photo: name, liked: liked.has(key) });
        return liked.has(key);
      }),
      subscribe: vi.fn(listener => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }),
    };
  });

  it('has no heart when the site has hearts off', () => {
    renderGrid(container, albumPhotos, () => {});
    expect(container.querySelector('.photo-grid__heart')).toBeNull();
  });

  it('shows on every photo whether this browser gave it a heart', () => {
    renderGrid(container, albumPhotos, () => {}, { hearts });
    expect(heartOf(0).getAttribute('aria-pressed')).toBe('false');
    expect(heartOf(1).getAttribute('aria-pressed')).toBe('true');
    expect(heartOf(0).getAttribute('aria-label')).toBe(
      formatText(texts.lightbox.heartPhoto, { nome: '01.jpg' }),
    );
  });

  it('fills at once on a tap, without opening the photo', async () => {
    const onPhotoClick = vi.fn();
    renderGrid(container, albumPhotos, onPhotoClick, { hearts });
    heartOf(0).click();
    expect(heartOf(0).getAttribute('aria-pressed')).toBe('true');
    expect(hearts.toggle).toHaveBeenCalledWith('sport', '01.jpg');
    expect(onPhotoClick).not.toHaveBeenCalled();
  });

  it('goes back when the heart could not be saved', async () => {
    hearts.toggle = vi.fn(async () => false);
    renderGrid(container, albumPhotos, () => {}, { hearts });
    heartOf(0).click();
    await vi.waitFor(() => expect(heartOf(0).getAttribute('aria-pressed')).toBe('false'));
  });

  it('follows a heart given in the full-screen photo', async () => {
    renderGrid(container, albumPhotos, () => {}, { hearts });
    await hearts.toggle('sport', '01.jpg');
    expect(heartOf(0).getAttribute('aria-pressed')).toBe('true');
  });

  it('stops listening once the grid goes', () => {
    const stop = renderGrid(container, albumPhotos, () => {}, { hearts });
    stop();
    expect(listeners.size).toBe(0);
  });
});

describe('grid heart styles', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/photo-grid.css'), 'utf8');
  const rule = selector =>
    css.match(new RegExp(`${selector.replace(/[.[\]'=]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

  it('keeps the heart always in view in a corner of the photo, with a full tap target', () => {
    const heart = rule('.photo-grid__heart');
    expect(heart).toMatch(/position:\s*absolute/);
    expect(heart).toMatch(/right:/);
    expect(heart).toMatch(/bottom:/);
    expect(heart).toMatch(/min-width:\s*2\.75rem/);
    expect(heart).toMatch(/min-height:\s*2\.75rem/);
    expect(heart).not.toMatch(/opacity:\s*0\b/);
  });

  it('shows an outline before the heart and a filled heart after', () => {
    expect(rule('.photo-grid__heart svg')).toMatch(/fill:\s*none/);
    expect(rule(".photo-grid__heart[aria-pressed='true'] svg")).toMatch(/fill:\s*currentColor/);
  });
});
