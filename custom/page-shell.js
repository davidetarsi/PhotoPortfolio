import { createRoot } from 'react-dom/client';
import { startPage } from '/src/api/index.js';

/**
 * Starts a personal page rendered by React on the template's page lifecycle: the React
 * root and everything tracked on `owner` are destroyed when the page goes away, and kept
 * when it only enters the back/forward cache.
 * @param {string} name - The page name, as in page:start / page:ready events.
 * @param {Element} element - Where React renders.
 * @returns {{owner: object, render: (node: any) => void}} `render` does nothing once destroyed.
 */
export function startReactPage(name, element) {
  const owner = startPage(name);
  const root = createRoot(element);
  owner.track({ destroy: () => root.unmount() });
  return {
    owner,
    render(node) {
      if (!owner.destroyed) root.render(node);
    },
  };
}
