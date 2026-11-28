const DNS_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

/**
 * Validates an origin intended for public canonical URLs.
 * @param {unknown} value
 * @returns {string|null}
 */
export function validatePublicSiteOrigin(value) {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return null;
  if (typeof value !== 'string') throw new TypeError('PUBLIC_SITE_ORIGIN must be a string');
  if (/\p{Cc}/u.test(value)) throw new TypeError('PUBLIC_SITE_ORIGIN cannot contain control characters');

  const input = value.trim();
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new TypeError('PUBLIC_SITE_ORIGIN must be a valid HTTPS origin');
  }

  const hostname = url.hostname.toLowerCase();
  const labels = hostname.split('.');
  const isIpv4 = /^\d+(?:\.\d+){3}$/.test(hostname);
  const isIpLiteral = hostname.includes(':') || hostname.startsWith('[') || isIpv4;
  const isPublicDnsName = labels.length >= 2 && labels.every(label => DNS_LABEL.test(label));
  const isPrivateHostname =
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal');
  const isPreviewHostname =
    hostname === 'workers.dev' ||
    hostname.endsWith('.workers.dev') ||
    hostname === 'pages.dev' ||
    hostname.endsWith('.pages.dev');

  if (
    url.protocol !== 'https:' ||
    !isPublicDnsName ||
    isIpLiteral ||
    isPrivateHostname ||
    isPreviewHostname ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    input.includes('?') ||
    input.includes('#')
  ) {
    throw new TypeError(
      'PUBLIC_SITE_ORIGIN must be a public HTTPS origin without credentials, path, query, or fragment',
    );
  }

  return url.origin;
}

/** @param {string} path @param {string} origin */
export function absolutePublicUrl(path, origin) {
  const validatedOrigin = validatePublicSiteOrigin(origin);
  if (!validatedOrigin) throw new TypeError('A public site origin is required');
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('\\') ||
    /[?#]/.test(path)
  ) {
    throw new TypeError('Public URL path must be an absolute site-relative path without query or fragment');
  }

  const url = new URL(path, validatedOrigin);
  if (url.origin !== validatedOrigin) throw new TypeError('Public URL path cannot change origin');
  return url.href;
}
