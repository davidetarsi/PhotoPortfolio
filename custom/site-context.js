import { fetchConfig, fetchSite, resolveSiteContent, siteConfig } from '/src/api/index.js';

const unreachable = () => ({ ok: false, error: 'NETWORK' });

/**
 * The site identity and the public photo origin, from the API with the build-time
 * config as fallback. Never rejects: an unreachable API falls back like a missing one.
 * @returns {Promise<{site: object, r2PublicUrl: string}>}
 */
export async function loadSiteContext() {
  const [siteResponse, configResponse] = await Promise.all([
    Promise.resolve().then(fetchSite).catch(unreachable),
    Promise.resolve().then(fetchConfig).catch(unreachable),
  ]);
  const r2PublicUrl = configResponse?.ok ? configResponse.data.r2PublicUrl : siteConfig.r2PublicUrl;
  return { site: resolveSiteContent(siteResponse, { ...siteConfig, r2PublicUrl }), r2PublicUrl };
}
