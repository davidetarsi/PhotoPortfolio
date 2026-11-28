import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer as createNetServer } from 'node:net';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium } from 'playwright';
import { browserFixtures } from './browser-fixtures.js';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const arg = name => {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
};
const baselineRoot = arg('--baseline-root');
const expectedBaseline = '297cae5';
const out = resolve(arg('--out') ?? join(root, '.superpowers/qa/photography-f2-dist-final'));
const reservePort = () =>
  new Promise((resolvePort, reject) => {
    const socket = createNetServer();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(error => (error ? reject(error) : resolvePort(port)));
    });
  });

function routeFallbackPlugin(report) {
  return {
    name: 'qa-existing-public-route-fallback',
    configurePreviewServer(previewServer) {
      previewServer.middlewares.use((request, _response, next) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1');
        const rewrites = new Map([
          ['/fotografia', '/fotografia.html'],
          ['/about', '/about.html'],
          ['/software', '/software.html'],
        ]);
        let destination = rewrites.get(url.pathname);
        if (!destination && /^\/software\/[a-z0-9-]+$/.test(url.pathname)) destination = '/software.html';
        if (
          !destination &&
          (/^\/qa-photo-\d+$/.test(url.pathname) || url.pathname === '/qa-photo-does-not-exist')
        )
          destination = '/album.html';
        if (destination) {
          report.routeFallbacks.push({ from: url.pathname, to: destination });
          request.url = `${destination}${url.search}`;
        }
        next();
      });
    },
  };
}

async function createLocalPreview(projectRoot, report) {
  const port = await reservePort();
  return preview({
    root: projectRoot,
    configFile: join(projectRoot, 'vite.config.js'),
    preview: { host: '127.0.0.1', port, strictPort: true },
    plugins: [routeFallbackPlugin(report)],
  });
}

async function listFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(join(directory, entry.name), relative)));
    else files.push(relative.replaceAll('\\', '/'));
  }
  return files;
}

function installBundleApiFixtures(context, origin, fixture, requestLog = []) {
  return context.route('**/*', async route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== origin) {
      if (requestUrl.hostname === 'fonts.googleapis.com')
        return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      requestLog.push({ url: requestUrl.href, blocked: true });
      return route.abort();
    }
    const path = requestUrl.pathname;
    const respond = (payload, contentType = 'application/json; charset=utf-8', status = 200) =>
      route.fulfill({
        status,
        contentType,
        body: typeof payload === 'string' ? payload : JSON.stringify(payload),
      });
    if (path === '/api/data/site') return respond(fixture.site);
    if (path === '/api/data/albums') return respond(fixture.albums);
    if (path === '/api/data/config')
      return respond({ ...fixture.config, r2PublicUrl: `${origin}/__demo-images` });
    const manifest = path.match(/^\/api\/data\/albums\/([a-z0-9-]+)\/manifest$/);
    if (manifest) return respond(fixture.manifests.get(manifest[1]));
    if (path.startsWith('/__demo-images/')) {
      const image = fixture.images.get(path);
      if (!image) return respond({ error: 'missing fixture' }, 'application/json; charset=utf-8', 404);
      return respond(image.bytes.toString(), image.contentType);
    }
    if (path === '/generated/software/projects-index.json') return respond([]);
    if (path.startsWith('/generated/software/projects/'))
      return respond({ error: 'not found' }, 'application/json; charset=utf-8', 404);
    if (path.startsWith('/api/data/'))
      return respond({ error: 'not found' }, 'application/json; charset=utf-8', 404);
    return route.continue();
  });
}

function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    samples: values,
    median: sorted[Math.floor((sorted.length - 1) / 2)],
    p95: sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)],
  };
}

