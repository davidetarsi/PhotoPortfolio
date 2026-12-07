/**
 * The share image of the site (og:image of /fotografia and /contatti): a 1200 × 630 JPEG
 * of the photography chart, photographed from custom/photography/og/share.html.
 *
 *   npm run og:build   renders public/og/carta-nautica.jpg and its signature
 *   npm run og:check   fails when the chart, the share card or the title words changed
 *                      after the last og:build (runs in prebuild, needs no browser)
 */
import { createHash } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const IMAGE_PATH = 'public/og/carta-nautica.jpg';
// Next to the share card, not in public/: the signature is not part of the site.
export const SIGNATURE_PATH = 'custom/photography/og/share-image.signature.json';
export const SHARE_PAGE = '/custom/photography/og/share.html';
const MAX_BYTES = 300 * 1024;
const STALE = 'Anteprima di condivisione non aggiornata: npm run og:build.';

/** Files whose change changes the picture. */
export const SHARE_INPUT_FILES = Object.freeze([
  'custom/photography/geo/generated/open-sea.json',
  'custom/photography/geo/generated/islands.json',
  'custom/data/atlas-map.config.js',
  'custom/photography/og/ShareCard.jsx',
  'custom/photography/og/share-card.css',
  'custom/photography/og/share-entry.jsx',
  'custom/photography/AtlasArtwork.jsx',
  'custom/photography/photo-atlas.css',
  'custom/photography/paper/torn.js',
  'custom/design-system/themes.css',
]);

/**
 * Everything the picture is made of: the input files and the words of the title block.
 * @param {string} root - Repository root.
 * @param {{name: string, eyebrow: string}} words - Not the bio: the image leaves it out, since
 *   it changes from the dashboard and the shared link shows it under the image.
 * @returns {Promise<Record<string, string>>}
 */
export async function shareInputs(root, words) {
  const inputs = {};
  for (const file of SHARE_INPUT_FILES) inputs[file] = await readFile(join(root, file), 'utf8');
  return { ...inputs, 'words:name': words.name, 'words:eyebrow': words.eyebrow };
}

/** sha256 of the inputs, in a fixed key order. */
export function inputsHash(inputs) {
  const ordered = Object.keys(inputs)
    .sort()
    .map(key => [key, inputs[key]]);
  return createHash('sha256').update(JSON.stringify(ordered)).digest('hex');
}

/**
 * @param {{stored: {inputsHash?: string}|null, current: string, imageExists: boolean}} state
 * @returns {{ok: boolean, message: string}}
 */
export function checkShareImage({ stored, current, imageExists }) {
  if (!imageExists || stored?.inputsHash !== current) return { ok: false, message: STALE };
  return { ok: true, message: 'Anteprima di condivisione aggiornata.' };
}

async function siteWords(root) {
  const { siteConfig } = await import(pathToFileURL(join(root, 'config/site.config.js')).href);
  const { personalTexts } = await import(pathToFileURL(join(root, 'custom/texts.it.js')).href);
  return { name: siteConfig.name, eyebrow: personalTexts.photography.atlas.eyebrow };
}

async function currentHash(root) {
  return inputsHash(await shareInputs(root, await siteWords(root)));
}

async function check(root) {
  const stored = await readFile(join(root, SIGNATURE_PATH), 'utf8')
    .then(JSON.parse)
    .catch(() => null);
  const imageExists = await stat(join(root, IMAGE_PATH)).then(
    () => true,
    () => false,
  );
  const result = checkShareImage({ stored, current: await currentHash(root), imageExists });
  (result.ok ? console.log : console.error)(result.message);
  if (!result.ok) process.exitCode = 1;
}

async function build(root) {
  const { createServer } = await import('vite');
  const { chromium } = await import('playwright');
  const server = await createServer({ root, server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const { port } = server.httpServer.address();
  // PLAYWRIGHT_NO_SANDBOX=1 where Chromium cannot use its sandbox (containers).
  const browser = await chromium.launch({ chromiumSandbox: process.env.PLAYWRIGHT_NO_SANDBOX !== '1' });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${port}${SHARE_PAGE}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-share-ready]', { timeout: 30_000 });
    const image = await page.screenshot({
      type: 'jpeg',
      quality: 82,
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
    if (image.byteLength > MAX_BYTES)
      throw new Error(`L'anteprima pesa ${image.byteLength} byte, oltre i ${MAX_BYTES}.`);
    await writeFile(join(root, IMAGE_PATH), image);
    await writeFile(
      join(root, SIGNATURE_PATH),
      `${JSON.stringify({ inputsHash: await currentHash(root) }, null, 2)}\n`,
    );
    console.log(`Scritta ${IMAGE_PATH} (${image.byteLength} byte).`);
  } finally {
    await browser.close();
    await server.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  await (process.argv.includes('--check') ? check(root) : build(root));
}
