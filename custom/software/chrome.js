import { slot, texts } from '/src/api/index.js';
import { loadSiteContext } from '../site-context.js';

/** Mounts the template's nav and footer slots on a software page; one handle destroys both. */
export async function mountSoftwareChrome() {
  const { site } = await loadSiteContext();
  const handles = [];
  try {
    for (const name of ['nav', 'footer']) {
      const implementation = await slot(name);
      const root = document.getElementById(`site-${name}`);
      if (!root) continue;
      handles.push(await implementation.mount(root, { site, texts }));
    }
  } catch (error) {
    for (const handle of handles) handle?.destroy?.();
    throw error;
  }

  let destroyed = false;
  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const handle of handles) handle?.destroy?.();
    },
  };
}
