import '../styles/photo-grid.css';
import { texts } from '../../config/texts.config.js';
import { formatText } from '../shared/formatText.js';
import { heartIcon } from './hearts.js';

const MAX_SKELETONS = 12;

// Hardcoded aspect ratios for skeleton placeholders — varied to simulate a real photo wall.
const SKELETON_SPECS = [
  { width: 4, height: 5 },
  { width: 3, height: 2 },
  { width: 4, height: 5 },
  { width: 16, height: 9 },
  { width: 2, height: 3 },
  { width: 3, height: 2 },
  { width: 4, height: 5 },
  { width: 3, height: 4 },
  { width: 3, height: 2 },
  { width: 16, height: 9 },
  { width: 2, height: 3 },
  { width: 4, height: 3 },
];

/**
 * Returns a safe CSS `aspect-ratio` value.
 * Falls back to 1/1 if dimensions aren't positive finite numbers
 * (e.g., old or malformed manifest).
 * @param {number} width - Image width.
 * @param {number} height - Image height.
 * @returns {string} CSS aspect-ratio value.
 */
export function aspectRatio(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
    ? `${width} / ${height}`
    : '1 / 1';
}

/**
 * Renders shimmer placeholder boxes for skeleton loading.
 * Layout (1 or 2 columns) is entirely CSS multi-column; we only create boxes
 * with the correct aspect ratios.
 * @param {HTMLElement} container - Element to render into.
 * @param {number} count - Number of skeletons to show (max MAX_SKELETONS).
 */
export function renderSkeletons(container, count = MAX_SKELETONS) {
  container.innerHTML = '';
  const specs = SKELETON_SPECS.slice(0, Math.min(count, MAX_SKELETONS));
  for (const spec of specs) {
    const div = document.createElement('div');
    div.className = 'photo-grid__skeleton';
    div.style.aspectRatio = aspectRatio(spec.width, spec.height);
    container.appendChild(div);
  }
}

/**
 * Renders photos in a CSS multi-column grid.
 * No position calculations: CSS multi-column handles 1 column (mobile) or 2 (desktop)
 * and responds to resize. Inline aspect-ratio reserves space before load (no layout shift).
 * @param {HTMLElement} container - Element to render into.
 * @param {Array} photos - Array of photo objects with gridUrl, name, width, height.
 * Each photo opens from a real button, so keyboards and screen readers get it for free; the
 * button carries the name, so the image inside stays alt="".
 * @param {Function} onPhotoClick - Callback(index, button): the button gets focus back on close.
 * @param {{hearts?: {isLiked: Function, toggle: Function, subscribe?: Function}|null}} [options]
 *   hearts: when given, a heart on every photo, next to the button that opens it, never inside.
 * @returns {() => void} Stops following the hearts; the grid itself goes with the container.
 */
export function renderGrid(container, photos, onPhotoClick, { hearts = null } = {}) {
  container.innerHTML = '';
  const heartButtons = new Map();
  photos.forEach((photo, i) => {
    const fig = document.createElement('figure');
    fig.className = 'photo-grid__item';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'photo-grid__open';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-label', formatText(texts.lightbox.openPhoto, { nome: photo.name }));
    button.addEventListener('click', () => onPhotoClick(i, button));

    const img = document.createElement('img');
    img.src = photo.gridUrl;
    img.alt = '';
    img.loading = 'lazy';
    img.style.aspectRatio = aspectRatio(photo.width, photo.height);
    img.addEventListener('load', () => img.classList.add('photo-grid__img--loaded'));
    img.addEventListener('error', () => {
      fig.style.display = 'none';
    });

    const cap = document.createElement('figcaption');
    cap.className = 'photo-grid__caption';
    cap.textContent = photo.name;

    button.append(img);
    fig.append(button, cap);
    if (hearts) {
      const heart = gridHeart(hearts, photo);
      heartButtons.set(`${photo.album}/${photo.name}`, heart);
      fig.append(heart);
    }
    container.appendChild(fig);
  });
  // A heart given in the full-screen photo shows here too.
  const stop = hearts?.subscribe?.(({ album, photo, liked }) => {
    const heart = heartButtons.get(`${album}/${photo}`);
    if (heart && !heart.dataset.pending) heart.setAttribute('aria-pressed', String(liked));
  });
  return () => stop?.();
}

/** One photo's heart: fills at once on a tap, and goes back if it could not be saved. */
function gridHeart(hearts, photo) {
  const heart = document.createElement('button');
  heart.type = 'button';
  heart.className = 'photo-grid__heart';
  heart.setAttribute('aria-label', formatText(texts.lightbox.heartPhoto, { nome: photo.name }));
  heart.setAttribute('aria-pressed', String(hearts.isLiked(photo.album, photo.name)));
  heart.append(heartIcon(document, 20));
  heart.addEventListener('click', () => {
    if (heart.dataset.pending) return;
    heart.dataset.pending = 'true';
    heart.setAttribute('aria-pressed', String(heart.getAttribute('aria-pressed') !== 'true'));
    new Promise(resolve => resolve(hearts.toggle(photo.album, photo.name)))
      .catch(() => undefined)
      .finally(() => {
        delete heart.dataset.pending;
        heart.setAttribute('aria-pressed', String(hearts.isLiked(photo.album, photo.name)));
      });
  });
  return heart;
}
