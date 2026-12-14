/**
 * Builds the `_headers` file content from R2 origins declared in wrangler.json.
 * Single source of truth: manual wrangler.json compilation following the runbook
 * produces the same CSP as using Terraform.
 *
 * @param {object} config - The wrangler.json configuration object.
 * @param {{allowPlaceholders?: boolean, googleFonts?: boolean, cloudflareAnalytics?: boolean}} [options] - If allowPlaceholders is true,
 *   allows placeholder values in R2 origins. Use only for build verification:
 *   it produces a CSP that authorizes no R2 origin, making the site load no photos.
 *   Never use for a production deploy.
 * @returns {string} The complete `_headers` file content.
 */
export function buildHeaders(config, options = {}) {
  const prod = config?.vars?.R2_PUBLIC_URL;
  const staging = config?.env?.staging?.vars?.R2_PUBLIC_URL;

  if (!prod) {
    throw new Error('wrangler.json: vars.R2_PUBLIC_URL is missing, cannot generate CSP.');
  }

  const origini = [...new Set([prod, staging].filter(Boolean))];

  const segnaposto = origini.filter(o => /pub-(x+|y+)\.r2\.dev/.test(o));
  if (segnaposto.length > 0 && !options.allowPlaceholders) {
    throw new Error(
      `wrangler.json still contains a placeholder (${segnaposto.join(', ')}). ` +
        'Fill in the actual values, or generate it with `npm run infra:sync`.',
    );
  }

  const lista = origini.join(' ');

  // Turnstile loads a script and renders an iframe: the browser blocks both without
  // the matching CSP directives. We add them only if the widget is configured:
  // authorizing a domain we don't use unnecessarily widens the policy.
  const turnstile = config?.vars?.TURNSTILE_SITEKEY ? 'https://challenges.cloudflare.com' : '';
  const conTurnstile = direttiva => (turnstile ? `${direttiva} ${turnstile}` : direttiva);

  // Cloudflare Web Analytics: the beacon script and where it sends the visit. Only when
  // siteConfig.analytics has a token, like Turnstile.
  const beaconScript = options.cloudflareAnalytics ? ' https://static.cloudflareinsights.com' : '';
  const beaconReport = options.cloudflareAnalytics ? ' https://cloudflareinsights.com' : '';

  // 'wasm-unsafe-eval': Safari cannot encode WebP in a canvas, so the dashboard compresses
  // photos with a WebAssembly encoder, which CSP blocks without it. It allows compiling
  // WebAssembly only, not eval() of JavaScript.
  const csp = [
    "default-src 'self'",
    conTurnstile(`script-src 'self' 'wasm-unsafe-eval'${beaconScript}`),
    // Google origins only when theme/fonts.js loads fonts from Google: self-hosted
    // fonts keep visitors' requests on this site.
    options.googleFonts ? "style-src 'self' https://fonts.googleapis.com" : "style-src 'self'",
    options.googleFonts ? "font-src 'self' https://fonts.gstatic.com" : "font-src 'self'",
    `img-src 'self' data: ${lista}`,
    conTurnstile(`connect-src 'self' ${lista}${beaconReport}`),
    "form-action 'self'",
    // 'self' anche qui: frame-src sostituisce default-src per gli iframe, e senza 'self'
    // l'anteprima della dashboard (il sito in un iframe) resterebbe bianca.
    ...(turnstile ? [`frame-src 'self' ${turnstile}`] : []),
    // 'self': the dashboard shows the site in an iframe for its preview; no other site can.
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    'upgrade-insecure-requests',
  ].join('; ');

  return [
    '/*',
    `  Content-Security-Policy: ${csp}`,
    '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
    '  X-Frame-Options: SAMEORIGIN',
    '  X-XSS-Protection: 0',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: geolocation=(), microphone=(), camera=()',
    // No other site keeps a handle on our window, nor embeds our files as resources.
    '  Cross-Origin-Opener-Policy: same-origin',
    '  Cross-Origin-Resource-Policy: same-site',
    '',
    // `/admin` is mapped by the Worker to `/admin.html`; match both request paths,
    // the slash variant, and any future dashboard subroutes.
    ...['/admin', '/admin/', '/admin.html', '/admin/*'].flatMap(path => [
      path,
      "  Content-Security-Policy: frame-ancestors 'none'",
      '  ! X-Frame-Options',
      '  X-Frame-Options: DENY',
      '  X-Robots-Tag: noindex',
    ]),
    '',
  ].join('\n');
}
