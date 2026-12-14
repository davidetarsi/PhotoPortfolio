import { useEffect, useState } from 'react';

/**
 * Whether the chart's fonts are in. It starts waiting only when `armed` (the chart's words are
 * on the page): a font is fetched only once some text uses it, so `document.fonts.ready` read
 * earlier settles at once and the chart showed in the stand-in fonts (Davide, 14/12/2026).
 * Reading the layout first makes the browser ask for the fonts of the words just added.
 * True at once where the browser cannot tell (no FontFaceSet, as in tests).
 * @param {boolean} armed - The chart, with its words, is rendered (even if still hidden).
 * @param {{fonts?: FontFaceSet}} [options] - The FontFaceSet; `document.fonts` by default.
 * @returns {boolean}
 */
export function useFontsReady(armed, options = {}) {
  const fonts = 'fonts' in options ? options.fonts : globalThis.document?.fonts;
  const [ready, setReady] = useState(() => !fonts || !('ready' in fonts));
  useEffect(() => {
    if (ready || !armed) return undefined;
    let active = true;
    void globalThis.document?.body?.offsetHeight;
    fonts.ready.then(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, [ready, armed, fonts]);
  return ready;
}
