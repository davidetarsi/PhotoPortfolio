import './personal-nav.css';
import { navigationItems, normalizedPath } from './personal-links.js';
import { personalTexts } from '../texts.it.js';

function createLink(label, href, current = false, className = '', disabled = false) {
  const link = document.createElement(disabled ? 'span' : 'a');
  if (disabled) link.setAttribute('aria-disabled', 'true');
  else link.href = href;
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
    nav.setAttribute('aria-label', personalTexts.common.mainNavigation);

    const brand = createLink(
      site?.name || personalTexts.nav.brandFallback,
      '/',
      path === '/',
      'personal-nav__brand',
    );
    nav.append(brand);

    const list = document.createElement('div');
    list.className = 'personal-nav__links';
    for (const item of navigationItems(path)) {
      list.append(createLink(item.label, item.href, item.current, '', item.disabled));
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
