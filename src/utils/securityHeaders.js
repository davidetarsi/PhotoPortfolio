const FONT_STYLE_ORIGIN = 'https://fonts.googleapis.com';
const FONT_ORIGIN = 'https://fonts.gstatic.com';
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

function validatePhotoOrigin(value) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('Invalid photo origin'); }
  if (parsed.protocol !== 'https:' || parsed.origin !== value || parsed.username || parsed.password ||
      parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('Invalid photo origin');
  }
  return parsed.origin;
}

export function buildSecurityHeaders({ photoOrigins = [], turnstileSiteKey = '' } = {}) {
  const origins = [...new Set(photoOrigins.filter(Boolean).map(validatePhotoOrigin))];
  const turnstile = Boolean(turnstileSiteKey?.trim());
  const photos = origins.join(' ');
  const withTurnstile = directive => turnstile ? `${directive} ${TURNSTILE_ORIGIN}` : directive;
  const csp = [
    "default-src 'self'",
    withTurnstile("script-src 'self'"),
    `style-src 'self' ${FONT_STYLE_ORIGIN}`,
    `font-src 'self' ${FONT_ORIGIN}`,
    `img-src 'self' data:${photos ? ` ${photos}` : ''}`,
    withTurnstile(`connect-src 'self'${photos ? ` ${photos}` : ''}`),
    "form-action 'self'",
    ...(turnstile ? [`frame-src ${TURNSTILE_ORIGIN}`] : []),
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    'upgrade-insecure-requests',
  ].join('; ');

  return {
    'Content-Security-Policy': csp,
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '0',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  };
}

export function applySecurityHeaders(response, env = {}) {
  const headers = new Headers(response.headers);
  const safeHeaders = buildSecurityHeaders({
    photoOrigins: [env.R2_PUBLIC_URL].filter(Boolean),
    turnstileSiteKey: env.TURNSTILE_SITEKEY ?? '',
  });
  for (const [name, value] of Object.entries(safeHeaders)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
