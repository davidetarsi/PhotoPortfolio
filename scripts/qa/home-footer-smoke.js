import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium } from 'playwright';
import { makeProjectFixtures, browserFixtures } from './browser-fixtures.js';
import { launchOptions } from './browser-launch.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const viewports = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const errors = [];
const report = {
  browser: 'Chromium headless',
  fixtureOnly: true,
  viewports,
  coldRuns: {},
  scenarios: {},
  screenshots: [],
  externalOriginsBlocked: [],
  errors,
};
let server;
let browser;

function outputDirectory(args) {
  const outIndex = args.indexOf('--out');
  if (outIndex === -1) {
    if (args.length) throw new Error('Uso: node scripts/qa/home-footer-smoke.js [--out <dir>]');
    return path.join(root, '.superpowers/qa/home-footer');
  }
  const value = args[outIndex + 1];
  if (!value || value.startsWith('--') || args.length !== 2) {
    throw new Error('Uso: node scripts/qa/home-footer-smoke.js [--out <dir>]');
  }
  return path.resolve(process.cwd(), value);
}

const artifactDir = outputDirectory(process.argv.slice(2));
report.artifactsDir = artifactDir;

function projectIndex(count) {
  return makeProjectFixtures(count);
}

async function setupPage(context, origin, scenario = {}) {
  const { projects = 0, indexError = false, indexGate = false } = scenario;
  let releaseIndex;
  const indexGatePromise = indexGate
    ? new Promise(resolve => {
        releaseIndex = resolve;
      })
    : null;
  await context.addInitScript(() => {
    window.__homeFooterShifts = [];
    window.__homeFooterProbe = { renderedBeforeLanding: false, footerRendered: false };
    const footerRendered = () => {
      const footer = document.querySelector('#site-footer');
      if (!footer?.children.length) return;
      window.__homeFooterProbe.footerRendered = true;
      if (!document.querySelector('#landing #software-home-title'))
        window.__homeFooterProbe.renderedBeforeLanding = true;
    };
    new MutationObserver(records => {
      if (
        records.some(record => record.target.id === 'site-footer' || record.target.closest?.('#site-footer'))
      )
        footerRendered();
    }).observe(document, { childList: true, subtree: true });

    window.__homeFooterObserverSupported =
      PerformanceObserver.supportedEntryTypes?.includes('layout-shift') ?? false;
    if (window.__homeFooterObserverSupported) {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (entry.hadRecentInput) continue;
          const sources = (entry.sources ?? []).map(source => ({
            id: source.node?.id ?? '',
            tag: source.node?.tagName?.toLowerCase() ?? '',
            className: typeof source.node?.className === 'string' ? source.node.className : '',
            inFooter: Boolean(source.node?.id === 'site-footer' || source.node?.closest?.('#site-footer')),
            previousRect: source.previousRect
              ? {
                  x: source.previousRect.x,
                  y: source.previousRect.y,
                  width: source.previousRect.width,
                  height: source.previousRect.height,
                }
              : null,
            currentRect: source.currentRect
              ? {
                  x: source.currentRect.x,
                  y: source.currentRect.y,
                  width: source.currentRect.width,
                  height: source.currentRect.height,
                }
              : null,
          }));
          window.__homeFooterShifts.push({ value: entry.value, sources });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    }
  });

  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      report.externalOriginsBlocked.push(url.origin);
      if (url.hostname === 'fonts.googleapis.com')
        return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      return route.abort();
    }
    if (url.pathname === '/api/data/site') return route.fulfill({ json: browserFixtures.site });
    if (url.pathname === '/api/data/albums') return route.fulfill({ json: { albums: [] } });
    if (url.pathname === '/api/data/config')
      return route.fulfill({ json: { r2PublicUrl: origin + '/__fixture-images' } });
    if (url.pathname === '/generated/software/projects-index.json') {
      if (indexGatePromise) await indexGatePromise;
      if (indexError) return route.fulfill({ status: 503, json: { error: 'fixture unavailable' } });
      return route.fulfill({ json: projectIndex(projects) });
    }
    if (url.pathname.startsWith('/__fixture-images/')) {
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: browserFixtures.imageSvg });
    }
    return route.continue();
  });
  return { page: await context.newPage(), releaseIndex };
}

