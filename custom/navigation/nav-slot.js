import './personal-nav.css';
import { normalizedPath, personalLinks } from './personal-links.js';

function createLink(label, href, current = false, className = '') {
  const link = document.createElement('a');
  link.href = href;
  link.textContent = label;
  if (className) link.className = className;
  if (current) link.setAttribute('aria-current', 'page');
  return link;
}

export default {
  mount(container, { site }) {
    const path = normalizedPath(window.location.pathname);
    const nav = document.createElement('nav');
    nav.className = 'personal-nav';
    nav.setAttribute('aria-label', 'Navigazione principale');

    const brand = createLink(site?.name || 'Portfolio', '/', path === '/', 'personal-nav__brand');
    nav.append(brand);

    const list = document.createElement('div');
    list.className = 'personal-nav__links';
    for (const item of personalLinks) {
      list.append(createLink(item.label, item.href, item.matches(path)));
    }
    nav.append(list);
    container.replaceChildren(nav);

    let destroyed = false;
    return {
      destroy() {
        if (destroyed) return;
        destroyed = true;
        nav.remove();
      },
    };
  },
};
