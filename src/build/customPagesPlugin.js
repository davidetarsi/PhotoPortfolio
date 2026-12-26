import { expandCollection, reservedSlugsOf } from './customPages.js';
import { injectPageMeta } from './injectPageMeta.js';
import { injectPublicPageSeo } from './publicPageSeo.js';
import { validatePublicSiteOrigin } from '../shared/public-site-origin.js';

const VIRTUAL_ID = 'virtual:custom-pages';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

// Vite writes the module scripts anew and drops the attribute, so it cannot be in the page's HTML.
const blockRendering = html =>
  html.replaceAll('<script type="module"', '<script type="module" blocking="render"');

/**
 * Builds the pages of custom/pages.config.js at their public path and tells the
 * dashboard which first segments they take (virtual:custom-pages).
 *
 * @param {Array<object>} pages - Output of validateCustomPages; [] when there is no config.
 */
export function customPagesPlugin(pages, options = {}) {
  const hasSeoOption = options.publicSiteOrigin !== undefined;
  const publicSiteOrigin = hasSeoOption ? validatePublicSiteOrigin(options.publicSiteOrigin) : undefined;
  return {
    name: 'custom-pages',
    enforce: 'post',
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },
    load(id) {
      return id === RESOLVED_ID
        ? `export const CUSTOM_PAGE_SLUGS = ${JSON.stringify(reservedSlugsOf(pages))};`
        : null;
    },
    generateBundle: {
      // After Vite's HTML generation: the built page assets exist only from that point.
      order: 'post',
      async handler(_options, bundle) {
        for (const page of pages) {
          const built = bundle[page.html];
          if (!built || built.type !== 'asset')
            this.error(`custom/pages.config.js: ${page.html} was not built.`);
          const source = page.renderBlocking ? blockRendering(String(built.source)) : String(built.source);
          delete bundle[page.html];
          if (page.kind === 'single') {
            const output = hasSeoOption
              ? injectPublicPageSeo(source, {
                  origin: publicSiteOrigin,
                  path: page.path,
                  ...(page.image === undefined ? {} : { image: page.image }),
                })
              : source;
            this.emitFile({ type: 'asset', fileName: page.outFile, source: output });
            continue;
          }
          const entries = typeof page.entries === 'function' ? await page.entries() : page.entries;
          for (const { outFile, meta, url } of expandCollection(page, entries)) {
            let output = injectPageMeta(source, meta);
            if (hasSeoOption) {
              output = injectPublicPageSeo(output, {
                origin: publicSiteOrigin,
                path: url,
                image: meta.PAGE_IMAGE,
              });
            }
            this.emitFile({ type: 'asset', fileName: outFile, source: output });
          }
        }
      },
    },
  };
}
