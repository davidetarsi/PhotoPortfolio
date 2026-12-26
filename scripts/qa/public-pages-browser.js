import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { chromium, webkit } from 'playwright';
import { createSitePreviewServer } from './site-preview-server.js';
import { browserFixtures } from './browser-fixtures.js';
import { classifyConsoleErrors } from './browser-assertions.js';
import { imageLoadFailures } from './image-status.js';
import { performanceMetrics } from './performance-metrics.js';
import { inspectPhotographyAtlas, waitForPhotographyTheme } from './photography-overlays.js';
import { inspectPhotographyGeography } from './photography-geography.js';
import { makeCompositionFixtures } from './composition-fixtures.js';
import { atlasMapConfig } from '../../custom/data/atlas-map.config.js';
import { createWideCases, createZoomCases, readOptionValues, selectQaCases } from './viewport-cases.js';
import { waitForPhotographyReadiness } from './page-readiness.js';
import { keyboardTraversalKey, launchOptions } from './browser-launch.js';
import { runJourneys } from './journeys.js';
import { journeyReportForLiveAggregation, requiredJourneyFailures } from './quality/browser-adapter.js';

// The first photo of the first project of the fixtures.
const PROJECT_PHOTO = '/__demo-images/_collections/software/valigia/insieme.webp';
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const defaultOutputDir = path.join(repoRoot, '.superpowers/qa/photography-f2');
const routes = [
  {
    path: '/fotografia',
    selector: 'h1',
    readySelector: '.photo-atlas__chart + #photo-albums, [data-atlas-stage]',
  },
  { path: '/software', selector: '#board-title', readySelector: '#progetti [data-project]' },
  { path: '/software/valigia', selector: '#software-project-title' },
  { path: '/software/modello', selector: '#software-project-title' },
  { path: '/contatti', selector: '#contact-heading' },
  {
    path: '/qa-photo-1',
    selector: '#photo-atlas-album-title',
    readySelector: '#photo-atlas-album .photo-grid__item img',
  },
];
function fixtureResponse(route, body, contentType = 'application/json; charset=utf-8', status = 200) {
  return route.fulfill({ status, contentType, body: typeof body === 'string' ? body : JSON.stringify(body) });
}

function recordJourneyRun({ report, catalog, route, scenario, viewport, journey, requiredFlowIds = null }) {
  const entry = {
    engine: report.engine,
    browser: report.browser,
    browserVersion: report.browserVersion,
    route,
    scenario,
    viewport,
    ...journey,
  };
  report.journeys = report.journeys ?? [];
  report.journeys.push(entry);
  const sourceCase = `journey@${viewport.width}x${viewport.height}:${scenario}`;
  const runCatalog = requiredFlowIds
    ? { ...catalog, checks: catalog.checks.filter(check => requiredFlowIds.includes(check.flowId)) }
    : catalog;
  const liveReport = journeyReportForLiveAggregation(report);
  const failures = requiredJourneyFailures({
    report: liveReport,
    catalog: runCatalog,
    engine: report.engine,
    route,
    scenario,
    viewport,
  });
  if (
    !runCatalog.checks.some(
      check =>
        check.area === 'journeys' &&
        check.required &&
        check.engines?.includes(report.engine) &&
        check.route === route &&
        check.sourceCase === sourceCase,
    ) &&
    scenario !== 'journey-negative-target'
  )
    report.errors.push(`No required QX2 catalog checks found for ${route} (${sourceCase})`);
  for (const failure of failures) {
    report.errors.push(`Required journey ${failure.checkId} is ${failure.status}: ${failure.reason}`);
  }
}

export async function installFixtures(
  context,
  baseUrl,
  blockedExternal,
  blockedRequests,
  interceptedStylesheets,
  scenario = {},
) {
  const software = browserFixtures.makeSoftwareFixture({
    count: scenario.projectCount,
    longTitles: scenario.longTitles ?? false,
  });
  const gallery = browserFixtures.makePhotographyFixtures(scenario.albumCount ?? 1, {
    longTitles: scenario.longAlbumTitles ?? false,
    coverMode:
      scenario.albumCover === 'missing' ? 'missing' : scenario.albumCover === 'broken' ? 'broken' : 'mixed',
    manifestMode: scenario.manifestMode ?? 'ready',
  });
  const fixtureHits = { composition: 0, manifests: {}, images: {} };
  const expectedScenarioResourceUrls = new Set();
  if (scenario.projectPhoto) expectedScenarioResourceUrls.add(new URL(PROJECT_PHOTO, baseUrl).href);
  if (scenario.albumCover) {
    for (const album of gallery.albums.albums.slice(0, 3)) {
      if (album.coverName)
        expectedScenarioResourceUrls.add(
          new URL(`/__demo-images/${album.slug}/${album.coverName}`, baseUrl).href,
        );
    }
  }
  if (scenario.apiMode === 'error') {
    const apiPath =
      scenario.projectCount !== undefined ? '/api/data/collections/software' : '/api/data/albums';
    expectedScenarioResourceUrls.add(new URL(apiPath, baseUrl).href);
  }
  let releaseSlow;
  const slowGate =
    scenario.apiMode === 'slow'
      ? new Promise(resolve => {
          releaseSlow = resolve;
        })
      : Promise.resolve();
  let releaseSlowManifest;
  const slowManifestGate =
    scenario.manifestMode === 'slow-a-b'
      ? new Promise(resolve => {
          releaseSlowManifest = resolve;
        })
      : Promise.resolve();
  await context.route('**/*', async route => {
    const requestUrl = new URL(route.request().url());
    const pathName = requestUrl.pathname;
    if (requestUrl.origin !== baseUrl) {
      blockedExternal.push(requestUrl.origin);
      if (requestUrl.hostname === 'fonts.googleapis.com') {
        interceptedStylesheets.push(requestUrl.href);
        await route.fulfill({
          status: 200,
          contentType: 'text/css',
          body: '/* external font stylesheet intentionally omitted in local QA */',
        });
        return;
      }
      blockedRequests.push(requestUrl.href);
      await route.abort();
      return;
    }
    if (pathName.startsWith('/api/data/')) {
      if (pathName === '/api/data/site') return fixtureResponse(route, gallery.site);
      if (pathName === '/api/data/albums') {
        if (scenario.apiMode === 'error')
          return fixtureResponse(
            route,
            { error: 'QA fixture error' },
            'application/json; charset=utf-8',
            503,
          );
        if (scenario.apiMode === 'slow') await slowGate;
        return fixtureResponse(route, gallery.albums);
      }
      if (pathName === '/api/data/config')
        return fixtureResponse(route, {
          ...gallery.config,
          r2PublicUrl: scenario.noImageUrl ? null : `${baseUrl}/__demo-images`,
        });
      if (pathName === '/api/data/collections/software') {
        if (scenario.apiMode === 'error' && scenario.projectCount !== undefined)
          return fixtureResponse(
            route,
            { error: 'QA fixture error' },
            'application/json; charset=utf-8',
            503,
          );
        if (scenario.apiMode === 'slow') await slowGate;
        return fixtureResponse(route, software.doc);
      }
      const manifestMatch = pathName.match(/^\/api\/data\/albums\/([a-z0-9-]+)\/manifest$/);
      if (manifestMatch) {
        fixtureHits.manifests[manifestMatch[1]] = (fixtureHits.manifests[manifestMatch[1]] ?? 0) + 1;
        if (scenario.manifestMode === 'slow-a-b' && manifestMatch[1] === 'qa-photo-1') await slowManifestGate;
        const manifest = gallery.manifests.get(manifestMatch[1]);
        return manifest === null
          ? fixtureResponse(route, { error: 'Manifest unavailable' }, 'application/json; charset=utf-8', 503)
          : fixtureResponse(
              route,
              manifest ?? { error: 'Fixture manifest not found' },
              'application/json; charset=utf-8',
              manifest ? 200 : 404,
            );
      }
      return fixtureResponse(route, { error: 'Fixture API not found' });
    }
    if (pathName.startsWith('/__qa-images/')) {
      if (scenario.albumCover === 'broken' && expectedScenarioResourceUrls.has(requestUrl.href)) {
        await route.abort();
        return;
      }
      await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: browserFixtures.imageSvg });
      return;
    }
    if (pathName.startsWith('/__demo-images/')) {
      if (pathName === PROJECT_PHOTO && scenario.projectPhoto === 'missing')
        return fixtureResponse(route, '', 'image/svg+xml', 404);
      if (pathName === PROJECT_PHOTO && scenario.projectPhoto === 'broken') {
        await route.abort();
        return;
      }
      const image = gallery.images.get(pathName) ?? software.images.get(pathName);
      fixtureHits.images[pathName] = (fixtureHits.images[pathName] ?? 0) + 1;
      if (!image || (scenario.albumCover === 'broken' && /\/cover-[^/]+\.webp$/.test(pathName))) {
        await route.abort();
        return;
      }
      await route.fulfill({ status: 200, contentType: image.contentType, body: image.bytes });
      return;
    }
    if (scenario.compositionMode && pathName.endsWith('/photography-layout.config.js')) {
      fixtureHits.composition += 1;
      return route.fulfill({
        status: 200,
        contentType: 'text/javascript; charset=utf-8',
        body: `export const albumComposition = ${JSON.stringify(makeCompositionFixtures(scenario.compositionMode))};`,
      });
    }
    if (scenario.galleryMountFail && pathName.endsWith('/src/components/AlbumGallery.js')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/javascript; charset=utf-8',
        body: 'export function mountAlbumGallery(){ return Promise.reject(new Error("local QA gallery mount failure")); }',
      });
    }
    await route.continue();
  });
  return {
    releaseSlow: releaseSlow ?? (() => {}),
    releaseSlowManifest: releaseSlowManifest ?? (() => {}),
    expectedScenarioResourceUrls,
    fixtureHits,
    gallery,
  };
}