async function measureClsRuns(browser, projectRoot, fixture, label) {
  const reportForServer = { routeFallbacks: [] };
  const server = await createLocalPreview(projectRoot, reportForServer);
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error(`${label} preview did not bind loopback`);
  const origin = `http://127.0.0.1:${address.port}`;
  const instrument = context =>
    context.addInitScript(() => {
      let score = 0;
      window.__qaClsSupported =
        typeof PerformanceObserver !== 'undefined' &&
        PerformanceObserver.supportedEntryTypes?.includes('layout-shift');
      const observer = window.__qaClsSupported
        ? new PerformanceObserver(list => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) score += entry.value;
          })
        : null;
      observer?.observe({ type: 'layout-shift', buffered: true });
      window.__qaCls = () => {
        for (const entry of observer?.takeRecords() ?? []) if (!entry.hadRecentInput) score += entry.value;
        return score;
      };
    });
  const measure = async (context, page) => {
    const started = performance.now();
    await page.goto(`${origin}/fotografia`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.locator('#photo-atlas-title').waitFor({ state: 'visible', timeout: 20000 });
    await page.evaluate(async () => {
      await document.fonts?.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.waitForFunction(
      () =>
        [...document.images]
          .filter(image => {
            if (!image.getAttribute('src')) return false;
            const rect = image.getBoundingClientRect();
            return rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
          })
          .every(image => image.complete && image.naturalWidth > 0),
      null,
      { timeout: 10000 },
    );
    await page.waitForTimeout(300);
    const metrics = await page.evaluate(() => {
      if (!window.__qaClsSupported)
        throw new Error('PerformanceObserver layout-shift entries are unsupported; CLS is INCOMPLETE');
      return {
        cls: window.__qaCls(),
        transferredBytes: performance
          .getEntriesByType('resource')
          .reduce((sum, item) => sum + (item.transferSize || 0), 0),
        images: document.images.length,
      };
    });
    return { ...metrics, elapsedMs: Math.round(performance.now() - started) };
  };
  try {
    const cold = [];
    for (let index = 0; index < 5; index += 1) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        await instrument(context);
        installBundleApiFixtures(context, origin, fixture);
        cold.push(await measure(context, await context.newPage()));
      } finally {
        await context.close();
      }
    }
    const warmContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      await instrument(warmContext);
      installBundleApiFixtures(warmContext, origin, fixture);
      const page = await warmContext.newPage();
      const warm = [];
      for (let index = 0; index < 5; index += 1) warm.push(await measure(warmContext, page));
      return {
        label,
        origin,
        routeFallbacks: reportForServer.routeFallbacks,
        cold: summarize(cold.map(item => item.cls)),
        warm: summarize(warm.map(item => item.cls)),
        runs: { cold, warm },
      };
    } finally {
      await warmContext.close();
    }
  } finally {
    await server.close();
  }
}

