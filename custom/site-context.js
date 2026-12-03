import { fetchConfig, fetchSite, resolveSiteContent, siteConfig } from '/src/api/index.js';

const unreachable = () => ({ ok: false, error: 'NETWORK' });

/**
 * The site identity, the public photo origin and the anti-spam key, from the API with the
 * build-time config as fallback. Never rejects: an unreachable API falls back like a missing one.
 * @returns {Promise<{site: object, r2PublicUrl: string, turnstileSitekey: string | undefined}>}
 */
export async function loadSiteContext() {
  const [siteResponse, configResponse] = await Promise.all([
    Promise.resolve().then(fetchSite).catch(unreachable),
    Promise.resolve().then(fetchConfig).catch(unreachable),
  ]);
  const r2PublicUrl = configResponse?.ok ? configResponse.data.r2PublicUrl : siteConfig.r2PublicUrl;
  const turnstileSitekey = configResponse?.ok
    ? configResponse.data.turnstileSitekey
    : siteConfig.turnstileSitekey;
  return {
    site: resolveSiteContent(siteResponse, { ...siteConfig, r2PublicUrl }),
    r2PublicUrl,
    turnstileSitekey,
  };
}
