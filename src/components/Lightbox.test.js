import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createLightbox } from './Lightbox.js';
import { texts } from '../../config/texts.config.js';

const photos = [
  { name: '01.jpg', gridUrl: 'g1', fullUrl: 'https://example.com/f1.jpg' },
  { name: '02.jpg', gridUrl: 'g2', fullUrl: 'https://example.com/f2.jpg' },
  { name: '03.jpg', gridUrl: 'g3', fullUrl: 'https://example.com/f3.jpg' },
];

describe('createLightbox', () => {
  let lb;
  beforeEach(() => {
    document.body.innerHTML = '';
    lb = createLightbox(photos);
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('photo fading in whole', () => {
    const img = () => document.querySelector('.lightbox__img');
    const load = async () => {
      img().dispatchEvent(new Event('load'));
      await Promise.resolve();
      await Promise.resolve();
    };

    it('hides the photo until it is loaded, then shows it', async () => {
      lb.open(0);
      expect(img().hasAttribute('data-loading')).toBe(true);
      await load();
      expect(img().hasAttribute('data-loading')).toBe(false);
    });

    it('keeps the next photo hidden when the previous one finishes loading late', async () => {
      lb.open(0);
      document.querySelector('.lightbox__next').click();
      expect(img().getAttribute('src')).toBe('https://example.com/f2.jpg');
      // The load of f1 arrives after the switch: the element now holds f2, still on its way.
      Object.defineProperty(img(), 'currentSrc', { configurable: true, value: 'https://example.com/f1.jpg' });
      await load();
      expect(img().hasAttribute('data-loading')).toBe(true);
    });

    it('clears the mark when it closes', () => {
      lb.open(0);
      lb.close();
      expect(img().hasAttribute('data-loading')).toBe(false);
    });
  });

  it('appends a .lightbox element to body', () => {
    expect(document.querySelector('.lightbox')).not.toBeNull();
  });

  it('monta nel contenitore opzionale invece che sotto il top-layer', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const contained = createLightbox(photos, { container: host });

    contained.open(0);
    expect(host.querySelector('.lightbox--open')).not.toBeNull();
    contained.close();
    contained.destroy();

    expect(host.querySelector('.lightbox')).toBeNull();
    host.remove();
  });

  it('Escape chiude la foto senza propagare al dialogo album', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const contained = createLightbox(photos, { container: host });
    const parentEscape = vi.fn();
    host.addEventListener('keydown', parentEscape);
    contained.open(0);

    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    host.querySelector('.lightbox').dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(parentEscape).not.toHaveBeenCalled();
    expect(host.querySelector('.lightbox--open')).toBeNull();
    contained.destroy();
    host.remove();
  });

  it('is hidden by default (aria-hidden=true, no open class)', () => {
    const el = document.querySelector('.lightbox');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.classList.contains('lightbox--open')).toBe(false);
  });

  it('open() adds lightbox--open class and sets aria-hidden=false', () => {
    lb.open(0);
    const el = document.querySelector('.lightbox');
    expect(el.classList.contains('lightbox--open')).toBe(true);
    expect(el.getAttribute('aria-hidden')).toBe('false');
  });

  it('open(index) loads fullUrl of the given photo into the img', () => {
    lb.open(1);
    expect(document.querySelector('.lightbox__img').src).toBe('https://example.com/f2.jpg');
  });

  it('destroy() chiude e rimuove il nodo .lightbox dal body', () => {
    lb.open(0);
    lb.destroy();
    expect(document.querySelector('.lightbox')).toBeNull();
  });

  it('close() removes lightbox--open and sets aria-hidden=true', () => {
    lb.open(0);
    lb.close();
    const el = document.querySelector('.lightbox');
    expect(el.classList.contains('lightbox--open')).toBe(false);
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('clicking the close button closes the lightbox', () => {
    lb.open(0);
    document.querySelector('.lightbox__close').click();
    expect(document.querySelector('.lightbox').classList.contains('lightbox--open')).toBe(false);
  });

  it('clicking the prev button goes to the previous photo', () => {
    lb.open(1);
    document.querySelector('.lightbox__prev').click();
    expect(document.querySelector('.lightbox__img').src).toBe('https://example.com/f1.jpg');
  });

  it('clicking the next button advances to the next photo', () => {
    lb.open(0);
    document.querySelector('.lightbox__next').click();
    expect(document.querySelector('.lightbox__img').src).toBe('https://example.com/f2.jpg');
  });

  it('Escape key closes the lightbox', () => {
    lb.open(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.lightbox').classList.contains('lightbox--open')).toBe(false);
  });

  it('ArrowRight advances to the next photo', () => {
    lb.open(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.querySelector('.lightbox__img').src).toBe('https://example.com/f2.jpg');
  });

  it('ArrowLeft goes to the previous photo', () => {
    lb.open(1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(document.querySelector('.lightbox__img').src).toBe('https://example.com/f1.jpg');
  });

  it('ArrowRight wraps from the last photo to the first', () => {
    lb.open(2);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.querySelector('.lightbox__img').src).toBe('https://example.com/f1.jpg');
  });

  it('clicking the lightbox backdrop closes the lightbox', () => {
    lb.open(0);
    const el = document.querySelector('.lightbox');
    el.click();
    expect(el.classList.contains('lightbox--open')).toBe(false);
  });

  it.each([
    ['Escape', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))],
    ['close button', () => document.querySelector('.lightbox__close').click()],
    ['backdrop', () => document.querySelector('.lightbox').click()],
    ['destroy', () => lb.destroy()],
  ])('calls onClose once when %s closes an open lightbox', (_, close) => {
    const onClose = vi.fn();
    lb.destroy();
    lb = createLightbox(photos, { onClose });
    lb.open(1);

    close();
    lb.close();

    expect(onClose).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledWith(1);
  });

  it('does not call onClose when the lightbox is already closed', () => {
    const onClose = vi.fn();
    lb.destroy();
    lb = createLightbox(photos, { onClose });

    lb.close();
    lb.destroy();

    expect(onClose).not.toHaveBeenCalled();
  });

  it('removes the document keyboard handler on destroy', () => {
    const onClose = vi.fn();
    lb.destroy();
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    lb = createLightbox(photos, { onClose });
    const keydown = add.mock.calls.find(([type]) => type === 'keydown')[1];
    lb.open(0);
    lb.destroy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledWith('keydown', keydown);
    expect(document.querySelector('.lightbox')).toBeNull();
    add.mockRestore();
    remove.mockRestore();
  });
});

