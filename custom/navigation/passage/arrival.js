const MAX_AGE_MS = 10_000;

/**
 * What a page leaves for the next one at the end of a passage, for one reading: the next page
 * then draws the same picture at once, without waiting for the network.
 * @param {string} key - In sessionStorage.
 * @param {(data: any) => boolean} isKnown - Whether what was read can be shown.
 * @returns {{key: string, leave: (data: object) => void, take: () => object | null}} `leave` just
 *   before the page changes; `take` gives it back once, null for any other way to the page.
 */
export function createArrival(key, isKnown) {
  return {
    key,
    leave(data) {
      try {
        sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
      } catch {
        /* Storage closed or full: the page reads its content by itself. */
      }
    },
    take() {
      try {
        const stored = sessionStorage.getItem(key);
        if (stored === null) return null;
        sessionStorage.removeItem(key);
        const { at, data } = JSON.parse(stored);
        const age = Date.now() - at;
        return age >= 0 && age <= MAX_AGE_MS && isKnown(data) ? data : null;
      } catch {
        return null;
      }
    },
  };
}