/** The board: its texts stay inside their chip, and its menu opens, closes and has no violations. */
async function inspectBoard(page, scenario) {
  const problems = await page.evaluate(
    expected => {
      const found = [];
      const chips = [...document.querySelectorAll('a[data-board-chip]')];
      if (chips.length !== expected) found.push(`${chips.length} featured projects, not ${expected}`);
      for (const chip of chips) {
        const body = chip.querySelector('.board-chip__body');
        if (body.scrollHeight > body.clientHeight || body.scrollWidth > body.clientWidth)
          found.push(`${chip.dataset.boardChip} does not hold its text`);
      }
      return found;
    },
    scenario.apiMode === 'error' ? 0 : Math.min(3, scenario.projectCount ?? 3),
  );
  const button = page.locator('[data-board-menu]');
  await button.click();
  await page.locator('dialog#board-menu[open] .board-sheet__traces').waitFor({ state: 'visible' });
  const axe = await new AxeBuilder({ page }).analyze();
  await page.keyboard.press('Escape');
  await page.locator('dialog#board-menu').waitFor({ state: 'detached' });
  if (!(await button.evaluate(element => element === document.activeElement)))
    problems.push('the menu did not give the focus back');
  return {
    problems,
    axeViolations: axe.violations.map(({ id, impact, description, help, nodes }) => ({
      id: `board-menu:${id}`,
      impact,
      description,
      help,
      nodes: nodes.length,
    })),
  };
}

