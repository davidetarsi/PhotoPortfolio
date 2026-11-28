import { installFixtures } from '../public-pages-browser.js';
import { waitForPhotographyReadiness } from '../page-readiness.js';

function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

export async function prepareVisualPage({ page, context, origin, scenario = {}, route, viewport }) {
  requireCheck(
    page && context && typeof origin === 'string' && origin.startsWith('http://127.0.0.1:'),
    'Visual page requires the loopback preview origin and Playwright page/context',
  );
  requireCheck(
    typeof route === 'string' && route.startsWith('/') && !route.startsWith('//'),
    'Visual route must be an absolute local path',
  );
  requireCheck(
    viewport && Number.isInteger(viewport.width) && Number.isInteger(viewport.height),
    'Visual viewport is malformed',
  );
  await page.setViewportSize(viewport);
  const external = [];
  const blockedRequests = [];
  const interceptedStylesheets = [];
  await installFixtures(context, origin, external, blockedRequests, interceptedStylesheets, scenario);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(new URL(route, origin).href, { waitUntil: 'domcontentloaded' });
  if (route === '/fotografia') await waitForPhotographyReadiness(page, viewport);
  else await page.locator('main').waitFor({ state: 'visible', timeout: 15000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map(async image => {
        image.loading = 'eager';
        if (!image.complete)
          await new Promise((resolve, reject) => {
            image.addEventListener('load', resolve, { once: true });
            image.addEventListener(
              'error',
              () => reject(new Error(`Visual image failed: ${image.currentSrc || image.src}`)),
              { once: true },
            );
          });
        if (image.naturalWidth === 0)
          throw new Error(`Visual image failed: ${image.currentSrc || image.src}`);
        await image.decode();
      }),
    );
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  return { page, viewport, route, blockedExternal: external, blockedRequests, interceptedStylesheets };
}

export async function openVisualAlbum(page) {
  const showCatalog = page.locator('[data-all-series]').first();
  await showCatalog.waitFor({ state: 'visible', timeout: 10000 });
  await showCatalog.click();
  const catalog = page.locator('#photo-albums');
  await catalog.waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForFunction(() => document.activeElement?.id === 'photo-albums-title', null, {
    timeout: 10000,
  });
  const opener = catalog.locator('.photo-atlas__print-link').first();
  await opener.waitFor({ state: 'visible', timeout: 10000 });
  await opener.click();
  const dialog = page.locator('#photo-atlas-album');
  await dialog.waitFor({ state: 'visible', timeout: 10000 });
  return dialog;
}
