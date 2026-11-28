import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { preview } from 'vite';
import { runChild } from '../pipeline/process.js';
import { installFixtures } from '../public-pages-browser.js';
import { launchOptions } from '../browser-launch.js';
import { waitForPhotographyReadiness } from '../page-readiness.js';
import { assertOutputDirectory } from '../pipeline/run.js';
import { browserFixtures } from '../browser-fixtures.js';
import { importQualityEnvelope } from '../quality/import-envelope.js';
import { calculateCls, summarizeSamples, CLS_METRIC_VERSION } from './metrics.js';

const ROUTES = [
  { path: '/', selector: '#software-home-title' },
  { path: '/fotografia', selector: 'h1' },
  { path: '/software', selector: '#software-index-title' },
  { path: '/software/packlog', selector: '#software-project-title' },
  { path: '/about', selector: '#about-heading' },
];
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const REPEATS = 3;
const OBSERVATION_WINDOW_MS = 10_000;
const TOTAL_TIMEOUT_MS = 600_000;
const CLEANUP_TIMEOUT_MS = 5_000;
const SAFE_SOURCE_IDS = [
  'software-home-title',
  'landing',
  'site-nav',
  'site-footer',
  'about-heading',
  'album-title',
  'software-index-title',
  'software-project-title',
];
const SAFE_DATA_ATTRIBUTE_NAMES = ['data-project-select', 'data-atlas-stage'];
const now = () => Date.now();
const routeId = route => (route.path === '/' ? 'home' : route.path.slice(1).replaceAll('/', '-'));
const qualityCases = () =>
  ROUTES.flatMap(route =>
    VIEWPORTS.map(viewport => ({
      checkId: `performance-${routeId(route)}-${viewport.width}x${viewport.height}`,
      engine: 'chromium',
      route,
      viewport,
    })),
  );

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

async function boundedClose(resource) {
  if (!resource?.close) return { outcome: 'not-owned' };
  let timer;
  try {
    await Promise.race([
      Promise.resolve().then(() => resource.close()),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Cleanup timed out')), CLEANUP_TIMEOUT_MS);
      }),
    ]);
    return { outcome: 'resolved' };
  } catch (error) {
    return {
      outcome: /timed out/i.test(error?.message ?? '') ? 'timed-out' : 'rejected',
      reason: error?.message ?? String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

function environmentFor({ engine, browserVersion, channel, fixtureDigest, toolVersions }) {
  return {
    os: os.platform(),
    arch: os.arch(),
    node: process.version,
    engineVersions: { [engine]: browserVersion ?? null },
    viewportPolicy: '390x844 and 1440x900; three isolated fresh contexts per route and viewport',
    fontPolicy:
      'Google Fonts stylesheet is locally intercepted; final font files and font digest are unavailable; provisional UNVERIFIED',
    fixtureDigest,
    buildMode: 'vite-production-build-served-by-vite-preview',
    cachePolicy: 'Fresh isolated browser context for each sample; browser cache is not shared',
    toolVersions: { ...toolVersions, engineChannel: channel ?? 'playwright-default' },
    catalogDigest: null,
  };
}

function safeRect(value) {
  if (!value || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(value[key]))) return null;
  return Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, value[key]]));
}

function safeAttribution(source) {
  const id = SAFE_SOURCE_IDS.includes(source?.id) ? source.id : null;
  const names = Array.isArray(source?.dataAttributes)
    ? source.dataAttributes
    : Object.keys(source?.dataAttributes ?? {});
  const dataAttributes = [...new Set(names.filter(name => SAFE_DATA_ATTRIBUTE_NAMES.includes(name)))];
  return {
    id,
    dataAttributes,
    ...(Number.isFinite(source?.startTime) ? { startTime: source.startTime } : {}),
    ...(Number.isFinite(source?.value) && source.value >= 0 ? { value: source.value } : {}),
    previousRect: safeRect(source?.previousRect),
    currentRect: safeRect(source?.currentRect),
  };
}