const source = browserFixtures.makePhotographyFixtures(8);
const report = {
  result: 'FAIL',
  browser: 'chrome',
  screenshots: [],
  requests: [],
  fixtureHits: { api: {}, manifests: {}, images: {} },
  routeFallbacks: [],
  errors: [],
};
let server;
let browser;
try {
  await mkdir(out, { recursive: true });
  if (!baselineRoot)
    throw new Error(
      'INCOMPLETE: pass --baseline-root pointing to the detached F1 baseline checkout at 297cae5',
    );
  const baselineHead = execFileSync('git', ['-C', resolve(baselineRoot), 'rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim();
  if (!baselineHead.startsWith(expectedBaseline))
    throw new Error(`FAIL: baseline HEAD ${baselineHead} does not match required ${expectedBaseline}`);
  const candidateManifest = await readFile(join(root, 'dist/.vite/manifest.json'));
  const geometryAsset = (await readFile(join(root, 'dist/.vite/manifest.json'), 'utf8')).match(
    /"([^"]*atlas-geometry[^"]*\.json)"/,
  );
  if (!geometryAsset)
    throw new Error('INCOMPLETE: generated atlas geometry is missing from the candidate manifest');
  const candidateGeometry = await readFile(join(root, 'dist', geometryAsset[1]));
  const distributionFiles = await listFiles(join(root, 'dist'));
  const forbiddenFiles = distributionFiles.filter(
    file =>
      /\.(?:tif|tiff|shp|shx|dbf|geojson)$/i.test(file) ||
      /(?:^|\/)(?:fixture|draft|source-metadata|metadata)(?:[./_-]|$)/i.test(file),
  );
  if (forbiddenFiles.length)
    throw new Error(`FAIL: local source/fixture material leaked into dist: ${forbiddenFiles.join(', ')}`);
  report.build = {
    candidateHead: execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    node: process.version,
    npm: execFileSync('npm', ['--version'], { cwd: root, encoding: 'utf8' }).trim(),
    baselinePath: resolve(baselineRoot),
    baselineHead,
    manifestSha256: createHash('sha256').update(candidateManifest).digest('hex'),
    geometryPath: geometryAsset[1],
    geometrySha256: createHash('sha256').update(candidateGeometry).digest('hex'),
    fixtureSha256: createHash('sha256').update(JSON.stringify(source.albums)).digest('hex'),
    distributionFileCount: distributionFiles.length,
    forbiddenDistributionFiles: forbiddenFiles,
  };
  server = await createLocalPreview(root, report);
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Vite preview did not bind a loopback port');
  const origin = `http://127.0.0.1:${address.port}`;
  report.origin = origin;
  browser = await chromium.launch({ headless: true, channel: process.env.QA_BROWSER_CHANNEL ?? 'chrome' });
  report.performance = {
    baselinePath: resolve(baselineRoot),
    baselineHead,
    measurement:
      'cold=fresh browser context per run; warm=repeated navigation in one context/page; Playwright context.route disables HTTP cache in both modes, so warm means reused page/context, not warm HTTP cache. Synthetic local fixture and loopback preview, not field CWV.',
    baseline: await measureClsRuns(browser, resolve(baselineRoot), source, 'F1 baseline 297cae5'),
    candidate: await measureClsRuns(browser, root, source, 'F2 candidate'),
    thresholds: { absoluteCls: 0.1, maxRegression: 0.02, runCountPerMode: 5 },
  };
  for (const mode of ['cold', 'warm']) {
    const baseline = report.performance.baseline[mode];
    const candidate = report.performance.candidate[mode];
    if (
      candidate.median > 0.1 ||
      candidate.p95 > 0.1 ||
      candidate.median > baseline.median + 0.02 ||
      candidate.p95 > baseline.p95 + 0.02
    ) {
      throw new Error(
        `CLS ${mode} exceeded absolute or baseline budget: ${JSON.stringify({ baseline, candidate })}`,
      );
    }
  }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route('**/*', async route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== origin) {
      if (requestUrl.hostname === 'fonts.googleapis.com')
        return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      report.requests.push({ url: requestUrl.href, blocked: true });
      return route.abort();
    }
    const path = requestUrl.pathname;
    const respond = (payload, contentType = 'application/json; charset=utf-8', status = 200) =>
      route.fulfill({
        status,
        contentType,
        body: typeof payload === 'string' ? payload : JSON.stringify(payload),
      });
    if (path === '/api/data/site') {
      report.fixtureHits.api[path] = (report.fixtureHits.api[path] ?? 0) + 1;
      return respond(source.site);
    }
    if (path === '/api/data/albums') {
      report.fixtureHits.api[path] = (report.fixtureHits.api[path] ?? 0) + 1;
      return respond(source.albums);
    }
    if (path === '/api/data/config') {
      report.fixtureHits.api[path] = (report.fixtureHits.api[path] ?? 0) + 1;
      return respond({ ...source.config, r2PublicUrl: `${origin}/__demo-images` });
    }
    const manifest = path.match(/^\/api\/data\/albums\/([a-z0-9-]+)\/manifest$/);
    if (manifest) {
      report.fixtureHits.manifests[manifest[1]] = (report.fixtureHits.manifests[manifest[1]] ?? 0) + 1;
      return respond(source.manifests.get(manifest[1]));
    }
    if (path.startsWith('/__demo-images/')) {
      const image = source.images.get(path);
      report.fixtureHits.images[path] = (report.fixtureHits.images[path] ?? 0) + 1;
      if (!image) return respond({ error: 'missing fixture' }, 'application/json; charset=utf-8', 404);
      return respond(image.bytes.toString(), image.contentType);
    }
    if (path.startsWith('/api/data/'))
      return respond({ error: 'not found' }, 'application/json; charset=utf-8', 404);
    report.requests.push({ url: requestUrl.href, local: true });
    return route.continue();
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const response = await page.goto(`${origin}/fotografia`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.locator('[data-atlas-stage]').waitFor({ state: 'visible', timeout: 20000 });
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForFunction(
    () => document.querySelector('.photo-atlas__chart')?.getBoundingClientRect().height === innerHeight,
    null,
    { timeout: 20000 },
  );
  await page.screenshot({ path: join(out, 'bundle-first-viewport.png') });
  report.screenshots.push('bundle-first-viewport.png');
  await page.locator('[data-all-series]').first().click();
  await page.waitForFunction(() => document.activeElement?.id === 'photo-albums-title', null, {
    timeout: 20000,
  });
  const slugs = await page
    .locator('#photo-albums .photo-atlas__print-link')
    .evaluateAll(links => links.map(link => link.getAttribute('href')));
  if (JSON.stringify(slugs) !== JSON.stringify(source.albums.albums.map(album => `/${album.slug}`)))
    throw new Error(`Bundle catalog mismatch: ${JSON.stringify(slugs)}`);
  await page.screenshot({ path: join(out, 'bundle-catalogue.png') });
  report.screenshots.push('bundle-catalogue.png');
  const last = page.locator('#photo-albums .photo-atlas__print-link').last();
  const atlasPath = new URL(page.url()).pathname;
  await last.click({ modifiers: ['Control'] });
  if (new URL(page.url()).pathname !== atlasPath || (await page.locator('#photo-atlas-album[open]').count()))
    throw new Error('Modified album click was intercepted by the in-page overlay handler');
  const strayTabs = context.pages().filter(tab => tab !== page);
  for (const tab of strayTabs) await tab.close();
  await last.click();
  const dialog = page.locator('#photo-atlas-album[open]');
  await dialog.waitFor({ state: 'visible', timeout: 20000 });
  await page
    .locator('#photo-atlas-album .photo-grid__item')
    .first()
    .waitFor({ state: 'visible', timeout: 20000 });
  await page.screenshot({ path: join(out, 'bundle-album-last.png') });
  report.screenshots.push('bundle-album-last.png');
  await page.locator('#photo-atlas-album .photo-grid__item').first().click();
  await dialog.locator('.lightbox--open[aria-hidden="false"]').waitFor({ state: 'visible', timeout: 20000 });
  await page.screenshot({ path: join(out, 'bundle-photo-open.png') });
  report.screenshots.push('bundle-photo-open.png');
  await page.keyboard.press('Escape');
  await page.locator('#photo-atlas-album .photo-grid__item').first().waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 20000 });
  const albumUrl = `${origin}/qa-photo-8`;
  const direct = await page.goto(albumUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page
    .locator('#photo-atlas-album[open] h2')
    .getByText('Serie demo 8', { exact: true })
    .waitFor({ state: 'visible', timeout: 20000 });
  await page
    .locator('#photo-atlas-album .photo-grid__item img')
    .first()
    .waitFor({ state: 'visible', timeout: 20000 });
  await page.screenshot({ path: join(out, 'bundle-direct-album.png') });
  report.screenshots.push('bundle-direct-album.png');
  if (!/^qa-photo-8$/.test(new URL(page.url()).pathname.slice(1)))
    throw new Error('Built album deep-link did not preserve the selected slug');
  await page.goto(`${origin}/qa-photo-does-not-exist`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page
    .locator('#photo-atlas-album[open]')
    .getByText('Album non trovato.', { exact: true })
    .waitFor({ state: 'visible', timeout: 20000 });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
  await page
    .locator('#photo-atlas-album[open]')
    .getByText('Album non trovato.', { exact: true })
    .waitFor({ state: 'visible', timeout: 20000 });
  const unknown = { notFound: true, reload: true };
  const software = await page.goto(`${origin}/software`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page
    .getByRole('heading', { name: 'Progetti software' })
    .waitFor({ state: 'visible', timeout: 20000 });
  const about = await page.goto(`${origin}/about`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.locator('#about-heading').waitFor({ state: 'visible', timeout: 20000 });
  const externalRequests = report.requests.filter(({ blocked }) => blocked);
  if (externalRequests.length)
    throw new Error(`Unexpected external network requests in distribution smoke: ${externalRequests.length}`);
  if (
    [response.status(), direct.status(), software.status(), about.status()].some(status => status !== 200) ||
    pageErrors.length
  )
    throw new Error(
      `Bundle route/browser failure: ${JSON.stringify({ photography: response.status(), direct: direct.status(), software: software.status(), about: about.status(), pageErrors })}`,
    );
  report.status = {
    photography: response.status(),
    directAlbum: direct.status(),
    software: software.status(),
    about: about.status(),
    unknown,
    pageErrors,
    slugs,
    externalRequests: externalRequests.length,
    sourceFixtureHash: createHash('sha256').update(JSON.stringify(source.albums)).digest('hex'),
  };
  report.result = 'PASS';
  await context.close();
} catch (error) {
  report.errors.push(error.stack ?? error.message);
} finally {
  if (browser) await browser.close().catch(error => report.errors.push(`browser.close: ${error.message}`));
  if (server) await server.close().catch(error => report.errors.push(`preview.close: ${error.message}`));
  await writeFile(join(out, 'bundle-report.json'), `${JSON.stringify(report, null, 2)}\n`);
}
process.stdout.write(
  `${JSON.stringify({ result: report.result, outputDir: out, errors: report.errors.length })}\n`,
);
if (report.result !== 'PASS') process.exitCode = 1;
