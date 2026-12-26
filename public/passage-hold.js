// The photography page asks the browser to wait for its scripts before it shows anything
// (renderBlocking in custom/pages.config.js), so the chart that unrolled on the software page
// stays on the screen until this page has drawn the same one. Any other visit must not wait: the
// sea shows at once, as always. A file of its own, since the site's policy allows no inline script.
(() => {
  let stored = null;
  try {
    // Key and content as in custom/photography/arrival.js.
    stored = sessionStorage.getItem('photography-arrival');
  } catch {
    // Storage closed: nobody left anything.
  }
  if (stored === null) {
    for (const script of document.querySelectorAll('script[blocking]')) script.removeAttribute('blocking');
    return;
  }
  // The fonts are in the browser's cache: asked now, they are ready when the chart is drawn.
  try {
    const fonts = new Set(JSON.parse(stored).data.fonts);
    for (const face of document.fonts) {
      const { family, style, weight, unicodeRange } = face;
      if (fonts.has([family, style, weight, unicodeRange].join('|'))) face.load().catch(() => {});
    }
  } catch {
    // Only a help: the page asks for its fonts by itself.
  }
})();
