import './site-footer.css';
import { useEffect } from 'react';
import { slot, texts } from '/src/api/index.js';

/**
 * The footer of the site, the same on every page: copyright and links, in #site-footer.
 * @param {object} site
 * @param {() => boolean} [wanted] - Asked just before mounting: false leaves the place empty.
 * @returns {Promise<{destroy: () => void} | null>} null when nothing was mounted.
 */
export async function mountSiteFooter(site, wanted = () => true) {
  const implementation = await slot('footer');
  const container = document.getElementById('site-footer');
  return container && wanted() ? implementation.mount(container, { site, texts }) : null;
}

/**
 * The same footer for as long as a React page shows.
 * @param {object | null} site - null while it loads: the footer comes with the data, so it does
 *   not move when they arrive.
 */
export function useSiteFooter(site) {
  useEffect(() => {
    if (!site) return undefined;
    let active = true;
    let handle = null;
    mountSiteFooter(site, () => active)
      .then(mounted => (handle = mounted))
      // The page works without its footer.
      .catch(() => {});
    return () => {
      active = false;
      handle?.destroy();
    };
  }, [site]);
}
