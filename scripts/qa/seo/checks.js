import { JSDOM } from 'jsdom';
import { validatePublicSiteOrigin } from '../../../src/shared/public-site-origin.js';

const ENGINE = 'node-vitest';
const JSONLD_NA = 'Structured data is optional for this route';
const SITEMAP_NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';

function routeKey(route) {
  if (route === '/') return 'home';
  return route.slice(1).replace(/[^a-z0-9-]+/gi, '-');
}

function obs(checkId, status, reason = null, metrics = null) {
  return { checkId, engine: ENGINE, status, reason, evidencePaths: [], metrics };
}

function publicOrigin(origin) {
  try {
    return validatePublicSiteOrigin(origin);
  } catch {
    return null;
  }
}

function canonicalValue(value, route, origin) {
  try {
    const actual = new URL(value);
    const expected = new URL(route, `${origin}/`);
    return actual.origin === origin && actual.href === expected.href;
  } catch {
    return false;
  }
}

function isNonIndexablePath(pathname) {
  return (
    /^\/(?:admin|api|generated|assets|preview|previews)(?:\/|$|\.html$)/i.test(pathname) ||
    /^\/qa-photo-\d+(?:\/|$|\.html$)/i.test(pathname)
  );
}

function hasNonPublicCanonical(values) {
  return values.some(value => {
    try {
      return !validatePublicSiteOrigin(new URL(value).origin);
    } catch {
      return true;
    }
  });
}

export function inspectSeoDocument({ html, route, origin = null, expectedRoutes = null }) {
  if (typeof html !== 'string' || typeof route !== 'string' || !route.startsWith('/'))
    throw new TypeError('HTML and a site-relative route are required');
  const key = routeKey(route);
  const parser = new JSDOM(html);
  const { document } = parser.window;
  const output = [];
  const titles = [...document.querySelectorAll('title')].map(item => item.textContent.trim());
  output.push(
    obs(
      `seo.${key}.title`,
      titles.length === 1 && titles[0] ? 'PASS' : 'FAIL',
      titles.length === 1 && titles[0] ? null : 'Expected exactly one non-empty title',
      titles.length === 1 && titles[0] ? { title: titles[0] } : null,
    ),
  );
  const descriptions = [...document.querySelectorAll('meta[name="description" i]')].map(item =>
    item.content.trim(),
  );
  output.push(
    obs(
      `seo.${key}.description`,
      descriptions.length === 1 && descriptions[0] ? 'PASS' : 'FAIL',
      descriptions.length === 1 && descriptions[0] ? null : 'Expected exactly one non-empty meta description',
    ),
  );
  const h1 = [...document.querySelectorAll('h1')].map(item => item.textContent.trim());
  output.push(
    obs(
      `seo.${key}.h1`,
      h1.length === 1 && h1[0] ? 'PASS' : 'FAIL',
      h1.length === 1 && h1[0] ? null : `Expected one non-empty h1; found ${h1.length}`,
    ),
  );

  const validatedOrigin = publicOrigin(origin);
  const canonical = [...document.querySelectorAll('link[rel~="canonical" i]')].map(
    item => item.getAttribute('href')?.trim() ?? '',
  );
  output.push(
    !validatedOrigin
      ? canonical.length && hasNonPublicCanonical(canonical)
        ? obs(`seo.${key}.canonical`, 'FAIL', 'Canonical uses a private, local, preview, or invalid origin')
        : obs(
            `seo.${key}.canonical`,
            'BLOCKED',
            origin ? 'PUBLIC_SITE_ORIGIN is invalid or non-public' : 'PUBLIC_SITE_ORIGIN is not configured',
          )
      : obs(
          `seo.${key}.canonical`,
          canonical.length === 1 && canonicalValue(canonical[0], route, validatedOrigin) ? 'PASS' : 'FAIL',
          canonical.length === 1 && canonicalValue(canonical[0], route, validatedOrigin)
            ? null
            : 'Canonical must be one exact public URL for this route',
        ),
  );

  const robots = document.querySelectorAll('meta[name="robots" i], meta[name="googlebot" i]');
  const noindex = [...robots].some(item => /(?:^|[,\s])(?:noindex|none)(?:$|[,\s])/i.test(item.content));
  output.push(
    obs(`seo.${key}.robots`, noindex ? 'FAIL' : 'PASS', noindex ? 'Route is marked noindex' : null),
  );

  const ogUrls = [...document.querySelectorAll('meta[property="og:url" i]')].map(item => item.content.trim());
  output.push(
    !validatedOrigin
      ? ogUrls.length && hasNonPublicCanonical(ogUrls)
        ? obs(`seo.${key}.og-url`, 'FAIL', 'og:url uses a private, local, preview, or invalid origin')
        : obs(
            `seo.${key}.og-url`,
            'BLOCKED',
            origin ? 'PUBLIC_SITE_ORIGIN is invalid or non-public' : 'PUBLIC_SITE_ORIGIN is not configured',
          )
      : obs(
          `seo.${key}.og-url`,
          ogUrls.length === 1 && canonicalValue(ogUrls[0], route, validatedOrigin) ? 'PASS' : 'FAIL',
          ogUrls.length === 1 && canonicalValue(ogUrls[0], route, validatedOrigin)
            ? null
            : 'og:url must match the exact public URL for this route',
        ),
  );

  const missingAlt = [...document.querySelectorAll('img:not([alt])')].length;
  output.push(
    obs(
      `seo.${key}.images`,
      missingAlt ? 'FAIL' : 'PASS',
      missingAlt ? `${missingAlt} image(s) lack alt text` : null,
      { missingAlt },
    ),
  );

  const internal = [];
  const external = [];
  let broken = [];
  for (const anchor of document.querySelectorAll('a[href]')) {
    const href = anchor.getAttribute('href')?.trim();
    if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    try {
      if (!validatedOrigin) {
        internal.push(href);
        continue;
      }
      const url = new URL(href, `${validatedOrigin}${route}`);
      if (url.origin !== validatedOrigin) {
        external.push(url.href);
        continue;
      }
      internal.push(url.pathname);
    } catch {
      broken.push(href);
    }
  }
  if (!validatedOrigin)
    output.push(
      obs(`seo.${key}.links`, 'BLOCKED', 'PUBLIC_SITE_ORIGIN is required to classify and resolve links', {
        internal,
        external,
      }),
    );
  else if (!Array.isArray(expectedRoutes) && !Array.isArray(expectedRoutes?.routes))
    output.push(
      obs(
        `seo.${key}.links`,
        'UNVERIFIED',
        'No authoritative public route manifest was supplied; dynamic routes are not inferred as broken',
        { internal, external },
      ),
    );
  else {
    const routes = Array.isArray(expectedRoutes) ? expectedRoutes : expectedRoutes.routes;
    const known = new Set(routes);
    broken = [
      ...broken,
      ...internal.filter(
        path => !known.has(path) && (Array.isArray(expectedRoutes) || expectedRoutes.complete !== false),
      ),
    ];
    const uncertain = internal.filter(path => !known.has(path) && expectedRoutes?.complete === false);
    const status = broken.length ? 'FAIL' : uncertain.length ? 'UNVERIFIED' : 'PASS';
    output.push(
      obs(
        `seo.${key}.links`,
        status,
        status === 'FAIL'
          ? `Unknown internal route(s): ${[...new Set(broken)].join(', ')}`
          : status === 'UNVERIFIED'
            ? 'Some internal destinations may be dynamic and no complete route catalog is available'
            : null,
        { internal, external },
      ),
    );
  }

  const jsonLdNodes = [...document.querySelectorAll('script[type="application/ld+json" i]')];
  let jsonLdStatus = 'UNVERIFIED';
  let jsonLdReason = 'JSON-LD syntax is valid; semantic relevance and correctness require human review';
  if (!jsonLdNodes.length) {
    jsonLdStatus = 'NOT_APPLICABLE';
    jsonLdReason = JSONLD_NA;
  } else {
    try {
      jsonLdNodes.forEach(node => JSON.parse(node.textContent));
    } catch {
      jsonLdStatus = 'FAIL';
      jsonLdReason = 'Structured data contains malformed JSON';
    }
  }
  output.push(obs(`seo.jsonld.${key}`, jsonLdStatus, jsonLdReason));
  return output;
}

