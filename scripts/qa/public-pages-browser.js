import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { createProjectsPreviewServer } from '../projects-preview-server.js';
import { browserFixtures } from './browser-fixtures.js';
import { imageLoadFailures } from './image-status.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const routes = [
  { path: '/', selector: '#software-home-title', readySelector: '[data-project-select]' },
  { path: '/fotografia', selector: 'h1', readySelector: '.photo-atlas__select' },
  { path: '/software', selector: '#software-index-title', readySelector: '[data-project-card]' },
  { path: '/software/packlog', selector: '#software-project-title' },
  { path: '/software/photo-portfolio-template', selector: '#software-project-title' },
  { path: '/about', selector: '#about-heading' },
  { path: '/qa-gallery', selector: '#album-title', readySelector: '.photo-grid__item img' },
];
function fixtureResponse(route, body, contentType = 'application/json; charset=utf-8') {
  return route.fulfill({ status: 200, contentType, body: typeof body === 'string' ? body : JSON.stringify(body) });
}

async function installFixtures(context, baseUrl, blockedExternal, blockedRequests, interceptedStylesheets) {
  await context.route('**/*', async (route) => {
    const requestUrl = new URL(route.request().url());
    const pathName = requestUrl.pathname;
    if (requestUrl.origin !== baseUrl) {
      blockedExternal.push(requestUrl.origin);
      if (requestUrl.hostname === 'fonts.googleapis.com') {
        interceptedStylesheets.push(requestUrl.href);
        await route.fulfill({ status: 200, contentType: 'text/css', body: '/* external font stylesheet intentionally omitted in local QA */' });
        return;
      }
      blockedRequests.push(requestUrl.href);
      await route.abort();
      return;
    }
    if (pathName.startsWith('/api/data/')) {
      if (pathName === '/api/data/site') return fixtureResponse(route, browserFixtures.site);
      if (pathName === '/api/data/albums') return fixtureResponse(route, browserFixtures.albums);
      if (pathName === '/api/data/config') return fixtureResponse(route, browserFixtures.config(baseUrl));
      if (pathName === '/api/data/albums/qa-gallery/manifest') return fixtureResponse(route, browserFixtures.manifest);
      return fixtureResponse(route, { error: 'Fixture API not found' });
    }
    if (pathName === '/generated/software/projects-index.json') return fixtureResponse(route, browserFixtures.projects);
    const detail = pathName.match(/^\/generated\/software\/projects\/([a-z0-9-]+)\.json$/);
    if (detail) return fixtureResponse(route, browserFixtures.projectDetails[detail[1]] ?? { error: 'Not found' });
    if (pathName.startsWith('/__qa-images/')) {
      await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: browserFixtures.imageSvg });
      return;
    }
    if (pathName.startsWith('/projects/')) {
      await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: browserFixtures.imageSvg });
      return;
    }
    await route.continue();
  });
}

async function inspectPage(page, routeInfo, viewport, outputDir, report) {
  const url = `${report.origin}${routeInfo.path}`;
  const startedAt = Date.now();
  const pageErrors = [];
  const consoleErrors = [];
  const requestFailures = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('requestfailed', (request) => requestFailures.push({ url: request.url(), error: request.failure()?.errorText ?? 'unknown' }));
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator(routeInfo.readySelector ?? routeInfo.selector).first().waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('img').evaluateAll((images) => images.forEach((image) => { image.loading = 'eager'; }));
  let imageWaitError = null;
  await page.waitForFunction(() => [...document.images].filter((image) => image.getAttribute('src')).every((image) => image.complete), null, { timeout: 5000 })
    .catch((error) => { imageWaitError = error.message; });
  const measurements = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    heading: document.querySelector('h1')?.textContent?.trim() ?? '',
    imageChecks: [...document.images].filter((image) => image.getAttribute('src')).map((image) => ({ src: image.currentSrc || image.src, complete: image.complete, naturalWidth: image.naturalWidth })),
  }));
  const imageFailures = imageLoadFailures(measurements.imageChecks);
  const expectedExternalRequests = new Set([...report.blockedExternalRequests, ...report.interceptedExternalStylesheets]);
  const unexpectedRequestFailures = requestFailures.filter(({ url }) => {
    try { return new URL(url).origin === report.origin || !expectedExternalRequests.has(url); }
    catch { return true; }
  });
  const unclassifiedConsoleErrors = consoleErrors.filter((message) => !/^Failed to load resource: net::ERR_/i.test(message));
  const axe = await new AxeBuilder({ page }).analyze();
  const screenshot = `${routeInfo.path === '/' ? 'home' : routeInfo.path.slice(1).replaceAll('/', '-')}-${viewport.width}x${viewport.height}.png`;
  await page.screenshot({ path: path.join(outputDir, screenshot), fullPage: true });
  const item = {
    route: routeInfo.path, viewport, status: response?.status() ?? null, heading: measurements.heading,
    smoke: response?.ok() && measurements.heading.length > 0 && measurements.scrollWidth <= measurements.clientWidth &&
      imageFailures.length === 0 && imageWaitError === null && pageErrors.length === 0 &&
      unexpectedRequestFailures.length === 0 && unclassifiedConsoleErrors.length === 0,
    overflow: measurements.scrollWidth > measurements.clientWidth,
    imageChecks: measurements.imageChecks,
    imageFailures,
    imageWaitError,
    pageErrors,
    consoleErrors,
    requestFailures,
    unexpectedRequestFailures,
    unclassifiedConsoleErrors,
    axeViolations: axe.violations.map(({ id, impact, description, help, nodes }) => ({
      id, impact, description, help, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    })),
    screenshot,
    durationMs: Date.now() - startedAt,
  };
  report.pages.push(item);
  return item;
}

