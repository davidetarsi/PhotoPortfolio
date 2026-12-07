/**
 * Creates a lightbox component for fullscreen photo viewing.
 * Handles keyboard navigation (Tab focus trap, Escape to close, arrows to navigate),
 * touch swipe gestures, and click-outside-to-close.
 */
import '../styles/lightbox.css';
import { html } from '../shared/html.js';
import { texts } from '../../config/texts.config.js';
import { HEART_PATH } from './hearts.js';

/**
 * Instantiates a lightbox with photo array.
 * @param {Array} photos - Array of photo objects with fullUrl, name and, for hearts, album.
 * @param {{onClose?: Function, container?: HTMLElement, hearts?: {isLiked: Function, toggle: Function}|null}} [options]
 *   hearts: when given, a heart button the visitor taps to give or take away a heart.
 * @returns {object} Object with open(index, triggerEl), close(), and destroy() methods.
 */
export function createLightbox(photos, { onClose, container = document.body, hearts = null } = {}) {
  const el = document.createElement('div');
  el.className = 'lightbox';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', texts.lightbox.label);
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = html`
    <button class="lightbox__close" aria-label="${texts.lightbox.close}">×</button>
    <button class="lightbox__prev" aria-label="${texts.lightbox.previous}">‹</button>
    <img class="lightbox__img" src="" alt="">
    <button class="lightbox__next" aria-label="${texts.lightbox.next}">›</button>
    <div class="lightbox__caption"></div>
  `;
  if (hearts) {
    el.insertAdjacentHTML(
      'beforeend',
      html`<button class="lightbox__heart" type="button" aria-pressed="false" aria-label="${texts.lightbox.heart}">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
          <path d="${HEART_PATH}" />
        </svg>
      </button>`,
    );
  }
  container.appendChild(el);

  let current = 0;
  let _triggerEl = null;
  const imgEl = el.querySelector('.lightbox__img');
  const capEl = el.querySelector('.lightbox__caption');
  const closeBtn = el.querySelector('.lightbox__close');
  const prevBtn = el.querySelector('.lightbox__prev');
  const nextBtn = el.querySelector('.lightbox__next');
  const heartBtn = el.querySelector('.lightbox__heart');
  // The state each photo shows while its answer is on the way; filled in on the first tap.
  const pending = new Map();

  function showHeart() {
    if (!heartBtn) return;
    const photo = photos[current];
    const liked = pending.has(current) ? pending.get(current) : hearts.isLiked(photo.album, photo.name);
    heartBtn.setAttribute('aria-pressed', String(liked));
  }

  // The photo stays hidden (data-loading) until it is loaded and decoded, then fades in whole
  // (lightbox.css): never painted in strips. Only the photo asked last may clear the mark.
  let loadingSrc = '';
  function showLoaded() {
    imgEl.removeAttribute('data-loading');
    loadingSrc = '';
  }
  imgEl.addEventListener('load', () => {
    const expected = loadingSrc;
    if (!expected || (imgEl.currentSrc || imgEl.src) !== expected) return;
    const decoded = typeof imgEl.decode === 'function' ? imgEl.decode() : Promise.resolve();
    decoded
      .catch(() => {})
      .then(() => {
        if (loadingSrc === expected) showLoaded();
      });
  });

  function update() {
    loadingSrc = photos[current].fullUrl;
    imgEl.setAttribute('data-loading', '');
    imgEl.src = photos[current].fullUrl;
    // Already in the cache: no fade.
    if (imgEl.complete && imgEl.naturalWidth > 0) showLoaded();
    imgEl.alt = photos[current].name;
    // Where the photo is in the album: the file name says nothing to a visitor.
    capEl.textContent = `${current + 1}/${photos.length}`;
    showHeart();
  }

  function open(index, triggerEl) {
    _triggerEl = triggerEl ?? null;
    current = index;
    update();
    el.classList.add('lightbox--open');
    el.setAttribute('aria-hidden', 'false');
    closeBtn.focus();
  }

  function close() {
    const wasOpen = el.classList.contains('lightbox--open');
    el.classList.remove('lightbox--open');
    el.setAttribute('aria-hidden', 'true');
    showLoaded();
    imgEl.src = '';
    if (wasOpen) onClose?.(current);
    if (_triggerEl) {
      _triggerEl.focus({ preventScroll: true });
      _triggerEl = null;
    }
  }

  // For code that creates multiple lightboxes in a page's lifetime (e.g., admin preview
  // changing photos per album): removes both the element and its document listener.
  function destroy() {
    document.removeEventListener('keydown', onDocumentKeydown);
    close();
    el.remove();
  }

  function step(d) {
    current = (current + d + photos.length) % photos.length;
    update();
  }

  closeBtn.addEventListener('click', close);
  heartBtn?.addEventListener('click', e => {
    e.stopPropagation();
    const index = current;
    if (pending.has(index)) return;
    const photo = photos[index];
    // Fills at once; the answer only matters if the heart could not be saved.
    pending.set(index, heartBtn.getAttribute('aria-pressed') !== 'true');
    showHeart();
    // Called inside the promise, so a client that throws at once cannot leave the heart stuck.
    new Promise(resolve => resolve(hearts.toggle(photo.album, photo.name)))
      .catch(() => undefined)
      .finally(() => {
        pending.delete(index);
        if (current === index) showHeart();
      });
  });
  prevBtn.addEventListener('click', e => {
    e.stopPropagation();
    step(-1);
  });
  nextBtn.addEventListener('click', e => {
    e.stopPropagation();
    step(1);
  });
  el.addEventListener('click', e => {
    if (e.target === el) close();
  });

  el.addEventListener('keydown', e => {
    if (!el.classList.contains('lightbox--open')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    const focusable = [...el.querySelectorAll('button')];
    if (e.key === 'Tab') {
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  function onDocumentKeydown(e) {
    if (!el.classList.contains('lightbox--open')) return;
    if (e.key === 'Escape' && !e.defaultPrevented) close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  }
  document.addEventListener('keydown', onDocumentKeydown);

  let touchX = null;
  el.addEventListener(
    'touchstart',
    e => {
      touchX = e.touches[0].clientX;
    },
    { passive: true },
  );
  el.addEventListener(
    'touchend',
    e => {
      if (touchX === null) return;
      const dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 45) step(dx > 0 ? -1 : 1);
      touchX = null;
    },
    { passive: true },
  );

  return { open, close, destroy };
}