async function inspectPage(
  page,
  routeInfo,
  viewport,
  outputDir,
  report,
  scenarioName,
  scenario,
  releaseSlow,
  journeyCatalog,
) {
  const url = `${report.origin}${routeInfo.path}`;
  const startedAt = Date.now();
  const pageErrors = [];
  const consoleErrors = [];
  const requestFailures = [];
  const httpFailures = [];
  const diagnostics = {
    phase: 'navigation',
    route: routeInfo.path,
    viewport,
    pageErrors,
    consoleErrors,
    requestFailures,
    httpFailures,
  };
  page.__qaDiagnostics = diagnostics;
  let loadingStateObserved = false;
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error')
      consoleErrors.push({ text: message.text(), url: message.location().url ?? '' });
  });
  page.on('requestfailed', request =>
    requestFailures.push({ url: request.url(), error: request.failure()?.errorText ?? 'unknown' }),
  );
  page.on('response', resource => {
    if (resource.status() >= 400) httpFailures.push({ url: resource.url(), status: resource.status() });
  });
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  diagnostics.phase = 'route readiness';
  if (scenario.apiMode === 'slow') {
    await page
      .getByText(/Caricamento|Sto caricando/i)
      .first()
      .waitFor({ state: 'visible', timeout: 5000 });
    loadingStateObserved = true;
    if (routeInfo.path === '/fotografia') {
      const menu = page.locator('[data-compass-menu]');
      await menu.waitFor({ state: 'visible' });
      await menu.focus();
      await page.keyboard.press('Enter');
      const dialog = page.locator('dialog#photo-atlas-menu[open]');
      await dialog.waitFor({ state: 'visible' });
      const loadingLinks = await dialog.locator('nav[aria-label="Navigazione principale"] a').count();
      if (loadingLinks !== 3)
        throw new Error(
          `Photography menu unavailable during slow load: expected 3 links, found ${loadingLinks}`,
        );
      await page.keyboard.press('Escape');
      if (!(await menu.evaluate(el => el === document.activeElement)))
        throw new Error('Compass focus not restored during slow load');
      if (scenarioName === 'journey-photo-loading') {
        const journey = await runJourneys({
          page,
          baseUrl: report.origin,
          engine: report.engine,
          scenario: { ...scenario, name: scenarioName, flow: 'photo-state' },
        });
        recordJourneyRun({
          report,
          catalog: journeyCatalog,
          route: routeInfo.path,
          scenario: scenarioName,
          viewport,
          journey,
        });
        // The journey intentionally opens the catalogue, which scrolls the map
        // stage. Restore the original route viewport before the readiness probe.
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 3000 });
      }
    }
    releaseSlow();
  }
  await page
    .locator(routeInfo.readySelector ?? routeInfo.selector)
    .first()
    .waitFor({ state: 'visible', timeout: 15000 });
  if (routeInfo.path === '/fotografia')
    await page.waitForFunction(
      () => {
        const statusTitle =
          document.querySelector('#photo-albums .personal-status h2')?.textContent?.trim() ?? '';
        return (
          Boolean(document.querySelector('#photo-albums .photo-atlas__print-link')) ||
          (Boolean(statusTitle) && !/Caricamento delle serie/i.test(statusTitle))
        );
      },
      null,
      { timeout: 10000 },
    );
  if (routeInfo.path === '/fotografia') {
    diagnostics.phase = 'photography geometry readiness';
    if (scenario.missingSvgFailure)
      await page.locator('.photo-atlas__cartography').evaluate(svg => svg.remove());
    if (scenario.rafStallFailure)
      await page.evaluate(() => {
        window.requestAnimationFrame = () => 0;
      });
    if (scenario.geometryFailure)
      await page.evaluate(() => {
        const layer = document.querySelector('.photo-atlas__cartography [data-geographic-layer]');
        const original = layer?.getScreenCTM?.bind(layer);
        let offset = 0;
        if (layer && original)
          layer.getScreenCTM = () => {
            const matrix = original();
            matrix.e += offset++ % 2 ? 0.25 : 0;
            return matrix;
          };
      });
    if (scenario.geometryDelay) {
      await page.locator('.photo-atlas__cartography').waitFor({ state: 'visible', timeout: 5000 });
      const probeStarted = await page.evaluate(() => {
        const layer = document.querySelector('.photo-atlas__cartography [data-geographic-layer]');
        if (!layer?.getScreenCTM) return false;
        const original = layer.getScreenCTM.bind(layer);
        layer.getScreenCTM = () => null;
        window.__qaGeometryDelayProbe = {
          applied: true,
          geometryUnavailable: layer.getScreenCTM() === null,
          released: false,
          geometryAvailableAfterRelease: false,
        };
        setTimeout(() => {
          layer.getScreenCTM = original;
          window.__qaGeometryDelayProbe.released = true;
          window.__qaGeometryDelayProbe.geometryAvailableAfterRelease = Boolean(layer.getScreenCTM());
        }, 150);
        return window.__qaGeometryDelayProbe.geometryUnavailable;
      });
      if (!probeStarted) throw new Error('Delayed-geometry probe did not make the CTM unavailable');
    }
    const recordReadiness = async (phase, expectedViewport = viewport) => {
      const readiness = await waitForPhotographyReadiness(page, expectedViewport);
      report.photographyReadiness = report.photographyReadiness ?? [];
      report.photographyReadiness.push({
        route: routeInfo.path,
        viewport: expectedViewport,
        scenario: scenarioName,
        phase,
        ...readiness,
      });
      return readiness;
    };
    const coldReadiness = await recordReadiness('cold');
    if (scenario.geometryFailure && coldReadiness.stableFrames >= 4)
      throw new Error('Controlled geometry failure did not fail readiness');
    if (scenario.geometryDelay) {
      const probe = await page.evaluate(() => window.__qaGeometryDelayProbe);
      if (
        !probe?.applied ||
        !probe.geometryUnavailable ||
        !probe.released ||
        !probe.geometryAvailableAfterRelease ||
        coldReadiness.elapsedMs < 100
      ) {
        throw new Error(
          `Delayed geometry transition was not observed: ${JSON.stringify({ probe, elapsedMs: coldReadiness.elapsedMs })}`,
        );
      }
      report.geometryDelayProbe = {
        scenario: scenarioName,
        ctmUnavailableThenAvailable: true,
        elapsedMs: coldReadiness.elapsedMs,
      };
    }
    if (scenario.resizeReload) {
      const resizedViewport = { width: 1440, height: 900 };
      await page.setViewportSize(resizedViewport);
      await recordReadiness('resized', resizedViewport);
      await page.setViewportSize(viewport);
      await recordReadiness('restored');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page
        .locator(routeInfo.readySelector ?? routeInfo.selector)
        .first()
        .waitFor({ state: 'visible', timeout: 15000 });
      await recordReadiness('reloaded');
    }
    await page.evaluate(() => document.activeElement?.blur());
    const viewportScreenshot = `${scenarioName}-${viewport.width}x${viewport.height}-viewport.png`;
    await page.screenshot({ path: path.join(outputDir, viewportScreenshot) });
    diagnostics.viewportScreenshot = viewportScreenshot;
  }
  diagnostics.phase = 'image readiness';
  await page.locator('img').evaluateAll(images =>
    images.forEach(image => {
      image.loading = 'eager';
    }),
  );
  let imageWaitError = null;
  await page
    .waitForFunction(
      () => {
        const images = [...document.images].filter(image => image.getAttribute('src'));
        const signature = images.map(image => image.currentSrc || image.src).join('\n');
        if (window.__qaImageSignature !== signature) {
          window.__qaImageSignature = signature;
          window.__qaImageStableFrames = 0;
        } else window.__qaImageStableFrames = (window.__qaImageStableFrames ?? 0) + 1;
        return (
          window.__qaImageStableFrames >= 4 && images.every(image => image.complete && image.naturalWidth > 0)
        );
      },
      null,
      { timeout: 10000 },
    )
    .catch(error => {
      imageWaitError = error.message;
    });
  const measurements = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    heading: document.querySelector('h1')?.textContent?.trim() ?? '',
    imageChecks: [...document.images]
      .filter(image => image.getAttribute('src'))
      .map(image => ({
        src: image.currentSrc || image.src,
        complete: image.complete,
        naturalWidth: image.naturalWidth,
      })),
  }));
  const performance = await page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0];
    return {
      navigation: navigation
        ? {
            startTime: navigation.startTime,
            domContentLoadedEventEnd: navigation.domContentLoadedEventEnd,
            loadEventEnd: navigation.loadEventEnd,
            transferSize: navigation.transferSize,
          }
        : { startTime: 0, domContentLoadedEventEnd: 0, loadEventEnd: 0, transferSize: 0 },
      resources: performance
        .getEntriesByType('resource')
        .map(({ initiatorType, transferSize }) => ({ initiatorType, transferSize })),
      layoutShiftScore: window.__qaLayoutShiftScore?.() ?? 0,
    };
  });
  const imageFailures = imageLoadFailures(measurements.imageChecks);
  const expectedExternalRequests = new Set([
    ...report.blockedExternalRequests,
    ...report.interceptedExternalStylesheets,
  ]);
  const unexpectedRequestFailures = requestFailures.filter(({ url }) => {
    try {
      return new URL(url).origin === report.origin || !expectedExternalRequests.has(url);
    } catch {
      return true;
    }
  });
  const consoleClassification = classifyConsoleErrors(
    consoleErrors,
    new Set([...report.blockedExternalRequests, ...report.interceptedExternalStylesheets]),
  );
  const unclassifiedConsoleErrors = consoleClassification.unexpected;
  const photographyTheme = routeInfo.path === '/fotografia' ? await waitForPhotographyTheme(page) : null;
  diagnostics.phase = 'axe inspection';
  const axe = await new AxeBuilder({ page }).analyze();
  if (routeInfo.path === '/fotografia') await page.locator('.photo-atlas__brand').focus();
  else await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(keyboardTraversalKey({ browser: report.browser }));
  const keyboard = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || !['A', 'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
      return { operable: false };
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const outlineVisible =
      parseFloat(style.outlineWidth) > 0 &&
      style.outlineStyle !== 'none' &&
      style.outlineColor !== 'transparent';
    const focusVisible = el.matches(':focus-visible') && (outlineVisible || style.boxShadow !== 'none');
    return {
      operable: true,
      tag: el.tagName,
      focusVisible,
      inViewport: rect.bottom > 0 && rect.top < innerHeight,
    };
  });
  const interaction = await page.evaluate(() => {
    const targets = [
      ...document.querySelectorAll(
        '.personal-nav a, main button, main [role="button"], main .personal-action--primary, main .personal-action--secondary',
      ),
    ].map(el => {
      const rect = el.getBoundingClientRect();
      return {
        name: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 80),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    });
    const motionNodes = [
      ...document.querySelectorAll(
        '.board-chip, .board-chip__body, .board-menu__chip, .software-list__filter, .photo-atlas__chart-heading, .photo-atlas__panel-image, .personal-action',
      ),
    ];
    const motion = motionNodes.map(el => {
      const style = getComputedStyle(el);
      return {
        selector: el.className.baseVal ?? el.className,
        transitionDuration: style.transitionDuration,
        animationDuration: style.animationDuration,
        transform: style.transform,
      };
    });
    return { targets, motion };
  });
  const smallPrimaryTargets = interaction.targets.filter(
    ({ width, height }) => width > 0 && height > 0 && (width < 44 || height < 44),
  );
  const reducedMotionViolations = interaction.motion.filter(({ transitionDuration, animationDuration }) =>
    [...transitionDuration.split(','), ...animationDuration.split(',')].some(
      value => parseFloat(value) > 0.001,
    ),
  );
  const screenshot = `${routeInfo.path.slice(1).replaceAll('/', '-')}-${viewport.width}x${viewport.height}${scenarioName === 'baseline' ? '' : `-${scenarioName}`}.png`;
  diagnostics.phase = 'full-page overview screenshot';
  await page.screenshot({ path: path.join(outputDir, screenshot), fullPage: true });
  const item = {
    route: routeInfo.path,
    viewport,
    status: response?.status() ?? null,
    heading: measurements.heading,
    smoke:
      response?.ok() &&
      measurements.heading.length > 0 &&
      measurements.scrollWidth <= measurements.clientWidth &&
      imageFailures.length === 0 &&
      imageWaitError === null &&
      pageErrors.length === 0 &&
      unexpectedRequestFailures.length === 0 &&
      unclassifiedConsoleErrors.length === 0,
    overflow: measurements.scrollWidth > measurements.clientWidth,
    imageChecks: measurements.imageChecks,
    performance: performanceMetrics(performance),
    imageFailures,
    imageWaitError,
    pageErrors,
    consoleErrors,
    requestFailures,
    httpFailures,
    unexpectedRequestFailures,
    unclassifiedConsoleErrors,
    expectedResourceConsoleErrors: consoleClassification.expected,
    axeViolations: axe.violations.map(({ id, impact, description, help, nodes }) => ({
      id,
      impact,
      description,
      help,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    })),
    keyboard,
    targets: interaction.targets,
    smallPrimaryTargets,
    reducedMotionViolations,
    ...(photographyTheme ? { photographyTheme } : {}),
    screenshot,
    ...(diagnostics.viewportScreenshot
      ? {
          viewportScreenshot: diagnostics.viewportScreenshot,
          screenshotScope: 'full-page overview; viewportScreenshot is the photography card evidence',
        }
      : {}),
    durationMs: Date.now() - startedAt,
    loadingStateObserved,
  };
  report.pages.push(item);
  return item;
}

