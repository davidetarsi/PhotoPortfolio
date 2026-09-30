import { fetchConfig, fetchSite, resolveSiteContent, siteConfig, slot, texts } from '/src/api/index.js';

export async function mountSoftwareChrome() {
  let siteResponse;
  let configResponse;
  try {
    [siteResponse, configResponse] = await Promise.all([
      fetchSite().catch(() => ({ ok: false, error: 'NETWORK' })),
      fetchConfig().catch(() => ({ ok: false, error: 'NETWORK' })),
    ]);
  } catch {
    siteResponse = { ok: false, error: 'NETWORK' };
    configResponse = { ok: false, error: 'NETWORK' };
  }

  const r2PublicUrl = configResponse?.ok ? configResponse.data.r2PublicUrl : siteConfig.r2PublicUrl;
  const site = resolveSiteContent(siteResponse, { ...siteConfig, r2PublicUrl });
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
