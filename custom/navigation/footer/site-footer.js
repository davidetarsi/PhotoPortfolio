import './site-footer.css';
import { useEffect } from 'react';
import { linksFor, slot, texts } from '/src/api/index.js';

/**
 * The footer of the site, the same on every page: copyright and links, in #site-footer. The
 * links are the ones the dashboard shows in this section, or in both.
 * @param {object} site
 * @param {'main' | 'software'} section - 'main' is the photography, as in the dashboard.
 * @param {() => boolean} [wanted] - Asked just before mounting: false leaves the place empty.
 * @returns {Promise<{destroy: () => void} | null>} null when nothing was mounted.
 */
export async function mountSiteFooter(site, section, wanted = () => true) {
  const implementation = await slot('footer');
  const container = document.getElementById('site-footer');
  if (!container || !wanted()) return null;
  return implementation.mount(container, { site: { ...site, links: linksFor(site.links, section) }, texts });
}

/**
 * The same footer for as long as a React page shows.
 * @param {object | null} site - null while it loads: the footer comes with the data, so it does
 *   not move when they arrive.
 * @param {'main' | 'software'} section
 */
export function useSiteFooter(site, section) {
  useEffect(() => {
    if (!site) return undefined;
    let active = true;
    let handle = null;
    mountSiteFooter(site, section, () => active)
      .then(mounted => (handle = mounted))
      // The page works without its footer.
      .catch(() => {});
    return () => {
      active = false;
      handle?.destroy();
    };
  }, [site, section]);
}
