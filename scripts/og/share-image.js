/**
 * The share images of the site, 1200 × 630 JPEGs: the photography chart (og:image of /fotografia
 * and /contatti) and the board (/software and the projects without photos), each photographed
 * from its share.html.
 *
 *   npm run og:build   renders the stale ones to public/og/, with their signatures (--all: every one)
 *   npm run og:check   fails when a drawing, a share card or the title words changed after the
 *                      last og:build (runs in prebuild, needs no browser)
 */
import { createHash } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX_BYTES = 300 * 1024;
const STALE = 'Anteprima di condivisione non aggiornata: npm run og:build.';

/**
 * Every picture: where it goes, the page it is photographed from, its signature (next to the
 * share card, not in public/: it is not part of the site) and the files that change it.
 */
export const SHARE_IMAGES = Object.freeze([
  {
    image: 'public/og/carta-nautica.jpg',
    signature: 'custom/photography/og/share-image.signature.json',
    page: '/custom/photography/og/share.html',
    eyebrow: texts => texts.photography.atlas.eyebrow,
    files: [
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
    ],
  },
  {
    image: 'public/og/scheda-software.jpg',
    signature: 'custom/software/og/share-image.signature.json',
    page: '/custom/software/og/share.html',
    eyebrow: texts => texts.software.board.eyebrow,
    files: [
      'custom/software/board/generated/board-desktop.svg',
      'custom/software/board/generated/traces.json',
      'custom/software/board/Board.jsx',
      'custom/software/board/board.css',
      'custom/software/og/ShareCard.jsx',
      'custom/software/og/share-card.css',
      'custom/software/og/share-entry.jsx',
      'custom/design-system/themes.css',
    ],
  },
]);

/**
 * Everything the picture is made of: the input files and the words of the title block.
 * @param {string} root - Repository root.
 * @param {string[]} files
 * @param {{name: string, eyebrow: string}} words - Not the bio: the image leaves it out, since
 *   it changes from the dashboard and the shared link shows it under the image.
 * @returns {Promise<Record<string, string>>}
 */
export async function shareInputs(root, files, words) {
  const inputs = {};
  for (const file of files) inputs[file] = await readFile(join(root, file), 'utf8');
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

async function currentHash(root, { files, eyebrow }) {
  const { siteConfig } = await import(pathToFileURL(join(root, 'config/site.config.js')).href);
  const { personalTexts } = await import(pathToFileURL(join(root, 'custom/texts.it.js')).href);
  return inputsHash(
    await shareInputs(root, files, { name: siteConfig.name, eyebrow: eyebrow(personalTexts) }),
  );
}

async function state(root, share) {
  const stored = await readFile(join(root, share.signature), 'utf8')
    .then(JSON.parse)
    .catch(() => null);
  const imageExists = await stat(join(root, share.image)).then(
    () => true,
    () => false,
  );
  return checkShareImage({ stored, current: await currentHash(root, share), imageExists });
}

async function check(root) {
  for (const share of SHARE_IMAGES) {
    const { ok, message } = await state(root, share);
    (ok ? console.log : console.error)(`${share.image}: ${message}`);
    if (!ok) process.exitCode = 1;
  }
}

async function photograph(browser, base, root, share) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(`${base}${share.page}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-share-ready]', { timeout: 30_000 });
  const image = await page.screenshot({
    type: 'jpeg',
    quality: 82,
    clip: { x: 0, y: 0, width: 1200, height: 630 },
  });
  await page.close();
  if (image.byteLength > MAX_BYTES)
    throw new Error(`L'anteprima pesa ${image.byteLength} byte, oltre i ${MAX_BYTES}.`);
  await writeFile(join(root, share.image), image);
  await writeFile(
    join(root, share.signature),
    `${JSON.stringify({ inputsHash: await currentHash(root, share) }, null, 2)}\n`,
  );
  console.log(`Scritta ${share.image} (${image.byteLength} byte).`);
}

async function build(root, { all }) {
  const stale = [];
  for (const share of SHARE_IMAGES) if (all || !(await state(root, share)).ok) stale.push(share);
  if (stale.length === 0) {
    console.log('Anteprime di condivisione già aggiornate.');
    return;
  }
  const { createServer } = await import('vite');
  const { chromium } = await import('playwright');
  const server = await createServer({ root, server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const { port } = server.httpServer.address();
  // PLAYWRIGHT_NO_SANDBOX=1 where Chromium cannot use its sandbox (containers).
  const browser = await chromium.launch({ chromiumSandbox: process.env.PLAYWRIGHT_NO_SANDBOX !== '1' });
  try {
    for (const share of stale) await photograph(browser, `http://127.0.0.1:${port}`, root, share);
  } finally {
    await browser.close();
    await server.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  await (process.argv.includes('--check')
    ? check(root)
    : build(root, { all: process.argv.includes('--all') }));
}