async function inspectR3PreviewGallery(page, scenarioName, fixtureControl, outputDir) {
  const count = scenarioName === 'r3-preview-30-long' ? '30' : '8';
  const selectors = page.locator('.r3-preview__controls select');
  await selectors.nth(0).selectOption(count);
  if (scenarioName === 'r3-preview-30-long') await selectors.nth(1).selectOption('long');
  const links = page.locator('#photo-albums .photo-atlas__print-link');
  await page.waitForFunction(
    expected => document.querySelectorAll('#photo-albums .photo-atlas__print-link').length === expected,
    Number(count),
  );
  const slug = `qa-photo-${count}`;
  const last = links.last();
  if ((await last.getAttribute('href')) !== `/${slug}`)
    throw new Error(
      `R3 preview catalogue slug is not aligned with albumSource: ${await last.getAttribute('href')}`,
    );
  await last.click();
  const dialog = page.locator('#photo-atlas-album[open]');
  await dialog.waitFor({ state: 'visible', timeout: 5000 });
  const firstPhoto = dialog.locator('.photo-grid__item img').first();
  await firstPhoto.waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForFunction(
    () => {
      const image = document.querySelector('#photo-atlas-album .photo-grid__item img');
      return image?.complete && image.naturalWidth > 0;
    },
    null,
    { timeout: 5000 },
  );
  const hits = fixtureControl.fixtureHits.manifests[slug] ?? 0;
  if (hits === 0) throw new Error(`R3 gallery never requested its matching manifest for ${slug}`);
  const screenshot = `r3-preview-${count}${scenarioName === 'r3-preview-30-long' ? '-long' : ''}-album-open.png`;
  await page.screenshot({ path: path.join(outputDir, screenshot) });
  return {
    slug,
    title: await dialog.locator('h2').first().textContent(),
    ready: true,
    manifestHits: hits,
    screenshot,
  };
}

