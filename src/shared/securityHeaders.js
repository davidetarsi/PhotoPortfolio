import { fonts } from '../../theme/fonts.js';

const FONT_STYLE_ORIGIN = 'https://fonts.googleapis.com';
const FONT_ORIGIN = 'https://fonts.gstatic.com';
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

/** Request paths of the dashboard: `/admin` is mapped by the Worker to `/admin.html`. */
export const ADMIN_PATHS = ['/admin', '/admin/', '/admin.html', '/admin/*'];

/** Whether theme/fonts.js loads the fonts from Google, so the CSP must allow its origins. */
export const usesGoogleFonts = Boolean(fonts.googleFontsUrl);

function validatePhotoOrigin(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Invalid photo origin');
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.origin !== value ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error('Invalid photo origin');
  }
  return parsed.origin;
}

/**
 * The security headers of every public page, shared by the build (`_headers`) and the Worker.
 * @param {{photoOrigins?: string[], turnstileSiteKey?: string, googleFonts?: boolean}} [options]
 * @returns {Record<string, string>}
 */
export function buildSecurityHeaders({
  photoOrigins = [],
  turnstileSiteKey = '',
  googleFonts = usesGoogleFonts,
} = {}) {
  const origins = [...new Set(photoOrigins.filter(Boolean).map(validatePhotoOrigin))];
  const turnstile = Boolean(turnstileSiteKey?.trim());
  const photos = origins.join(' ');
  const withTurnstile = directive => (turnstile ? `${directive} ${TURNSTILE_ORIGIN}` : directive);
  // 'wasm-unsafe-eval': Safari cannot encode WebP in a canvas, so the dashboard compresses
  // photos with a WebAssembly encoder, which CSP blocks without it. It allows compiling
  // WebAssembly only, not eval() of JavaScript.
  const csp = [
    "default-src 'self'",
    withTurnstile("script-src 'self' 'wasm-unsafe-eval'"),
    // Google origins only when theme/fonts.js loads fonts from Google: self-hosted
    // fonts keep visitors' requests on this site.
    googleFonts ? `style-src 'self' ${FONT_STYLE_ORIGIN}` : "style-src 'self'",
    googleFonts ? `font-src 'self' ${FONT_ORIGIN}` : "font-src 'self'",
    `img-src 'self' data:${photos ? ` ${photos}` : ''}`,
    withTurnstile(`connect-src 'self'${photos ? ` ${photos}` : ''}`),
    "form-action 'self'",
    ...(turnstile ? [`frame-src ${TURNSTILE_ORIGIN}`] : []),
    // 'self': the dashboard shows the site in an iframe for its preview; no other site can.
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    'upgrade-insecure-requests',
  ].join('; ');

  return {
    'Content-Security-Policy': csp,
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'X-Frame-Options': 'SAMEORIGIN',
    'X-XSS-Protection': '0',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
    // No other site keeps a handle on our window, nor embeds our files as resources.
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-site',
  };
}

/**
 * The dashboard is never framed, not even by the site, and stays out of search engines.
 * @param {Record<string, string>} headers - The public headers from buildSecurityHeaders.
 * @returns {Record<string, string>}
 */
export function adminSecurityHeaders(headers) {
  return {
    ...headers,
    'Content-Security-Policy': headers['Content-Security-Policy'].replace(
      "frame-ancestors 'self'",
      "frame-ancestors 'none'",
    ),
    'X-Frame-Options': 'DENY',
    'X-Robots-Tag': 'noindex',
  };
}

function isAdminPath(pathname) {
  return ADMIN_PATHS.some(path =>
    path.endsWith('/*') ? pathname.startsWith(path.slice(0, -1)) : pathname === path,
  );
}

export function applySecurityHeaders(response, env = {}, pathname = '') {
  const headers = new Headers(response.headers);
  const publicHeaders = buildSecurityHeaders({
    photoOrigins: [env.R2_PUBLIC_URL].filter(Boolean),
    turnstileSiteKey: env.TURNSTILE_SITEKEY ?? '',
  });
  const safeHeaders = isAdminPath(pathname) ? adminSecurityHeaders(publicHeaders) : publicHeaders;
  for (const [name, value] of Object.entries(safeHeaders)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
