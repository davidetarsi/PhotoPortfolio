/**
 * Cloudflare Web Analytics: visits counted without cookies, off unless the site sets
 * siteConfig.analytics. Only the published public pages count: never the dashboard, its
 * preview, a frame, staging or localhost (any address other than analytics.hostname).
 * The CSP opens to Cloudflare at build time only when the token is set (buildHeaders).
 */
import { siteConfig } from '../../config/site.config.js';
import { isAdminPath, isPreview } from './preview-mode.js';

export const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
// The beacon token from the Cloudflare dashboard: 32 hex characters, nothing else in the attribute.
const TOKEN_RE = /^[0-9a-f]{32}$/i;

function isFramed() {
  try {
    return globalThis.self !== globalThis.top;
  } catch {
    return true;
  }
}

/**
 * Adds the beacon once per page when every condition holds.
 * @param {object} [deps]
 * @param {{cloudflareToken?: string, hostname?: string}} [deps.config]
 * @param {Location|URL} [deps.location]
 * @param {Document} [deps.doc]
 * @param {boolean} [deps.framed]
 * @returns {boolean} true when the beacon was added now.
 */
export function startAnalytics({
  config = siteConfig.analytics,
  location = globalThis.location,
  doc = globalThis.document,
  framed = isFramed(),
} = {}) {
  const token = config?.cloudflareToken?.trim() ?? '';
  const hostname = config?.hostname?.trim().toLowerCase() ?? '';
  if (!TOKEN_RE.test(token) || !hostname || !location || !doc) return false;
  if (location.hostname.toLowerCase() !== hostname || isAdminPath(location.pathname)) return false;
  if (isPreview(location) || framed) return false;
  if (doc.querySelector(`script[src="${BEACON_SRC}"]`)) return false;

  const script = doc.createElement('script');
  script.defer = true;
  script.src = BEACON_SRC;
  script.dataset.cfBeacon = JSON.stringify({ token });
  doc.head.append(script);
  return true;
}
