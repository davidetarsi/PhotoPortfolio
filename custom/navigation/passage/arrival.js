import { software } from '../../software/data/collection.js';

/** Where the photography page leaves the projects for the software page, for one reading. */
export const ARRIVAL_KEY = 'software-arrival';
const MAX_AGE_MS = 10_000;

/**
 * Called at the end of the passage, just before the page changes: the software page then draws
 * the same board at once, without waiting for the network.
 * @param {object} data - What loadSoftware gave (software/data/public.js).
 */
export function leaveArrival(data) {
  try {
    sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify({ at: Date.now(), data }));
  } catch {
    /* Storage closed or full: the page reads the projects by itself. */
  }
}

/**
 * @returns {object | null} What the passage left, once; null for any other way to the page.
 */
export function takeArrival() {
  try {
    const stored = sessionStorage.getItem(ARRIVAL_KEY);
    if (stored === null) return null;
    sessionStorage.removeItem(ARRIVAL_KEY);
    const { at, data } = JSON.parse(stored);
    const age = Date.now() - at;
    const fresh = age >= 0 && age <= MAX_AGE_MS;
    const known =
      typeof data?.site?.name === 'string' &&
      data.projects?.ok === true &&
      software.validate(data.projects.doc).ok;
    return fresh && known ? data : null;
  } catch {
    return null;
  }
}