export async function runPublicPagesQa({
  outputDir = defaultOutputDir,
  strictA11y = false,
  matrix = false,
  wide = false,
  zoom = false,
  only = null,
} = {}) {
  let server;
  let browser;
  const report = {
    generatedAt: new Date().toISOString(),
    origin: null,
    browser: null,
    pages: [],
    blockedExternalOrigins: [],
    blockedExternalRequests: [],
    interceptedExternalStylesheets: [],
    errors: [],
  };
  const engine = process.env.QA_BROWSER_ENGINE ?? 'chromium';
  try {
    const journeyCatalog = JSON.parse(
      await readFile(path.join(repoRoot, 'docs/qa/quality-catalog.json'), 'utf8'),
    );
    const viewports = matrix
      ? [
          { width: 320, height: 568 },
          { width: 390, height: 844 },
          { width: 768, height: 1024 },
          { width: 1024, height: 768 },
          { width: 1440, height: 900 },
          { width: 844, height: 390 },
        ]
      : [
          { width: 390, height: 844 },
          { width: 1440, height: 900 },
        ];
    const cases = [];
    for (const viewport of viewports)
      for (const routeInfo of routes)
        cases.push({ viewport, routeInfo, scenarioName: 'baseline', scenario: {} });
    if (only?.includes('photography-320x568'))
      cases.push({
        viewport: { width: 320, height: 568 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-320x568',
        scenario: { albumCount: 8, longAlbumTitles: true },
      });
    if (!only?.length) {
      cases.push(
        {
          viewport: { width: 390, height: 844 },
          routeInfo: routes.find(route => route.path === '/fotografia'),
          scenarioName: 'journey-photo-loading',
          scenario: { apiMode: 'slow', albumCount: 1 },
        },
        {
          viewport: { width: 390, height: 844 },
          routeInfo: routes.find(route => route.path === '/fotografia'),
          scenarioName: 'journey-photo-error',
          scenario: { apiMode: 'error', albumCount: 1 },
        },
        {
          viewport: { width: 390, height: 844 },
          routeInfo: routes.find(route => route.path === '/fotografia'),
          scenarioName: 'journey-photo-empty',
          scenario: { albumCount: 0 },
        },
        {
          viewport: { width: 390, height: 844 },
          routeInfo: routes.find(route => route.path === '/software'),
          scenarioName: 'journey-negative-target',
          scenario: { journeyTargetMissing: true },
        },
      );
    }
    if (only?.includes('journey-global-navigation'))
      cases.push(
        ...[
          { width: 390, height: 844 },
          { width: 1440, height: 900 },
        ].map(viewport => ({
          viewport,
          routeInfo: routes.find(route => route.path === '/software'),
          scenarioName: 'journey-global-navigation',
          scenario: { journeyOnlyFlow: 'global-navigation' },
        })),
      );
    if (only?.includes('photography-390x844'))
      cases.push({
        viewport: { width: 390, height: 844 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-390x844',
        scenario: { albumCount: 1 },
      });
    if (only?.includes('photography-delayed-geometry'))
      cases.push({
        viewport: { width: 390, height: 844 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-delayed-geometry',
        scenario: { albumCount: 1, geometryDelay: true },
      });
    if (only?.includes('photography-390x844-eight'))
      cases.push({
        viewport: { width: 390, height: 844 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-390x844-eight',
        scenario: { albumCount: 8 },
      });
    if (only?.includes('photography-844x390'))
      cases.push({
        viewport: { width: 844, height: 390 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-844x390',
        scenario: { albumCount: 8 },
      });
    if (only?.includes('photography-1440x900-eight'))
      cases.push({
        viewport: { width: 1440, height: 900 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-1440x900-eight',
        scenario: { albumCount: 8 },
      });
    if (only?.includes('photography-3440x1440-eight'))
      cases.push({
        viewport: { width: 3440, height: 1440 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-3440x1440-eight',
        scenario: { albumCount: 8 },
      });
    if (only?.includes('photography-resize-reload'))
      cases.push({
        viewport: { width: 390, height: 844 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-resize-reload',
        scenario: { albumCount: 1, resizeReload: true },
      });
    if (only?.includes('photography-geometry-failure'))
      cases.push({
        viewport: { width: 390, height: 844 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-geometry-failure',
        scenario: { albumCount: 1, geometryFailure: true },
      });
    if (only?.includes('photography-missing-svg-failure'))
      cases.push({
        viewport: { width: 390, height: 844 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-missing-svg-failure',
        scenario: { albumCount: 1, missingSvgFailure: true },
      });
    if (only?.includes('photography-raf-stall-failure'))
      cases.push({
        viewport: { width: 390, height: 844 },
        routeInfo: routes.find(route => route.path === '/fotografia'),
        scenarioName: 'photography-raf-stall-failure',
        scenario: { albumCount: 1, rafStallFailure: true },
      });
    if (matrix) {
      const scenarios = [
        ...[0, 1, 3, 8].map(projectCount => ({
          name: `projects-${projectCount}`,
          route: '/software',
          scenario: { projectCount },
        })),
        ...[320, 390, 1280].map(width => ({
          name: `projects-long-titles-${width}`,
          route: '/software',
          viewport: { width, height: width === 320 ? 568 : 800 },
          scenario: { projectCount: 8, longTitles: true },
        })),
        {
          name: 'project-long-title-320',
          route: '/software/valigia',
          viewport: { width: 320, height: 740 },
          scenario: { projectCount: 3, longTitles: true },
        },
        {
          name: 'project-photo-missing-390',
          route: '/software/valigia',
          viewport: { width: 390, height: 844 },
          scenario: { projectCount: 3, projectPhoto: 'missing' },
        },
        {
          name: 'project-photo-broken-390',
          route: '/software/valigia',
          viewport: { width: 390, height: 844 },
          scenario: { projectCount: 3, projectPhoto: 'broken' },
        },
        {
          name: 'projects-slow-390',
          route: '/software',
          viewport: { width: 390, height: 844 },
          scenario: { apiMode: 'slow', projectCount: 2 },
        },
        {
          name: 'projects-error-390',
          route: '/software',
          viewport: { width: 390, height: 844 },
          scenario: { apiMode: 'error', projectCount: 2 },
        },
        ...[0, 1, 3, 8, 30].map(albumCount => ({
          name: `albums-${albumCount}`,
          route: '/fotografia',
          scenario: { albumCount },
        })),
        ...[599, 600, 601, 639, 640, 703, 704, 1023, 1024].map(width => ({
          name: `atlas-threshold-${width}`,
          route: '/fotografia',
          viewport: { width, height: 700 },
          scenario: { albumCount: 3 },
        })),
        ...['collision', 'edge', 'invalid'].map(compositionMode => ({
          name: `composition-${compositionMode}`,
          route: '/fotografia',
          scenario: { albumCount: 8, compositionMode },
        })),
        {
          name: 'albums-long-title-320',
          route: '/fotografia',
          viewport: { width: 320, height: 568 },
          scenario: { albumCount: 1, longAlbumTitles: true },
        },
        {
          name: 'albums-cover-missing-390',
          route: '/fotografia',
          viewport: { width: 390, height: 844 },
          scenario: { albumCount: 1, albumCover: 'missing' },
        },
        {
          name: 'albums-cover-broken-390',
          route: '/fotografia',
          viewport: { width: 390, height: 844 },
          scenario: { albumCount: 1, albumCover: 'broken' },
        },
        {
          name: 'albums-slow-390',
          route: '/fotografia',
          viewport: { width: 390, height: 844 },
          scenario: { apiMode: 'slow', albumCount: 1 },
        },
        {
          name: 'albums-error-390',
          route: '/fotografia',
          viewport: { width: 390, height: 844 },
          scenario: { apiMode: 'error', albumCount: 1 },
        },
        { name: 'albums-no-image-url', route: '/fotografia', scenario: { albumCount: 1, noImageUrl: true } },
        {
          name: 'albums-gallery-mount-fail',
          route: '/fotografia',
          scenario: { albumCount: 1, galleryMountFail: true },
        },
        ...['empty', 'error', 'malformed'].map(manifestMode => ({
          name: `manifest-${manifestMode}`,
          route: '/fotografia',
          scenario: { albumCount: 3, manifestMode },
        })),
        {
          name: 'manifest-ab-stale-response',
          route: '/fotografia',
          scenario: { albumCount: 3, manifestMode: 'slow-a-b' },
        },
      ];
      for (const item of scenarios)
        cases.push({
          viewport: item.viewport ?? { width: 390, height: 844 },
          routeInfo: routes.find(route => route.path === item.route),
          scenarioName: item.name,
          scenario: item.scenario,
        });
    }
    if (wide) cases.push(...createWideCases(routes));
    if (zoom) cases.push(...createZoomCases(routes));
    const r3PreviewRoute = {
      path: '/docs/design/r3/preview.html',
      selector: '.photo-atlas__bio',
      readySelector: '.photo-atlas__bio',
    };
    cases.push(
      {
        viewport: { width: 390, height: 844 },
        routeInfo: r3PreviewRoute,
        scenarioName: 'r3-preview-8',
        scenario: { albumCount: 8, r3Preview: true },
      },
      {
        viewport: { width: 390, height: 844 },
        routeInfo: r3PreviewRoute,
        scenarioName: 'r3-preview-30-long',
        scenario: { albumCount: 30, longAlbumTitles: true, r3Preview: true },
      },
    );
    const selectedCases = selectQaCases(cases, only);
    server = await createSitePreviewServer({ root: repoRoot, port: 0 });
    await server.listen();
    const resolvedLocal = server.resolvedUrls.local;
    report.origin = new URL(Array.isArray(resolvedLocal) ? resolvedLocal[0] : resolvedLocal).origin;
    if (!['chromium', 'webkit'].includes(engine))
      throw new Error(`Unsupported QA_BROWSER_ENGINE=${engine}; expected chromium or webkit`);
    if (engine === 'webkit' && process.env.QA_BROWSER_CHANNEL)
      throw new Error('QA_BROWSER_CHANNEL is supported only with QA_BROWSER_ENGINE=chromium');
    const channel = engine === 'chromium' ? process.env.QA_BROWSER_CHANNEL || undefined : undefined;
    browser = await (engine === 'webkit' ? webkit : chromium).launch(launchOptions({ engine, channel }));
    report.browser = channel ? `chromium (${channel})` : engine;
    report.engine = engine;
    report.browserVersion = browser.version();
    await mkdir(outputDir, { recursive: true });
    for (const { viewport, routeInfo, scenarioName, scenario } of selectedCases) {
      const context = await browser.newContext({ viewport });
      let releaseSlow = () => {};
      let page;
      try {
        await context.addInitScript(() => {
          let score = 0;
          let observer;
          if (
            typeof PerformanceObserver !== 'undefined' &&
            PerformanceObserver.supportedEntryTypes?.includes('layout-shift')
          ) {
            observer = new PerformanceObserver(list => {
              for (const entry of list.getEntries()) if (!entry.hadRecentInput) score += entry.value;
            });
            observer.observe({ type: 'layout-shift', buffered: true });
          }
          window.__qaLayoutShiftScore = () => {
            for (const entry of observer?.takeRecords() ?? [])
              if (!entry.hadRecentInput) score += entry.value;
            return score;
          };
        });
        const fixtureControl = await installFixtures(
          context,
          report.origin,
          report.blockedExternalOrigins,
          report.blockedExternalRequests,
          report.interceptedExternalStylesheets,
          scenario,
        );
        releaseSlow = fixtureControl.releaseSlow;
        page = await context.newPage();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const caseRoute = { ...routeInfo };
        if (scenario.projectCount === 0 || scenario.albumCount === 0)
          caseRoute.readySelector = caseRoute.selector;
        if (scenario.apiMode === 'error')
          caseRoute.readySelector =
            routeInfo.path === '/fotografia' ? '.photo-atlas__catalog .personal-status' : '[role="alert"]';
        const item = await inspectPage(
          page,
          caseRoute,
          viewport,
          outputDir,
          report,
          scenarioName,
          scenario,
          releaseSlow,
          journeyCatalog,
        );
        item.scenario = scenarioName;
        if (scenario.r3Preview) {
          item.r3PreviewGallery = await inspectR3PreviewGallery(
            page,
            scenarioName,
            fixtureControl,
            outputDir,
          );
          if (item.pageErrors.length)
            report.errors.push(
              `R3 preview browser errors before/after gallery open: ${item.pageErrors.join('; ')}`,
            );
        }
        const intentionallyBroken =
          ['broken', 'missing'].includes(scenario.projectPhoto) ||
          ['broken', 'missing'].includes(scenario.albumCover);
        if (intentionallyBroken) {
          const fallbackSelectors = scenario.projectPhoto
            ? ['.software-project__photo figcaption']
            : ['.photo-atlas__routes .photo-atlas__marker .photo-atlas__cover-fallback'];
          item.coverFallback = [];
          for (const selector of fallbackSelectors) {
            const fallback = page.locator(selector);
            await fallback.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
            item.coverFallback.push({ selector, visible: await fallback.isVisible().catch(() => false) });
          }
          if (item.coverFallback.some(fallback => !fallback.visible))
            report.errors.push(`Cover fallback not visible: ${routeInfo.path} (${scenarioName})`);
        }
        // Every screen, phone and 200% zoom included, shows at least three post-its on the chart.
        const albumTotal = scenario.albumCount ?? 1;
        if (
          routeInfo.path === '/fotografia' &&
          albumTotal >= 3 &&
          !scenario.compositionMode &&
          !scenario.apiMode &&
          !scenario.manifestMode
        ) {
          item.chartPrints = await page
            .waitForFunction(
              () => document.querySelectorAll('.photo-atlas__routes [data-atlas-print]').length >= 3,
              null,
              { timeout: 3000 },
            )
            .then(() => 3)
            .catch(() => page.locator('.photo-atlas__routes [data-atlas-print]').count());
          if (item.chartPrints < 3)
            report.errors.push(
              `Chart shows ${item.chartPrints} of 3 post-its: ${routeInfo.path} at ${viewport.width}x${viewport.height} (${scenarioName})`,
            );
        }
        const expectedResourceUrls = new Set([
          ...report.blockedExternalRequests,
          ...report.interceptedExternalStylesheets,
          ...fixtureControl.expectedScenarioResourceUrls,
        ]);
        item.expectedImageFailures = intentionallyBroken
          ? item.imageFailures.filter(image => {
              return expectedResourceUrls.has(image);
            })
          : [];
        item.expectedRequestFailures = item.requestFailures.filter(({ url: failedUrl }) =>
          expectedResourceUrls.has(failedUrl),
        );
        item.unexpectedRequestFailures = item.unexpectedRequestFailures.filter(
          ({ url: failedUrl }) => !expectedResourceUrls.has(failedUrl),
        );
        item.expectedHttpFailures = item.httpFailures.filter(({ url: failedUrl }) =>
          expectedResourceUrls.has(failedUrl),
        );
        const consoleClassification = classifyConsoleErrors(item.consoleErrors, expectedResourceUrls);
        item.expectedResourceConsoleErrors = consoleClassification.expected;
        item.unclassifiedConsoleErrors = consoleClassification.unexpected;
        if (scenario.apiMode === 'error') {
          const text =
            routeInfo.path === '/fotografia'
              ? await page
                  .locator('.photo-atlas__catalog .personal-status')
                  .innerText()
                  .catch(() => '')
              : await page
                  .locator('[role="alert"]')
                  .textContent()
                  .catch(() => '');
          const staleContent =
            routeInfo.path === '/fotografia'
              ? await page.locator('.photo-atlas__routes .photo-atlas__marker').count()
              : await page.locator('[data-project], a[data-board-chip]').count();
          item.errorState = { text: text.trim(), staleContent };
          if (!text.trim() || staleContent > 0)
            report.errors.push(
              `Expected error state missing or stale content visible: ${routeInfo.path} (${scenarioName})`,
            );
          item.smoke =
            item.status === 200 &&
            item.heading.length > 0 &&
            !item.overflow &&
            item.imageFailures.length === 0 &&
            item.imageWaitError === null &&
            item.pageErrors.length === 0 &&
            item.unexpectedRequestFailures.length === 0 &&
            item.unclassifiedConsoleErrors.length === 0 &&
            text.trim().length > 0 &&
            staleContent === 0;
        }
        if (intentionallyBroken && item.expectedImageFailures.length !== item.imageFailures.length)
          report.errors.push(`Unclassified image failure: ${routeInfo.path} (${scenarioName})`);
        if (intentionallyBroken && item.expectedImageFailures.length === item.imageFailures.length)
          item.smoke =
            item.status === 200 &&
            item.heading.length > 0 &&
            !item.overflow &&
            item.imageFailures.every(image => item.expectedImageFailures.includes(image)) &&
            item.imageWaitError === null &&
            item.pageErrors.length === 0 &&
            item.unexpectedRequestFailures.length === 0 &&
            item.unclassifiedConsoleErrors.length === 0 &&
            item.coverFallback.every(fallback => fallback.visible);
        if (!item.smoke)
          report.errors.push(
            `Smoke failure: ${routeInfo.path} at ${viewport.width}x${viewport.height} (${scenarioName})`,
          );
        if (item.overflow)
          report.errors.push(
            `Horizontal overflow: ${routeInfo.path} at ${viewport.width}x${viewport.height} (${scenarioName})`,
          );
        if (!item.keyboard.operable || !item.keyboard.focusVisible || !item.keyboard.inViewport)
          report.errors.push(
            `Keyboard focus failure: ${routeInfo.path} at ${viewport.width}x${viewport.height} (${scenarioName})`,
          );
        if (item.reducedMotionViolations.length)
          report.errors.push(
            `Reduced motion failure: ${routeInfo.path} at ${viewport.width}x${viewport.height} (${scenarioName})`,
          );
        if (matrix && item.smallPrimaryTargets.length)
          report.errors.push(
            `Primary target below 44px: ${routeInfo.path} at ${viewport.width}x${viewport.height} (${scenarioName})`,
          );
        if (routeInfo.path === '/software' && scenarioName !== 'journey-negative-target') {
          page.__qaDiagnostics.phase = 'board inspection';
          item.board = await inspectBoard(page, scenario);
          if (item.board.problems.length)
            report.errors.push(
              `Board: ${item.board.problems.join('; ')} at ${viewport.width}x${viewport.height} (${scenarioName})`,
            );
          item.axeViolations.push(...item.board.axeViolations);
        }
        if (routeInfo.path === '/fotografia') {
          page.__qaDiagnostics.phase = 'photography geography inspection';
          const expectedSlugs =
            scenario.apiMode === 'error' ? [] : fixtureControl.gallery.albums.albums.map(album => album.slug);
          const geography = await inspectPhotographyGeography(page, {
            bounds: atlasMapConfig.bounds,
            expectedSlugs,
            maxVisible: 3,
          });
          item.geography = geography;
          item.fixtureHits = fixtureControl.fixtureHits;
          if (Math.abs(geography.chartHeightPx - viewport.height) > 2 || geography.stage?.top !== 0)
            report.errors.push(
              `Atlas first viewport does not match viewport geometry: ${scenarioName} (${geography.chartHeightPx}px high; stage top=${geography.stage?.top})`,
            );
          if (
            geography.geographicAlignmentErrorPx === null ||
            geography.geographicAlignmentErrorPx > 1 ||
            geography.svgStageAlignmentErrorPx === null ||
            geography.svgStageAlignmentErrorPx > 1
          )
            report.errors.push(
              `Geographic alignment exceeds 1px: ${scenarioName} (${geography.geographicAlignmentErrorPx}; SVG origin=${geography.svgStageAlignmentErrorPx})`,
            );
          if (!geography.footerLayoutValid)
            report.errors.push(
              `Atlas footer alignment or 44px target assertion failed: ${scenarioName} (${JSON.stringify({ catalogueLink: geography.catalogueLink, attribution: geography.attribution, compass: geography.compass })})`,
            );
          if (
            geography.printCollisions.length ||
            !geography.printCountWithinLimit ||
            !geography.catalogueMatchesExpected ||
            geography.mapNetworkRequests.length
          )
            report.errors.push(`Atlas composition/catalogue/network assertion failed: ${scenarioName}`);
          page.__qaDiagnostics.phase = 'photography overlay and catalogue inspection';
          const photoQa = await inspectPhotographyAtlas(page, {
            albumCount: scenario.apiMode === 'error' ? 0 : (scenario.albumCount ?? 1),
            expectedSlugs,
            manifestMode: scenario.manifestMode ?? 'ready',
            releaseSlowManifest: fixtureControl.releaseSlowManifest,
            noImageUrl: scenario.noImageUrl,
            galleryMountFail: scenario.galleryMountFail,
            outputDir,
            screenshotPrefix: `fotografia-${viewport.width}x${viewport.height}${scenarioName === 'baseline' ? '' : `-${scenarioName}`}`,
          });
          photoQa.loadingMenuObserved = item.loadingStateObserved && scenario.apiMode === 'slow';
          item.photography = photoQa;
          if (scenarioName === 'photography-320x568') {
            const details = page.locator('#site-footer .photo-atlas__attribution');
            const before = await details.boundingBox();
            await details.locator('summary').click();
            const after = await details.boundingBox();
            const disclosure = await details.evaluate(element => ({
              open: element.open,
              paragraphCount: [...element.querySelectorAll('p')].filter(
                paragraph => getComputedStyle(paragraph).visibility !== 'hidden',
              ).length,
              scrollWidth: element.scrollWidth,
              clientWidth: element.clientWidth,
            }));
            item.geography.footerDisclosure = {
              beforeHeight: before?.height ?? 0,
              afterHeight: after?.height ?? 0,
              afterWidth: after?.width ?? 0,
              afterRight: after ? after.x + after.width : Infinity,
              ...disclosure,
            };
            if (
              !disclosure.open ||
              disclosure.paragraphCount < 2 ||
              disclosure.scrollWidth > disclosure.clientWidth ||
              (after?.height ?? 0) <= (before?.height ?? 0) ||
              (after?.width ?? 0) < 250 ||
              (after ? after.x + after.width : Infinity) > viewport.width
            ) {
              report.errors.push(
                `Atlas attribution disclosure did not expand legibly: ${scenarioName} (${JSON.stringify(item.geography.footerDisclosure)})`,
              );
            }
          }
          if (scenario.compositionMode && fixtureControl.fixtureHits.composition === 0)
            report.errors.push(`Composition config fixture was not requested: ${scenarioName}`);
          item.axeViolations.push(
            ...Object.values(photoQa.overlays ?? {}).flatMap(overlay => overlay.axeViolations ?? []),
          );
        }
        if (routeInfo.path === '/software' && viewport.width === 390 && scenarioName === 'baseline') {
          await page.locator('#progetti [data-project="valigia"]').focus();
          await page.keyboard.press('Enter');
          const title = page.locator('#software-project-title').getByText('Valigia');
          await title.waitFor({ state: 'visible' });
          await page.reload({ waitUntil: 'domcontentloaded' });
          await title.waitFor({ state: 'visible' });
          await page.keyboard.press('Escape');
          await title.waitFor({ state: 'detached' });
          if (new URL(page.url()).pathname !== '/software')
            throw new Error('Closing a project did not restore the address of the board');
          report.navigation = 'tastiera Enter: elenco → progetto → reload → Esc OK';
        }
        if (
          routeInfo.path === '/software' &&
          ['baseline', 'journey-negative-target', 'journey-global-navigation'].includes(scenarioName)
        ) {
          const isolatedGlobal = scenarioName === 'journey-global-navigation';
          const identityScenario = isolatedGlobal ? 'baseline' : scenarioName;
          const journey = await runJourneys({
            page,
            baseUrl: report.origin,
            engine: report.engine,
            scenario: isolatedGlobal
              ? { ...scenario, name: identityScenario, flow: 'global-only' }
              : { ...scenario, name: scenarioName },
          });
          recordJourneyRun({
            report,
            catalog: journeyCatalog,
            route: routeInfo.path,
            scenario: identityScenario,
            viewport,
            journey,
            requiredFlowIds: isolatedGlobal ? ['global-navigation'] : null,
          });
          if (scenarioName === 'journey-negative-target') {
            const negativeStep = journey.steps.find(
              item => item.id === 'home-software-about-contact.find-project-card',
            );
            report.negativeJourneyProbe = {
              scenario: scenarioName,
              stepId: negativeStep?.id ?? null,
              observed: negativeStep?.status ?? 'UNVERIFIED',
              expected: 'FAIL',
              passes: negativeStep?.status === 'FAIL',
            };
            if (!report.negativeJourneyProbe.passes)
              report.errors.push(
                `Controlled negative journey probe did not observe expected target failure (${report.negativeJourneyProbe.observed})`,
              );
          }
        }
        if (
          routeInfo.path === '/fotografia' &&
          ['journey-photo-error', 'journey-photo-empty'].includes(scenarioName)
        ) {
          const journey = await runJourneys({
            page,
            baseUrl: report.origin,
            engine: report.engine,
            scenario: { ...scenario, name: scenarioName, flow: 'photo-state' },
          });
          recordJourneyRun({
            report,
            catalog: journeyCatalog,
            route: routeInfo.path,
            scenario: scenarioName,
            viewport,
            journey,
          });
        }
      } catch (error) {
        let failureScreenshot = null;
        if (page) {
          failureScreenshot = `${scenarioName}-${viewport.width}x${viewport.height}-failure.png`;
          await page
            .screenshot({ path: path.join(outputDir, failureScreenshot), fullPage: false, timeout: 3000 })
            .catch(() => {
              failureScreenshot = null;
            });
        }
        const diagnostic = {
          ...(page?.__qaDiagnostics ?? { phase: 'setup', route: routeInfo.path, viewport }),
          url: page?.url() ?? null,
          error: error.message,
          failureScreenshot,
        };
        report.diagnostics = report.diagnostics ?? [];
        report.diagnostics.push(diagnostic);
        if (scenario.geometryFailure || scenario.missingSvgFailure || scenario.rafStallFailure) {
          report.controlledReadinessFailures = report.controlledReadinessFailures ?? [];
          report.controlledReadinessFailures.push({
            scenario: scenarioName,
            result: 'FAIL',
            diagnostic: failureScreenshot
              ? 'screenshot captured before context.close'
              : 'screenshot capture failed',
            error: error.message,
          });
        }
        report.errors.push(
          `${diagnostic.phase}: ${routeInfo.path} at ${viewport.width}x${viewport.height} (${scenarioName}): ${error.message}`,
        );
      } finally {
        await context.close();
      }
    }
    report.blockedExternalOrigins = [...new Set(report.blockedExternalOrigins)];
    report.blockedExternalRequests = [...new Set(report.blockedExternalRequests)];
    report.interceptedExternalStylesheets = [...new Set(report.interceptedExternalStylesheets)];
    const seriousAxe = report.pages
      .flatMap(page => page.axeViolations)
      .filter(({ impact }) => impact === 'serious' || impact === 'critical');
    const axeFindings = report.pages.flatMap(page => page.axeViolations);
    report.result = report.errors.length === 0 && (!strictA11y || axeFindings.length === 0) ? 'PASS' : 'FAIL';
    report.a11y = {
      violations: axeFindings.length,
      seriousOrCritical: seriousAxe.length,
      byImpact: Object.fromEntries(
        ['critical', 'serious', 'moderate', 'minor'].map(impact => [
          impact,
          axeFindings.filter(item => item.impact === impact).length,
        ]),
      ),
    };
    report.matrix = matrix
      ? {
          cases: selectedCases.map(({ viewport, routeInfo, scenarioName }) => ({
            route: routeInfo.path,
            viewport,
            scenario: scenarioName,
          })),
          total: selectedCases.length,
        }
      : null;
  } catch (error) {
    report.result = 'FAIL';
    report.errors.push(error.stack ?? error.message);
  } finally {
    if (browser) await browser.close().catch(error => report.errors.push(`browser.close: ${error.message}`));
    if (server) {
      try {
        await server.close();
        report.previewServerClosed = true;
      } catch (error) {
        report.previewServerClosed = false;
        report.errors.push(`server.close: ${error.message}`);
      }
    }
    if (report.result !== 'FAIL') report.result = report.errors.length ? 'FAIL' : 'PASS';
    await mkdir(outputDir, { recursive: true });
    await writeFile(
      path.join(outputDir, matrix ? 'matrix-report.json' : 'report.json'),
      `${JSON.stringify(report, null, 2)}\n`,
    );
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const strictA11y = process.argv.includes('--strict-a11y');
  const matrix = process.argv.includes('--matrix');
  const wide = process.argv.includes('--wide');
  const zoom = process.argv.includes('--zoom');
  const only = readOptionValues(process.argv, '--only');
  const outIndex = process.argv.indexOf('--out');
  const outputDir = outIndex < 0 ? defaultOutputDir : path.resolve(process.argv[outIndex + 1]);
  const engineIndex = process.argv.indexOf('--engine');
  if (engineIndex >= 0) process.env.QA_BROWSER_ENGINE = process.argv[engineIndex + 1];
  runPublicPagesQa({ strictA11y, matrix, wide, zoom, only, outputDir })
    .then(report => {
      process.stdout.write(
        `${JSON.stringify({ result: report.result, browser: report.browser, pages: report.pages.length, errors: report.errors.length, a11y: report.a11y, outputDir }, null, 2)}\n`,
      );
      if (report.result !== 'PASS') process.exitCode = 1;
    })
    .catch(error => {
      process.stderr.write(`${error.stack ?? error.message}\n`);
      process.exitCode = 1;
    });
}
