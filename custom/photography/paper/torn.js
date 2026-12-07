/**
 * Torn paper for the prints and the title block on the chart: an irregular edge on all four
 * sides and a small tilt, both drawn from a seed so a sheet looks the same at every visit.
 */

/** Deepest bite into the sheet at full amplitude, in % of its side. */
const MAX_INSET = 2.6;
const MAX_TILT = 3;

/** The title block's tear, lighter than the prints' (approved on the drafts, 06/12/2026). */
export const CARTOUCHE_SEED = 311;

// Park–Miller, as in menu/paper-fold.js: small, and the same in every browser.
function random(seed) {
  let state = seed % 2147483647 || 1;
  return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * A positive integer seed from a text, the same at every call (FNV-1a).
 * @param {string} text
 * @returns {number}
 */
export function seedOf(text) {
  let hash = 2166136261;
  for (const char of String(text)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 2147483646) + 1;
}

/**
 * A torn outline as a clip-path: every side wanders inward by at most 2.6% × amp, with a
 * slow wave for the pull and fine jitter for the fibres.
 * @param {number} seed - A positive integer.
 * @param {number} [amp=1] - 1 for a print, about 0.4 for a lightly torn sheet.
 * @returns {string}
 */
export function tornOutline(seed, amp = 1) {
  const rand = random(seed);
  const depth = MAX_INSET * amp;
  // Inward distance in [0, depth]: half a wave, half jitter.
  const bite = (t, phase) => depth * (0.5 + 0.25 * Math.sin(t * 9 + phase) + 0.25 * (rand() * 2 - 1));
  const points = [];
  const side = (count, place) => {
    const phase = rand() * 6;
    for (let i = 0; i < count; i += 1) points.push(place(i / count, bite(i / count, phase)));
  };
  side(22, (t, d) => [t * 100, d]);
  side(26, (t, d) => [100 - d, t * 100]);
  side(22, (t, d) => [100 - t * 100, 100 - d]);
  side(26, (t, d) => [d, 100 - t * 100]);
  const pct = value => `${Math.min(100, Math.max(0, value)).toFixed(2)}%`;
  return `polygon(${points.map(([x, y]) => `${pct(x)} ${pct(y)}`).join(', ')})`;
}

/**
 * How much a sheet leans, in degrees between -3 and 3.
 * @param {number} seed - A positive integer.
 * @returns {number}
 */
export function tiltOf(seed) {
  const rand = random(seed + 7919);
  return Math.round((rand() * 2 - 1) * MAX_TILT * 100) / 100;
}
