/**
 * Put the Vite-loaded theme after CSS attached by a lazily loaded slot.
 * Only acts when another stylesheet follows: an already-last theme is left alone.
 * It never moves the link itself: a moved link makes the browser drop its sheet and load it
 * again, and until then the page has no theme at all (the chart flashed black, Davide,
 * 14/12/2026). A copy goes last instead, and the old link leaves once the copy is in; if the
 * copy fails, the old link stays and the page keeps its theme.
 */
export function keepCustomThemeLast() {
  if (typeof document === 'undefined') return;
  const theme = [...document.querySelectorAll('link[rel="stylesheet"][data-custom-theme]')].at(-1);
  if (!theme) return;
  const last = [...document.querySelectorAll('link[rel="stylesheet"], style')].at(-1);
  if (last === theme) return;
  const copy = theme.cloneNode();
  copy.addEventListener('load', () => theme.remove(), { once: true });
  copy.addEventListener('error', () => copy.remove(), { once: true });
  last.after(copy);
}