async function installObservers(context, withDeadline) {
  const safeIds = SAFE_SOURCE_IDS;
  const safeAttributeNames = SAFE_DATA_ATTRIBUTE_NAMES;
  await withDeadline(
    () =>
      context.addInitScript(
        ({ safeIds, safeAttributeNames }) => {
          const supported = PerformanceObserver.supportedEntryTypes ?? [];
          const rect = value =>
            value && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(value[key]))
              ? { x: value.x, y: value.y, width: value.width, height: value.height }
              : null;
          window.__qx4 = {
            clsSupported: supported.includes('layout-shift'),
            lcpSupported: supported.includes('largest-contentful-paint'),
            shifts: [],
            lcp: [],
          };
          if (window.__qx4.clsSupported)
            new PerformanceObserver(list => {
              for (const entry of list.getEntries())
                window.__qx4.shifts.push({
                  startTime: entry.startTime,
                  value: entry.value,
                  hadRecentInput: entry.hadRecentInput,
                  sources: (entry.sources ?? []).map(source => {
                    const node = source.node;
                    const dataAttributes = node
                      ? [...node.attributes]
                          .map(attribute => attribute.name)
                          .filter(name => safeAttributeNames.includes(name))
                      : [];
                    return {
                      id: safeIds.includes(node?.id) ? node.id : null,
                      dataAttributes,
                      previousRect: rect(source.previousRect),
                      currentRect: rect(source.currentRect),
                    };
                  }),
                });
            }).observe({ type: 'layout-shift', buffered: true });
          if (window.__qx4.lcpSupported)
            new PerformanceObserver(list => {
              for (const entry of list.getEntries()) window.__qx4.lcp.push(entry.startTime);
            }).observe({ type: 'largest-contentful-paint', buffered: true });
        },
        { safeIds, safeAttributeNames },
      ),
    'install observers',
  );
}

async function readSample(page, withDeadline) {
  return withDeadline(
    () =>
      page.evaluate(() => {
        const state = window.__qx4;
        const resources = performance.getEntriesByType('resource').map(resource => ({
          transferSize: Number.isFinite(resource.transferSize) ? resource.transferSize : null,
          initiatorType: resource.initiatorType || null,
        }));
        const navigation = performance.getEntriesByType('navigation')[0];
        const shifts = state?.shifts ?? [];
        return {
          clsSupported: state?.clsSupported === true,
          lcpSupported: state?.lcpSupported === true,
          layoutShiftEntries: shifts.map(({ startTime, value, hadRecentInput }) => ({
            startTime,
            value,
            hadRecentInput,
          })),
          attribution: shifts.flatMap(entry =>
            entry.sources.map(source => ({ ...source, value: entry.value, startTime: entry.startTime })),
          ),
          lcp: state?.lcp?.at(-1) ?? null,
          navigationTransferSize: Number.isFinite(navigation?.transferSize) ? navigation.transferSize : null,
          resources,
        };
      }),
    'read browser performance entries',
  );
}

function transferDistribution(values, unmeasurableCount, label) {
  const measurable = values.filter(value => Number.isFinite(value) && value > 0);
  return {
    ...(measurable.length ? summarizeSamples(measurable) : { median: null, min: null, max: null, count: 0 }),
    unmeasurableCount,
    status: 'UNVERIFIED',
    reason: measurable.length
      ? `${label} is only a positive transferSize subtotal; zero/null cache or fixture entries remain unmeasurable`
      : `All ${label} transferSize entries were zero or unavailable (cache/fixture); transfer is not measurable`,
  };
}

