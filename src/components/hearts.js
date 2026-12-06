/**
 * The visitor's side of hearts: sends them to the Worker and remembers, in this
 * browser, which photos have one. Never shows a count: the counts are for the dashboard.
 */

const STORAGE_KEY = 'hearts:v1';
const SVG_NS = 'http://www.w3.org/2000/svg';

/** The heart's outline, shared by the full-screen photo and the album grid. */
export const HEART_PATH =
  'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z';

/** The heart icon as an element, hidden from screen readers: the button carries the name. */
export function heartIcon(doc = document, size = 24) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', HEART_PATH);
  svg.append(path);
  return svg;
}

function safeLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The hearts saved in this browser, or null when the storage cannot be read. */
function load(storage) {
  try {
    if (!storage) return null;
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter(item => typeof item === 'string') : []);
  } catch {
    return null;
  }
}

/**
 * @param {{fetch?: typeof fetch, storage?: Storage|null}} [options]
 * @returns {{isLiked(album: string, photo: string): boolean, toggle(album: string, photo: string): Promise<boolean>,
 *   subscribe(listener: (change: {album: string, photo: string, liked: boolean}) => void): () => void}}
 *   toggle resolves with the final state and never rejects: on failure the heart stays as it was.
 *   subscribe hears every heart saved through this client, so the grid follows the full-screen photo.
 */
export function createHeartsClient({ fetch = globalThis.fetch, storage = safeLocalStorage() } = {}) {
  let liked = load(storage) ?? new Set();
  const listeners = new Set();
  const id = (album, photo) => `${album}/${photo}`;
  // Another tab may have given or taken a heart since: read again before answering.
  const refresh = () => {
    liked = load(storage) ?? liked;
  };

  return {
    isLiked(album, photo) {
      refresh();
      return liked.has(id(album, photo));
    },
    async toggle(album, photo) {
      refresh();
      const key = id(album, photo);
      const wasLiked = liked.has(key);
      try {
        const response = await fetch('/api/hearts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ album, photo, action: wasLiked ? 'remove' : 'add' }),
        });
        if (!response.ok) return wasLiked;
      } catch {
        return wasLiked;
      }
      if (wasLiked) liked.delete(key);
      else liked.add(key);
      try {
        storage?.setItem(STORAGE_KEY, JSON.stringify([...liked]));
      } catch {
        // Without storage the heart still counts; this browser just will not remember it.
      }
      for (const listener of [...listeners]) {
        try {
          listener({ album, photo, liked: !wasLiked });
        } catch {
          // One broken view must not stop the others, nor the heart already saved.
        }
      }
      return !wasLiked;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
