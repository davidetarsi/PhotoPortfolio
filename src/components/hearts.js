/**
 * The visitor's side of hearts: sends them to the Worker and remembers, in this
 * browser, which photos have one. Never shows a count: the counts are for the dashboard.
 */

const STORAGE_KEY = 'hearts:v1';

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
 * @returns {{isLiked(album: string, photo: string): boolean, toggle(album: string, photo: string): Promise<boolean>}}
 *   toggle resolves with the final state and never rejects: on failure the heart stays as it was.
 */
export function createHeartsClient({ fetch = globalThis.fetch, storage = safeLocalStorage() } = {}) {
  let liked = load(storage) ?? new Set();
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
      return !wasLiked;
    },
  };
}