function aggregateSamples(samples) {
  const valid = samples.filter(
    sample =>
      sample.httpStatus === 200 && !sample.error && !sample.resourceFailureCount && !sample.pageErrorCount,
  );
  const clsValues = valid
    .filter(sample => sample.clsSupported)
    .map(sample => calculateCls(sample.layoutShiftEntries))
    .filter(Number.isFinite);
  const lcpValues = valid
    .filter(sample => sample.lcpSupported && Number.isFinite(sample.lcp))
    .map(sample => sample.lcp);
  const requestCounts = valid
    .map(sample => (Array.isArray(sample.resources) ? sample.resources.length : null))
    .filter(Number.isFinite);
  const imageCounts = valid
    .map(sample =>
      Array.isArray(sample.resources)
        ? sample.resources.filter(resource => resource.initiatorType === 'img').length
        : null,
    )
    .filter(Number.isFinite);
  const resourceSubtotals = valid.flatMap(sample => {
    const known = sample.resources.filter(
      resource => Number.isFinite(resource.transferSize) && resource.transferSize > 0,
    );
    return known.length ? [known.reduce((sum, resource) => sum + resource.transferSize, 0)] : [];
  });
  const resourceUnmeasurable = valid.reduce(
    (total, sample) =>
      total +
      sample.resources.filter(
        resource => !Number.isFinite(resource.transferSize) || resource.transferSize === 0,
      ).length,
    0,
  );
  const navigationValues = valid
    .map(sample => sample.navigationTransferSize)
    .filter(value => Number.isFinite(value) && value > 0);
  const navigationUnmeasurable = valid.filter(
    sample => !Number.isFinite(sample.navigationTransferSize) || sample.navigationTransferSize === 0,
  ).length;
  const distribution = values =>
    values.length ? summarizeSamples(values) : { median: null, min: null, max: null, count: 0 };
  return {
    clsMetricVersion: CLS_METRIC_VERSION,
    sampleCounts: { attempted: samples.length, valid: valid.length },
    cls: clsValues.length === valid.length && valid.length ? summarizeSamples(clsValues) : null,
    lcp: lcpValues.length === valid.length && valid.length ? summarizeSamples(lcpValues) : null,
    inp: null,
    inpReason: 'No interaction scenario was measured; INP is not inferred',
    requestCount: distribution(requestCounts),
    imageRequestCount: distribution(imageCounts),
    navigationHtmlTransfer: transferDistribution(
      navigationValues,
      navigationUnmeasurable,
      'navigation HTML transfer',
    ),
    resourceTransferSubtotal: transferDistribution(
      resourceSubtotals,
      resourceUnmeasurable,
      'resource transfer',
    ),
    pageTotalTransfer: null,
    pageTotalTransferReason:
      'A page-wide total is not reported because navigation and resource transferSize values may be zero, cached, or unavailable',
  };
}

async function pathExists(pathname) {
  try {
    await lstat(pathname);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function defaultGitReader(root, outDir) {
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const output = execFileSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'], {
    cwd: root,
    encoding: 'utf8',
  });
  const relativeOutput = path.relative(root, outDir).split(path.sep).join('/');
  const dirty = output
    .split('\0')
    .filter(Boolean)
    .map(entry => entry.slice(3))
    .filter(file => file !== relativeOutput && !file.startsWith(`${relativeOutput}/`));
  return { sha, dirty };
}

function assertRevision(state, expectedSha, phase) {
  if (!state || state.sha !== expectedSha)
    throw new Error(`Git SHA ${phase} build does not match requested SHA`);
  if (!Array.isArray(state.dirty) || state.dirty.length) throw new Error(`Checkout is dirty ${phase} build`);
}

async function defaultPreview({
  root,
  productionDist,
  previewImpl,
  buildImpl,
  runChildImpl,
  withDeadline,
  remainingMs,
  verifyAfterBuild,
}) {
  if (await withDeadline(() => pathExists(productionDist), 'check fresh build directory')) {
    throw new Error('Production build directory must be new for every QX4 run');
  }
  if (buildImpl) {
    await withDeadline(
      () =>
        buildImpl({
          root,
          configFile: path.join(root, 'vite.config.js'),
          mode: 'production',
          build: { outDir: productionDist, emptyOutDir: true },
        }),
      'production build',
    );
  } else {
    const viteCli = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
    const result = await withDeadline(
      () =>
        runChildImpl({
          argv: [
            'npm',
            'run',
            'build',
            '--',
            '--config',
            path.join(root, 'vite.config.js'),
            '--outDir',
            productionDist,
            '--emptyOutDir',
          ],
          cwd: root,
          timeoutMs: Math.max(1, remainingMs()),
          killGraceMs: 1000,
          env: process.env,
        }),
      'production build process',
    );
    if (result.timedOut) throw new Error('QX4 total deadline exceeded during production build process');
    if (result.exitCode !== 0)
      throw new Error(
        `Production build failed with exit ${result.exitCode}: ${String(result.stderr ?? '').slice(-1000)}`,
      );
  }
  const indexPath = path.join(productionDist, 'index.html');
  const index = await withDeadline(() => readFile(indexPath, 'utf8'), 'verify fresh production index');
  if (!index.includes('<') || !index.trim())
    throw new Error('Fresh production build is missing a valid index.html');
  await verifyAfterBuild();
  const server = await withDeadline(
    () =>
      previewImpl({
        root,
        configFile: path.join(root, 'vite.config.js'),
        build: { outDir: productionDist },
        preview: { host: '127.0.0.1', port: 0, strictPort: false },
      }),
    'start production preview',
    resource => boundedClose(resource),
  );
  const address = server.httpServer?.address?.();
  const origin =
    typeof address === 'object' && address && address.address === '127.0.0.1'
      ? `http://127.0.0.1:${address.port}`
      : server.origin;
  if (!origin || new URL(origin).hostname !== '127.0.0.1') {
    await boundedClose(server);
    throw new Error('Production preview must bind to IPv4 loopback');
  }
  return { server, origin };
}

