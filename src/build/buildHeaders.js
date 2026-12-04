import { ADMIN_PATHS, buildSecurityHeaders } from '../shared/securityHeaders.js';

/**
 * Builds the `_headers` file content from R2 origins declared in wrangler.json.
 * Single source of truth: manual wrangler.json compilation following the runbook
 * produces the same CSP as using Terraform.
 *
 * @param {object} config - The wrangler.json configuration object.
 * @param {{allowPlaceholders?: boolean, googleFonts?: boolean, cloudflareAnalytics?: boolean}} [options] - googleFonts: theme/fonts.js
 *   loads fonts from Google, so the CSP allows its two origins. cloudflareAnalytics: when
 *   left out, follows siteConfig.analytics. If allowPlaceholders is true,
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

  const headers = buildSecurityHeaders({
    photoOrigins: origini,
    turnstileSiteKey: config?.vars?.TURNSTILE_SITEKEY || config?.env?.staging?.vars?.TURNSTILE_SITEKEY || '',
    googleFonts: Boolean(options.googleFonts),
    cloudflareAnalytics: options.cloudflareAnalytics,
  });
  return [
    '/*',
    ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`),
    '',
    // The dashboard is never framed, not even by the site, and stays out of search engines.
    // A second CSP is enforced together with the first, so frame-ancestors becomes 'none'.
    ...ADMIN_PATHS.flatMap(path => [
      path,
      "  Content-Security-Policy: frame-ancestors 'none'",
      '  ! X-Frame-Options',
      '  X-Frame-Options: DENY',
      '  X-Robots-Tag: noindex',
    ]),
    '',
  ].join('\n');
}
