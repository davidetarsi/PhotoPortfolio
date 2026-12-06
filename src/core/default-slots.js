// The template's implementation of every slot declared in contracts.js.
export { landing } from '../components/Landing.js';
import { renderNav } from '../components/Nav.js';
import { renderFooter } from '../components/Footer.js';
import { renderGrid } from '../components/PhotoGrid.js';
import { createLightbox } from '../components/Lightbox.js';

function mountWithCleanup(container, render) {
  render();
  return {
    destroy() {
      container.replaceChildren();
    },
  };
}

export const nav = {
  mount(container, { site, texts }) {
    return mountWithCleanup(container, () => renderNav(container, site, texts));
  },
};

export const footer = {
  mount(container, { site, texts }) {
    return mountWithCleanup(container, () => renderFooter(container, texts, site.links));
  },
};

export const photoGrid = {
  mount(container, { photos, onPhotoClick, hearts = null }) {
    let stop;
    const handle = mountWithCleanup(container, () => {
      stop = renderGrid(container, photos, onPhotoClick, { hearts });
    });
    return {
      destroy() {
        stop?.();
        handle.destroy();
      },
    };
  },
};

export const lightbox = {
  create(photos, { onClose, container = document.body, hearts = null } = {}) {
    return createLightbox(photos, { onClose, container, hearts });
  },
};