function makeObservation(testCase, samples, reason) {
  return {
    checkId: testCase.checkId,
    engine: testCase.engine,
    status: 'UNVERIFIED',
    reason,
    evidencePaths: ['envelope.json', 'raw-samples.json'],
    metrics: samples.length ? aggregateSamples(samples) : null,
  };
}

function resourceType(request) {
  try {
    const value = request.resourceType?.();
    return typeof value === 'string' && /^[a-z-]{1,24}$/.test(value) ? value : 'other';
  } catch {
    return 'other';
  }
}

function safeError(error) {
  const name = /^[A-Za-z]{1,40}$/.test(error?.name ?? '') ? error.name : 'Error';
  const message = String(error?.message ?? error ?? 'unknown error')
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/[\r\n]/g, ' ')
    .slice(0, 240);
  return `${name}: ${message}`;
}

function requestIsLoopback(request, origin) {
  try {
    return new URL(request.url()).origin === origin;
  } catch {
    return false;
  }
}

async function readPackageVersion(root, name, withDeadline) {
  try {
    return JSON.parse(
      await withDeadline(
        () => readFile(path.join(root, 'node_modules', name, 'package.json'), 'utf8'),
        `read ${name} version`,
      ),
    ).version;
  } catch {
    return null;
  }
}

export async function runPerformance({
  root,
  outDir,
  sha,
  engine = 'chromium',
  buildImpl = null,
  previewImpl = preview,
  runChildImpl = runChild,
  browserType = engine === 'webkit' ? webkit : chromium,
  fixtureInstaller = installFixtures,
  waitImpl,
  readinessImpl = waitForPhotographyReadiness,
  nowImpl = now,
  timeoutMs = TOTAL_TIMEOUT_MS,
  channel = process.env.QA_BROWSER_CHANNEL,
  gitReader = defaultGitReader,
} = {}) {
  root = path.resolve(root ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'));
  if (!['chromium', 'webkit'].includes(engine))
    throw new TypeError(`Unsupported performance engine: ${engine}`);
  if (typeof sha !== 'string' || !/^[a-f0-9]{40,64}$/i.test(sha))
    throw new TypeError('A verified Git SHA is required');
  if (!outDir) throw new TypeError('An output directory is required');
  const safeOut = await assertOutputDirectory(root, path.resolve(outDir));
  if (await pathExists(safeOut)) throw new Error('QX4 output leaf must be new and empty');

  const started = nowImpl();
  const deadline = started + timeoutMs;
  const testCases = qualityCases().map(testCase => ({ ...testCase, engine }));
  const observations = testCases.map(testCase =>
    makeObservation(testCase, [], 'Not measured because the run did not reach this case'),
  );
  const rawSamples = [];
  const errors = [];
  const blockedExternalOrigins = [];
  let server;
  let browser;
  let browserVersion = null;
  let buildStarted = false;
  let activeIndex = -1;
  let activeSamples = [];
  let runStatus = 'UNVERIFIED';
  let productionDist = path.join(safeOut, 'production-dist');
  let cleanupOutcomes = { contexts: [], browser: { outcome: 'not-owned' }, server: { outcome: 'not-owned' } };

  const remainingMs = () => Math.max(0, deadline - nowImpl());
  const withDeadline = async (operation, label, closeLateResource = null) => {
    const remaining = remainingMs();
    if (remaining <= 0) throw new Error(`QX4 total deadline of 10 minutes exceeded before ${label}`);
    let timer;
    const pending = Promise.resolve().then(operation);
    try {
      return await Promise.race([
        pending,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`QX4 total deadline of 10 minutes exceeded during ${label}`)),
            remaining,
          );
        }),
      ]);
    } catch (error) {
      if (/deadline/i.test(error?.message ?? '') && closeLateResource)
        pending.then(closeLateResource).catch(() => {});
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
  const waitWindow = async page => {
    await withDeadline(
      () => (waitImpl ? waitImpl(OBSERVATION_WINDOW_MS, page) : page.waitForTimeout(OBSERVATION_WINDOW_MS)),
      '10 second observation window',
    );
  };
  const fixtureDigest = digest(
    JSON.stringify({
      site: browserFixtures.site,
      projects: browserFixtures.projects,
      albums: browserFixtures.albums,
      image: browserFixtures.imageSvg.toString('base64'),
    }),
  );
  let gitStateBefore = null;

  try {
    await mkdir(path.dirname(safeOut), { recursive: true, mode: 0o700 });
    await withDeadline(async () => {
      gitStateBefore = await gitReader(root, safeOut);
      assertRevision(gitStateBefore, sha, 'before');
    }, 'Git SHA and clean-check verification');
    await mkdir(safeOut, { mode: 0o700 });

    await withDeadline(async () => {
      buildStarted = true;
      const { server: openedServer, origin } = await defaultPreview({
        root,
        productionDist,
        previewImpl,
        buildImpl,
        runChildImpl,
        withDeadline,
        remainingMs,
        verifyAfterBuild: async () => {
          const state = await gitReader(root, safeOut);
          assertRevision(state, sha, 'after');
          if (gitStateBefore.sha !== state.sha) throw new Error('Git SHA changed while QX4 was building');
        },
      });
      server = openedServer;
      const launch = await withDeadline(
        () =>
          browserType.launch({
            ...launchOptions({ engine, channel: engine === 'chromium' ? channel : undefined }),
            timeout: Math.max(1, Math.min(30_000, remainingMs())),
          }),
        'browser launch',
        resource => boundedClose(resource),
      );
      browser = launch;
      browserVersion = typeof browser.version === 'function' ? browser.version() : null;

      for (let index = 0; index < testCases.length; index += 1) {
        activeIndex = index;
        activeSamples = [];
        const testCase = testCases[index];
        for (let repeat = 1; repeat <= REPEATS; repeat += 1) {
          const context = await withDeadline(
            () => browser.newContext({ viewport: testCase.viewport, serviceWorkers: 'block' }),
            'browser context creation',
            resource => boundedClose(resource),
          );
          const localResourceFailures = [];
          let localResourceFailureCount = 0;
          let pageErrorCount = 0;
          let blockedExternalCount = 0;
          try {
            await installObservers(context, withDeadline);
            const blockedRequests = [];
            const interceptedStylesheets = [];
            await withDeadline(
              () =>
                fixtureInstaller(
                  context,
                  origin,
                  blockedExternalOrigins,
                  blockedRequests,
                  interceptedStylesheets,
                ),
              'install local fixtures',
            );
            const page = await withDeadline(() => context.newPage(), 'new page');
            await withDeadline(() => page.setViewportSize(testCase.viewport), 'set viewport');
            page.on('pageerror', () => {
              pageErrorCount += 1;
            });
            page.on('requestfailed', request => {
              if (!requestIsLoopback(request, origin)) {
                blockedExternalCount += 1;
                return;
              }
              localResourceFailureCount += 1;
              if (localResourceFailures.length < 20)
                localResourceFailures.push({ kind: 'requestfailed', resourceType: resourceType(request) });
            });
            page.on('response', response => {
              let status;
              let request;
              try {
                status = response.status();
                request = response.request();
              } catch {
                return;
              }
              if (!requestIsLoopback(request, origin)) {
                blockedExternalCount += 1;
                return;
              }
              if (status >= 400) {
                localResourceFailureCount += 1;
                if (localResourceFailures.length < 20)
                  localResourceFailures.push({ kind: 'http', status, resourceType: resourceType(request) });
              }
            });
            const response = await withDeadline(
              () =>
                page.goto(new URL(testCase.route.path, origin).href, {
                  waitUntil: 'domcontentloaded',
                  timeout: Math.max(1, Math.min(30_000, remainingMs())),
                }),
              `navigate ${testCase.route.path}`,
            );
            const httpStatus = typeof response?.status === 'function' ? response.status() : null;
            await withDeadline(async () => {
              await page
                .locator(testCase.route.selector)
                .waitFor({ state: 'visible', timeout: Math.max(1, Math.min(15_000, remainingMs())) });
              if (testCase.route.path === '/fotografia') await readinessImpl(page, testCase.viewport);
            }, `readiness ${testCase.route.path}`);
            await waitWindow(page);
            const measurement = await readSample(page, withDeadline);
            const sample = {
              route: testCase.route.path,
              viewport: testCase.viewport,
              repeat,
              httpStatus,
              clsSupported: measurement.clsSupported,
              layoutShiftEntries: measurement.layoutShiftEntries,
              attribution: measurement.attribution.map(safeAttribution),
              lcpSupported: measurement.lcpSupported,
              lcp: measurement.lcp,
              navigationTransferSize: measurement.navigationTransferSize,
              resources: measurement.resources,
              resourceFailures: localResourceFailures,
              resourceFailureCount: localResourceFailureCount,
              pageErrorCount,
              blockedExternalRequestCount: blockedExternalCount + blockedRequests.length,
              interceptedFontStylesheetCount: interceptedStylesheets.length,
            };
            activeSamples.push(sample);
            rawSamples.push(sample);
            if (httpStatus !== 200)
              errors.push(
                `${testCase.route.path} ${testCase.viewport.width}x${testCase.viewport.height} run ${repeat}: document HTTP status ${httpStatus ?? 'unknown'}`,
              );
            if (localResourceFailureCount)
              errors.push(
                `${testCase.route.path} ${testCase.viewport.width}x${testCase.viewport.height} run ${repeat}: ${localResourceFailureCount} local resource request(s) failed`,
              );
            if (pageErrorCount)
              errors.push(
                `${testCase.route.path} ${testCase.viewport.width}x${testCase.viewport.height} run ${repeat}: ${pageErrorCount} page error(s)`,
              );
          } catch (error) {
            const message = safeError(error);
            const sample = {
              route: testCase.route.path,
              viewport: testCase.viewport,
              repeat,
              error: message,
              clsSupported: false,
              layoutShiftEntries: [],
              attribution: [],
              lcpSupported: false,
              lcp: null,
              navigationTransferSize: null,
              resources: [],
              resourceFailures: localResourceFailures,
              resourceFailureCount: localResourceFailureCount,
              pageErrorCount,
              blockedExternalRequestCount: blockedExternalCount,
              interceptedFontStylesheetCount: 0,
            };
            activeSamples.push(sample);
            rawSamples.push(sample);
            errors.push(
              `${testCase.route.path} ${testCase.viewport.width}x${testCase.viewport.height} run ${repeat}: ${message}`,
            );
            if (/deadline/i.test(message)) throw error;
          } finally {
            cleanupOutcomes.contexts.push(await boundedClose(context));
          }
        }
        const complete =
          activeSamples.length === REPEATS &&
          activeSamples.every(
            sample =>
              sample.httpStatus === 200 &&
              !sample.error &&
              sample.resourceFailureCount === 0 &&
              sample.pageErrorCount === 0,
          );
        const resourceFailure = activeSamples.some(
          sample => sample.resourceFailureCount > 0 || sample.pageErrorCount > 0,
        );
        const reason = resourceFailure
          ? 'Local critical resources returned HTTP errors, failed, or raised page errors; samples are incomplete. Synthetic fixtures and unavailable final fonts also keep field comparison UNVERIFIED.'
          : complete
            ? 'Production-preview samples are complete, but synthetic fixtures and unavailable final fonts prevent field-performance comparison'
            : 'One or more cold samples could not be completed; diagnostic evidence is incomplete';
        observations[index] = makeObservation(testCase, activeSamples, reason);
        activeIndex = -1;
        activeSamples = [];
      }
    }, 'production performance run');
  } catch (error) {
    const message = safeError(error);
    errors.push(message);
    if (activeIndex >= 0) {
      const testCase = testCases[activeIndex];
      observations[activeIndex] = makeObservation(
        testCase,
        activeSamples,
        'This case was interrupted by the run deadline or a runner error; observations are incomplete and UNVERIFIED',
      );
    }
  } finally {
    const browserClose = await boundedClose(browser);
    const serverClose = await boundedClose(server);
    cleanupOutcomes = { ...cleanupOutcomes, browser: browserClose, server: serverClose };
    for (const [resource, outcome] of [
      ['browser', browserClose],
      ['server', serverClose],
      ...cleanupOutcomes.contexts.map((outcome, index) => [`context ${index + 1}`, outcome]),
    ]) {
      if (['rejected', 'timed-out'].includes(outcome.outcome))
        errors.push(
          `${resource} cleanup ${outcome.outcome}${outcome.reason ? `: ${safeError(new Error(outcome.reason))}` : ''}`,
        );
    }
  }

  const finalize = async () => {
    if (!(await pathExists(safeOut))) await mkdir(safeOut, { mode: 0o700 });
    const packageVersion = async name => {
      try {
        return JSON.parse(await readFile(path.join(root, 'node_modules', name, 'package.json'), 'utf8'))
          .version;
      } catch {
        return null;
      }
    };
    const environment = environmentFor({
      engine,
      browserVersion,
      channel,
      fixtureDigest,
      toolVersions: { playwright: await packageVersion('playwright'), vite: await packageVersion('vite') },
    });
    const report = {
      schemaVersion: 1,
      sha,
      environment,
      observations,
      rawSamples,
      run: {
        status: runStatus,
        startedAt: new Date(started).toISOString(),
        finishedAt: new Date(nowImpl()).toISOString(),
        observationWindowMs: OBSERVATION_WINDOW_MS,
        repeats: REPEATS,
        buildStarted,
        buildOutput: 'production-dist',
        errors,
        blockedExternalRequestCount: blockedExternalOrigins.length,
        cleanupOutcomes,
        cachePolicy: 'Fresh isolated browser context per sample',
        fontDigest: null,
        catalogDigest: null,
        navigationHtmlTransferAndResourceSubtotalsAreSeparate: true,
      },
    };
    report.observations = importQualityEnvelope({
      envelope: report,
      expectedSha: sha,
      expectedEnvironment: environment,
    });
    await writeFile(path.join(safeOut, 'raw-samples.json'), `${JSON.stringify(rawSamples, null, 2)}\n`, {
      mode: 0o600,
      flag: 'wx',
    });
    await writeFile(path.join(safeOut, 'envelope.json'), `${JSON.stringify(report, null, 2)}\n`, {
      mode: 0o600,
      flag: 'wx',
    });
    return report;
  };
  return finalize();
}