async function settle(page) {
  await page.locator('#software-home-title').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('#site-footer').waitFor({ state: 'attached', timeout: 10000 });
  await page.evaluate(async () => {
    await document.fonts?.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.waitForTimeout(350);
}

async function measure(page) {
  return page.evaluate(() => {
    const shifts = window.__homeFooterShifts;
    const sum = entries => Math.round(entries.reduce((total, entry) => total + entry.value, 0) * 1e6) / 1e6;
    const footerEvents = shifts.filter(entry => entry.sources.some(source => source.inFooter));
    const landing = document.querySelector('#landing #software-home-title')?.closest('main');
    const landingRect = landing?.getBoundingClientRect();
    const footer = document.querySelector('#site-footer');
    const footerRect = footer?.getBoundingClientRect();
    return {
      observerSupported: window.__homeFooterObserverSupported,
      footerRenderedBeforeLanding: window.__homeFooterProbe.renderedBeforeLanding,
      footerRendered: window.__homeFooterProbe.footerRendered,
      footerSourceShift: sum(footerEvents),
      footerSourceEvents: footerEvents,
      allLayoutShiftEvents: shifts,
      landingBottom: landingRect?.bottom ?? null,
      footerTop: footerRect?.top ?? null,
      footerBelowLanding: Boolean(landingRect && footerRect && footerRect.top >= landingRect.bottom - 1),
      documentHeight: document.documentElement.scrollHeight,
      footerHeight: footerRect?.height ?? null,
      footerReachable: Boolean(footerRect && document.documentElement.scrollHeight >= footerRect.bottom),
      projectCards: document.querySelectorAll('[data-project-select]').length,
      statusText: document.querySelector('.software-home__state')?.textContent?.trim() ?? null,
    };
  });
}

try {
  await mkdir(artifactDir, { recursive: true });
  server = await preview({
    root,
    configFile: path.join(root, 'vite.config.js'),
    preview: { host: '127.0.0.1', port: 0, strictPort: false },
  });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Preview locale non disponibile');
  const origin = 'http://127.0.0.1:' + address.port;
  report.origin = origin;
  const channel = process.env.QA_BROWSER_CHANNEL || undefined;
  browser = await chromium.launch(launchOptions({ engine: 'chromium', channel }));
  report.browser = channel ? `chromium (${channel})` : 'chromium';

  for (const viewport of viewports) {
    const key = viewport.width + 'x' + viewport.height;
    const coldRuns = [];
    for (let run = 0; run < 3; run += 1) {
      const context = await browser.newContext({ viewport });
      try {
        const { page } = await setupPage(context, origin, { projects: 0 });
        const response = await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await settle(page);
        const metrics = await measure(page);
        coldRuns.push({ run: run + 1, httpStatus: response?.status() ?? null, ...metrics });
        if (response?.status() !== 200)
          errors.push(key + ' cold ' + (run + 1) + ': HTTP ' + response?.status());
        if (!metrics.observerSupported)
          errors.push(key + ' cold ' + (run + 1) + ': PerformanceObserver layout-shift non supportato');
        if (metrics.footerRenderedBeforeLanding)
          errors.push(key + ' cold ' + (run + 1) + ': footer renderizzato prima del contenuto landing');
        if (!metrics.footerBelowLanding)
          errors.push(key + ' cold ' + (run + 1) + ': footer sopra o sovrapposto alla landing');
        if (!metrics.footerReachable || metrics.footerHeight <= 0)
          errors.push(key + ' cold ' + (run + 1) + ': footer assente o non raggiungibile');
        if (!/Nessun progetto in evidenza/.test(metrics.statusText ?? ''))
          errors.push(key + ' cold ' + (run + 1) + ': stato empty per zero progetti non visibile');
        if (metrics.footerSourceShift >= 0.001)
          errors.push(
            key +
              ' cold ' +
              (run + 1) +
              ': contributo layout-shift attribuito al footer ' +
              metrics.footerSourceShift +
              ' (soglia < 0.001)',
          );
      } catch (error) {
        errors.push(key + ' cold ' + (run + 1) + ': ' + (error.stack ?? error.message));
      } finally {
        await context.close();
      }
    }
    report.coldRuns[key] = coldRuns;

    const scenarios = [
      { name: 'projects-2', projects: 2, expectedCards: 2 },
      { name: 'projects-4', projects: 4, expectedCards: 4, screenshot: true },
      {
        name: 'loading',
        projects: 2,
        indexGate: true,
        expectedCards: 2,
        expectedStatus: /Caricamento dei progetti/,
      },
      { name: 'error', indexError: true, expectedStatus: /Progetti software non disponibili/ },
    ];
    for (const scenario of scenarios) {
      const context = await browser.newContext({ viewport });
      let releaseIndex;
      try {
        const setup = await setupPage(context, origin, scenario);
        const { page } = setup;
        releaseIndex = setup.releaseIndex;
        const response = await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.locator('#software-home-title').waitFor({ state: 'visible', timeout: 10000 });
        if (scenario.expectedStatus) {
          await page.locator('.software-home__state').waitFor({ state: 'visible', timeout: 10000 });
          const state = await page.locator('.software-home__state').innerText();
          if (!scenario.expectedStatus.test(state))
            errors.push(key + ' ' + scenario.name + ': stato inatteso "' + state + '"');
          if (scenario.name === 'loading') {
            await page.locator('#site-footer > *').waitFor({ state: 'visible', timeout: 10000 });
            const immediate = await measure(page);
            if (!/Caricamento dei progetti/.test(immediate.statusText ?? ''))
              errors.push(
                key + ' loading: non è stato osservato lo stato loading prima di rilasciare l’indice',
              );
            if (immediate.footerRenderedBeforeLanding || !immediate.footerRendered)
              errors.push(key + ' loading: footer non renderizzato sotto la landing durante il loading');
            releaseIndex();
            await page.waitForFunction(
              () =>
                document.querySelectorAll('[data-project-select]').length === 2 &&
                !document.querySelector('.software-home__state'),
              null,
              { timeout: 10000 },
            );
          }
        }
        if (scenario.name !== 'loading') await settle(page);
        const metrics = await measure(page);
        if (scenario.expectedCards !== undefined && metrics.projectCards !== scenario.expectedCards) {
          errors.push(
            key +
              ' ' +
              scenario.name +
              ': attese ' +
              scenario.expectedCards +
              ' schede, trovate ' +
              metrics.projectCards,
          );
        }
        if (
          scenario.expectedStatus &&
          scenario.name !== 'loading' &&
          !scenario.expectedStatus.test(metrics.statusText ?? '')
        ) {
          errors.push(key + ' ' + scenario.name + ': stato finale inatteso "' + metrics.statusText + '"');
        }
        if (metrics.footerRenderedBeforeLanding || !metrics.footerBelowLanding || !metrics.footerReachable) {
          errors.push(key + ' ' + scenario.name + ': posizione o raggiungibilità del footer non valida');
        }
        report.scenarios[key + '/' + scenario.name] = { httpStatus: response?.status() ?? null, ...metrics };
        if (scenario.screenshot) {
          const screenshotPath = path.join(artifactDir, 't2-footer-' + key + '.png');
          await page.screenshot({ path: screenshotPath, fullPage: true });
          report.screenshots.push(screenshotPath);
        }
      } catch (error) {
        errors.push(key + ' ' + scenario.name + ': ' + (error.stack ?? error.message));
      } finally {
        releaseIndex?.();
        await context.close();
      }
    }
  }
  report.externalOriginsBlocked = [...new Set(report.externalOriginsBlocked)];
  report.result = errors.length === 0 ? 'PASS' : 'FAIL';
} catch (error) {
  errors.push(error.stack ?? error.message);
  report.result = 'FAIL';
} finally {
  if (browser) await browser.close().catch(error => errors.push('browser.close: ' + error.message));
  if (server) await server.close().catch(error => errors.push('preview.close: ' + error.message));
  report.result = errors.length === 0 ? 'PASS' : 'FAIL';
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  await writeFile(path.join(artifactDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
}

if (report.result !== 'PASS') process.exitCode = 1;