describe('createLightbox caption', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('shows where the photo is in the album, without its file name', () => {
    const lb = createLightbox(photos);
    lb.open(1);
    expect(document.querySelector('.lightbox__caption').textContent).toBe('2/3');
    expect(document.querySelector('.lightbox__img').alt).toBe('02.jpg');
    lb.destroy();
  });
});

describe('createLightbox hearts', () => {
  const albumPhotos = photos.map(photo => ({ ...photo, album: 'sport' }));
  let lb;
  let hearts;
  const heart = () => document.querySelector('.lightbox__heart');
  const deferred = () => {
    let resolve;
    const promise = new Promise(r => (resolve = r));
    return { promise, resolve };
  };

  beforeEach(() => {
    document.body.innerHTML = '';
    // Like the real client: isLiked changes only once a heart is saved.
    const liked = new Set(['sport/02.jpg']);
    hearts = {
      isLiked: vi.fn((album, name) => liked.has(`${album}/${name}`)),
      toggle: vi.fn(async (album, name) => {
        const key = `${album}/${name}`;
        if (liked.has(key)) liked.delete(key);
        else liked.add(key);
        return liked.has(key);
      }),
    };
  });
  afterEach(() => {
    lb?.destroy();
    document.body.innerHTML = '';
  });

  it('has no heart when the site has hearts off', () => {
    lb = createLightbox(albumPhotos);
    lb.open(0);
    expect(heart()).toBeNull();
  });

  it('shows whether this browser already gave the photo a heart', () => {
    lb = createLightbox(albumPhotos, { hearts });
    lb.open(1);
    expect(heart().getAttribute('aria-pressed')).toBe('true');
    expect(heart().getAttribute('aria-label')).toBe(texts.lightbox.heart);
    lb.close();
    lb.open(0);
    expect(heart().getAttribute('aria-pressed')).toBe('false');
  });

  it('fills at once on a tap, and sends album and photo', async () => {
    const answer = deferred();
    const save = hearts.toggle;
    hearts.toggle = vi.fn((...args) => answer.promise.then(() => save(...args)));
    lb = createLightbox(albumPhotos, { hearts });
    lb.open(0);
    heart().click();
    expect(heart().getAttribute('aria-pressed')).toBe('true');
    expect(hearts.toggle).toHaveBeenCalledWith('sport', '01.jpg');
    answer.resolve();
    await vi.waitFor(() => expect(hearts.isLiked('sport', '01.jpg')).toBe(true));
    await Promise.resolve();
    expect(heart().getAttribute('aria-pressed')).toBe('true');
  });

  it('goes back when the heart could not be saved', async () => {
    hearts.toggle = vi.fn(async () => false);
    lb = createLightbox(albumPhotos, { hearts });
    lb.open(0);
    heart().click();
    await vi.waitFor(() => expect(heart().getAttribute('aria-pressed')).toBe('false'));
  });

  it('can be tapped again after a heart client that throws at once', async () => {
    hearts.toggle = vi.fn(() => {
      throw new Error('broken client');
    });
    lb = createLightbox(albumPhotos, { hearts });
    lb.open(0);
    heart().click();
    await vi.waitFor(() => expect(heart().getAttribute('aria-pressed')).toBe('false'));
    heart().click();
    expect(hearts.toggle).toHaveBeenCalledTimes(2);
  });

  it('does not let a late answer change the heart of the next photo', async () => {
    const answer = deferred();
    hearts.toggle = vi.fn(() => answer.promise);
    lb = createLightbox(albumPhotos, { hearts });
    lb.open(0);
    heart().click();
    document.querySelector('.lightbox__next').click();
    expect(heart().getAttribute('aria-pressed')).toBe('true');
    answer.resolve(false);
    await answer.promise;
    await Promise.resolve();
    expect(heart().getAttribute('aria-pressed')).toBe('true');
  });

  it('follows the photo when moving to the next one', () => {
    lb = createLightbox(albumPhotos, { hearts });
    lb.open(0);
    document.querySelector('.lightbox__next').click();
    expect(heart().getAttribute('aria-pressed')).toBe('true');
  });

  it('neither closes the viewer nor changes photo', () => {
    lb = createLightbox(albumPhotos, { hearts });
    lb.open(0);
    heart().click();
    expect(document.querySelector('.lightbox--open')).not.toBeNull();
    expect(document.querySelector('.lightbox__caption').textContent).toBe('1/3');
  });

  it('is part of the Tab loop', () => {
    lb = createLightbox(albumPhotos, { hearts });
    lb.open(0);
    const buttons = [...document.querySelectorAll('.lightbox button')];
    expect(buttons.at(-1)).toBe(heart());
    heart().focus();
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.querySelector('.lightbox').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(document.querySelector('.lightbox__close'));
  });
});

describe('lightbox styles', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/lightbox.css'), 'utf8');
  const rule = selector => css.match(new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

  it('keeps a long caption clear of the heart, cut short instead of running under it', () => {
    const caption = rule('.lightbox__caption');
    expect(caption).toMatch(/max-width:\s*calc\(100% - 2 \* \(2\.75rem \+ 2 \* var\(--space-md\)\)\)/);
    expect(caption).toMatch(/overflow:\s*hidden/);
    expect(caption).toMatch(/text-overflow:\s*ellipsis/);
  });
});