async function cli() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  if (path.resolve(process.cwd()) !== root) throw new Error('Run QX4 CLI from the repository root');
  const args = process.argv.slice(2);
  let requestedOut;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--out' && args[index + 1] && !args[index + 1].startsWith('--'))
      requestedOut = args[++index];
    else throw new Error(`Unknown or incomplete argument: ${args[index]}`);
  }
  const initial = await defaultGitReader(root, path.join(root, '.superpowers', 'qa', 'not-yet-created'));
  if (initial.dirty.length)
    throw new Error('QX4 requires a clean checkout so its SHA identifies the tested source');
  const outDir = path.resolve(
    root,
    requestedOut ??
      path.join('.superpowers', 'qa', `qx4-performance-${new Date().toISOString().replaceAll(':', '-')}`),
  );
  const report = await runPerformance({ root, outDir, sha: initial.sha, engine: 'chromium' });
  process.stdout.write(
    `${JSON.stringify({ sha: report.sha, status: report.run.status, observations: report.observations.length, rawSamples: report.rawSamples.length, outDir }, null, 2)}\n`,
  );
  if (report.run.status !== 'PASS') process.exitCode = 3;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  cli().catch(error => {
    process.stderr.write(`${error.stack ?? error.message}\n`);
    process.exitCode = 1;
  });
}