export function inspectSitemap({ xml, origin = null, expectedRoutes = [] }) {
  const validatedOrigin = publicOrigin(origin);
  if (!validatedOrigin)
    return [
      obs(
        'seo.sitemap',
        'BLOCKED',
        origin ? 'PUBLIC_SITE_ORIGIN is invalid or non-public' : 'PUBLIC_SITE_ORIGIN is not configured',
      ),
    ];
  if (typeof xml !== 'string') return [obs('seo.sitemap', 'FAIL', 'Sitemap XML is missing')];
  let document;
  try {
    document = new JSDOM(xml, { contentType: 'application/xml' }).window.document;
  } catch {
    return [obs('seo.sitemap', 'FAIL', 'Sitemap XML is malformed')];
  }
  if (document.querySelector('parsererror')) return [obs('seo.sitemap', 'FAIL', 'Sitemap XML is malformed')];
  const root = document.documentElement;
  if (root?.localName !== 'urlset' || root.namespaceURI !== SITEMAP_NAMESPACE)
    return [obs('seo.sitemap', 'FAIL', 'Sitemap must use the standard urlset root and namespace')];
  for (const child of [...root.children]) {
    const locations = [...child.getElementsByTagNameNS(SITEMAP_NAMESPACE, 'loc')];
    if (child.localName !== 'url' || child.namespaceURI !== SITEMAP_NAMESPACE || locations.length !== 1)
      return [
        obs(
          'seo.sitemap',
          'FAIL',
          'Each sitemap url must contain exactly one loc element in the standard namespace',
        ),
      ];
  }
  const values = [...document.getElementsByTagNameNS('*', 'loc')].map(node => node.textContent.trim());
  const problems = [];
  const seen = new Set();
  const routes = [];
  for (const value of values) {
    try {
      const url = new URL(value);
      if (url.origin !== validatedOrigin || url.search || url.hash) {
        problems.push(`external or non-canonical URL: ${value}`);
        continue;
      }
      if (isNonIndexablePath(url.pathname)) {
        problems.push(`non-indexable route: ${url.pathname}`);
        continue;
      }
      if (seen.has(url.href)) {
        problems.push(`duplicate URL: ${url.href}`);
        continue;
      }
      seen.add(url.href);
      routes.push(url.pathname);
    } catch {
      problems.push(`invalid URL: ${value}`);
    }
  }
  const expected = expectedRoutes.map(route => new URL(route, `${validatedOrigin}/`).pathname);
  const missing = expected.filter(route => !routes.includes(route));
  if (missing.length) problems.push(`missing route(s): ${missing.join(', ')}`);
  return [
    obs('seo.sitemap', problems.length ? 'FAIL' : 'PASS', problems.length ? problems.join('; ') : null, {
      routes,
    }),
  ];
}

export const optionalJsonLdReason = JSONLD_NA;