export async function runPublicPagesQa({ outputDir = path.join(repoRoot, '.superpowers/qa/browser'), strictA11y = false } = {}) {
  const server = await createProjectsPreviewServer({ root: repoRoot, port: 0 });
  let browser;
  const report = { generatedAt: new Date().toISOString(), origin: null, browser: null, pages: [], blockedExternalOrigins: [], blockedExternalRequests: [], interceptedExternalStylesheets: [], errors: [] };
  try {
    await server.listen();
    const resolvedLocal = server.resolvedUrls.local;
    report.origin = new URL(Array.isArray(resolvedLocal) ? resolvedLocal[0] : resolvedLocal).origin;
    const channel = process.env.QA_BROWSER_CHANNEL;
    browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
    report.browser = channel ?? 'playwright-chromium';
    await mkdir(outputDir, { recursive: true });

    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      for (const routeInfo of routes) {
        const context = await browser.newContext({ viewport });
        try {
          await installFixtures(context, report.origin, report.blockedExternalOrigins, report.blockedExternalRequests, report.interceptedExternalStylesheets);
          const page = await context.newPage();
          const item = await inspectPage(page, routeInfo, viewport, outputDir, report);
          if (!item.smoke) report.errors.push(`Smoke failure: ${routeInfo.path} at ${viewport.width}x${viewport.height}`);
          if (routeInfo.path === '/' && viewport.width === 390) {
            await page.locator('[data-project-select]').nth(1).click();
            await page.locator('#home-project-title').getByText('Photo Portfolio Template', { exact: true }).waitFor({ state: 'visible' });
            await page.locator('a.software-home__detail-action[href="/software/photo-portfolio-template"]').waitFor({ state: 'visible' });
            report.homeSelectionAndInternalCta = 'selezione progetto e link interno OK';
          }
          if (routeInfo.path.startsWith('/software/') && viewport.width === 390) {
            const externalActions = await page.locator('.software-project__actions a[href^="http"]').count();
            if (externalActions !== 0) report.errors.push(`Unexpected external demo/store CTA on ${routeInfo.path}`);
          }
          if (routeInfo.path === '/software' && viewport.width === 390) {
            await page.locator('[data-project-card] a[href="/software/packlog"]').click();
            await page.locator('#software-project-title').getByText('PackLog').waitFor({ state: 'visible' });
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.locator('#software-project-title').getByText('PackLog').waitFor({ state: 'visible' });
            await page.locator('a[href="/software"]').first().click();
            await page.locator('#software-index-title').waitFor({ state: 'visible' });
            report.navigation = 'indice → deep link scheda → reload → ritorno OK';
          }
        } catch (error) {
          report.errors.push(`${routeInfo.path} at ${viewport.width}x${viewport.height}: ${error.message}`);
        } finally {
          await context.close();
        }
      }
    }
    report.blockedExternalOrigins = [...new Set(report.blockedExternalOrigins)];
    report.blockedExternalRequests = [...new Set(report.blockedExternalRequests)];
    report.interceptedExternalStylesheets = [...new Set(report.interceptedExternalStylesheets)];
    const seriousAxe = report.pages.flatMap((page) => page.axeViolations)
      .filter(({ impact }) => impact === 'serious' || impact === 'critical');
    report.result = report.errors.length === 0 && (!strictA11y || seriousAxe.length === 0) ? 'PASS' : 'FAIL';
    report.a11y = { baseline: 'informativa; non è il gate A1', violations: report.pages.reduce((sum, page) => sum + page.axeViolations.length, 0), seriousOrCritical: seriousAxe.length };
  } catch (error) {
    report.result = 'FAIL';
    report.errors.push(error.stack ?? error.message);
  } finally {
    if (browser) await browser.close().catch((error) => report.errors.push(`browser.close: ${error.message}`));
    await server.close().catch((error) => report.errors.push(`server.close: ${error.message}`));
    if (report.result !== 'FAIL') report.result = report.errors.length ? 'FAIL' : 'PASS';
    await mkdir(outputDir, { recursive: true });
    await writeFile(path.join(outputDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const strictA11y = process.argv.includes('--strict-a11y');
  runPublicPagesQa({ strictA11y }).then((report) => {
    process.stdout.write(`${JSON.stringify({ result: report.result, browser: report.browser, pages: report.pages.length, errors: report.errors.length, a11y: report.a11y, outputDir: path.join(repoRoot, '.superpowers/qa/browser') }, null, 2)}\n`);
    if (report.result !== 'PASS') process.exitCode = 1;
  }).catch((error) => {
    process.stderr.write(`${error.stack ?? error.message}\n`);
    process.exitCode = 1;
  });
}
