import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const PAGE_HEADS_FILE = 'page-heads.json';

const LIVE = /\{\{SITE_(?:NAME|BIO)\}\}/;
const ANY_PLACEHOLDER = /\{\{[A-Z_]+\}\}/;

const FIELDS = [
  ['title', /<title>([\s\S]*?)<\/title>/],
  ['description', /<meta\b[^>]*\bname="description"[^>]*\bcontent="([^"]*)"/],
  ['ogTitle', /<meta\b[^>]*\bproperty="og:title"[^>]*\bcontent="([^"]*)"/],
  ['ogDescription', /<meta\b[^>]*\bproperty="og:description"[^>]*\bcontent="([^"]*)"/],
];

// The Worker escapes the filled text again: the template must hold plain text.
function unescapeHtml(text) {
  return text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');
}

/**
 * The texts of a page's head written with {{SITE_NAME}} or {{SITE_BIO}} and no other
 * placeholder: the Worker fills them with the name and bio saved from the dashboard.
 * @param {string} html - The page's source, placeholders not yet replaced.
 * @returns {{title?: string, description?: string, ogTitle?: string, ogDescription?: string}}
 */
export function headTemplates(html) {
  const head = html.split('</head>')[0];
  const templates = {};
  for (const [field, pattern] of FIELDS) {
    const text = head.match(pattern)?.[1]?.trim();
    if (!text || !LIVE.test(text)) continue;
    if (ANY_PLACEHOLDER.test(text.replace(new RegExp(LIVE.source, 'g'), ''))) continue;
    templates[field] = unescapeHtml(text);
  }
  return templates;
}

/**
 * The single pages whose head follows the dashboard, by public path.
 * @param {Array<object>} pages - Output of validateCustomPages.
 * @param {(file: string) => string | Promise<string>} read - Reads a page's source.
 * @returns {Promise<Record<string, {file: string}>>}
 */
export async function pageHeads(pages, read) {
  const heads = {};
  for (const page of pages) {
    if (page.kind !== 'single') continue;
    const templates = headTemplates(await read(page.html));
    if (Object.keys(templates).length) heads[page.path] = { file: `/${page.outFile}`, ...templates };
  }
  return heads;
}

/** Emits page-heads.json next to the pages, at build time only (src/worker/page-heads.js). */
export function pageHeadsPlugin(pages, { root }) {
  return {
    name: 'page-heads',
    apply: 'build',
    async generateBundle() {
      const heads = await pageHeads(pages, file => readFile(resolve(root, file), 'utf8'));
      this.emitFile({
        type: 'asset',
        fileName: PAGE_HEADS_FILE,
        source: `${JSON.stringify(heads, null, 2)}\n`,
      });
    },
  };
}
