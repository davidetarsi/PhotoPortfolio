import { connect } from 'node:net';
import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { startWorkerHarness } from '../integration/harness.js';
import { isRegisteredWorkerOrigin, resolveRegisteredWorkerUrl } from '../integration/worker-origin.js';

let harness;
let testErrors = [];
const evidence = {
  contactPost: false,
  contactPostHasQaToken: false,
  publicApi: false,
  siteverifyMockHits: 0,
  notificationMockHits: 0,
  privateMessageStored: false,
  publicBucketClean: false,
  harnessClosed: false,
  portClosed: false,
  turnstileScriptMocked: false,
  syntheticImageMocks: 0,
  browserRequestOrigins: [],
  blockedExternalRequests: [],
  cspUpgradedWorkerRequests: [],
  registeredWorkerOrigin: null,
  finalPageUrls: [],
  workerRequests: [],
  blockedExternalHosts: [],
  nativeHttpsOrigin: false,
  browserWorkerRequestsHttps: false,
  browserWorkerOriginMatches: true,
};

async function preparePage(page) {
  const localOrigin = harness.origin;
  page.on('request', request => {
    const url = new URL(request.url());
    if (resolveRegisteredWorkerUrl(request.url(), localOrigin)) {
      evidence.browserRequestOrigins.push(url.origin);
      evidence.workerRequests.push({ method: request.method(), path: url.pathname });
      evidence.browserWorkerOriginMatches &&= isRegisteredWorkerOrigin(request.url(), localOrigin);
      if (url.protocol === 'https:' && url.origin === localOrigin) evidence.browserWorkerRequestsHttps = true;
      if (url.pathname.startsWith('/api/data/')) evidence.publicApi = true;
      if (url.pathname === '/api/contact' && request.method() === 'POST') {
        evidence.contactPost = true;
        try {
          evidence.contactPostHasQaToken = request.postDataJSON()?.['cf-turnstile-response'] === 'qa-token';
        } catch {
          /* A body that is not JSON carries no token. */
        }
      }
    }
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const workerUrl = resolveRegisteredWorkerUrl(url.href, localOrigin);
    if (workerUrl) return route.continue();
    if (
      url.port === new URL(localOrigin).port &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    ) {
      evidence.browserWorkerOriginMatches = false;
      evidence.cspUpgradedWorkerRequests.push({
        source: url.origin,
        registered: localOrigin,
        path: url.pathname,
      });
      evidence.blockedExternalRequests.push({
        origin: url.origin,
        path: url.pathname,
        reason: 'Unregistered loopback origin rejected by egress guard',
      });
      return route.abort('blockedbyclient');
    }
    if (url.hostname === 'challenges.cloudflare.com' && url.pathname === '/turnstile/v0/api.js') {
      evidence.turnstileScriptMocked = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `window.turnstile = {
          render(_target, options) { options.callback?.('qa-token'); return 'qa-widget'; },
          getResponse() { return 'qa-token'; },
          reset() {},
          remove() { return true; }
        };`,
      });
    }
    if (
      url.origin === 'https://qa-images.invalid' &&
      ['/qa-gallery/cover.webp', '/qa-gallery/street.webp'].includes(url.pathname)
    ) {
      evidence.syntheticImageMocks += 1;
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#376b74"/></svg>',
      });
    }
    evidence.blockedExternalHosts.push(url.hostname);
    evidence.blockedExternalRequests.push({ origin: url.origin, path: url.pathname });
    return route.abort('blockedbyclient');
  });
}

function portReachable(port) {
  return new Promise(resolve => {
    const socket = connect({ host: '127.0.0.1', port });
    const finish = reachable => {
      socket.destroy();
      resolve(reachable);
    };
    socket.setTimeout(500, () => finish(true));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

test.beforeAll(async () => {
  harness = await startWorkerHarness({
    root: process.cwd(),
    outDir: `${process.env.QA_WORKER_OUT_DIR}/harness`,
  });
});

test.beforeEach(async () => {
  await harness.reset();
});

test.afterAll(async () => {
  if (!harness) return;
  const activeOrigin = harness.origin;
  try {
    evidence.siteverifyMockHits = harness.siteverifyCalls.length;
    evidence.notificationMockHits = harness.notificationCalls.length;
    const messages = (await harness.env.PRIVATE_BUCKET.list()).objects;
    evidence.privateMessageStored = messages.length === 1;
    if (messages.length === 1) {
      const stored = await harness.env.PRIVATE_BUCKET.get(messages[0].key);
      const body = await stored.text();
      evidence.privateMessageStored &&= body.includes('Synthetic QA only');
    }
    evidence.publicBucketClean =
      (await harness.env.BUCKET.list({ prefix: '_messages/' })).objects.length === 0;
  } catch (error) {
    testErrors.push(`Evidence collection failed: ${error.message}`);
  } finally {
    if (new URL(harness.origin).protocol !== 'https:')
      testErrors.push('Worker browser harness did not use native HTTPS');
    if (!evidence.browserWorkerRequestsHttps)
      testErrors.push('Browser made no request to the Worker over HTTPS');
    if (!evidence.browserWorkerOriginMatches)
      testErrors.push('Browser Worker request did not match the registered origin');
    if (evidence.cspUpgradedWorkerRequests.length)
      testErrors.push('CSP-upgraded Worker request bypassed the registered HTTPS origin');
    try {
      await harness.close();
      evidence.harnessClosed = true;
    } catch (error) {
      testErrors.push(`Harness cleanup failed: ${error.message}`);
    }
    const port = Number(new URL(activeOrigin).port);
    evidence.portClosed = !(await portReachable(port));
    if (!evidence.portClosed) testErrors.push('Worker listener remained reachable after cleanup');
    await writeFile(process.env.QA_WORKER_EVIDENCE_PATH, `${JSON.stringify(evidence, null, 2)}\n`, {
      mode: 0o600,
    });
  }
  if (testErrors.length) throw new Error(testErrors.join('\n'));
});

test('Worker serves public data and its contact and album pages', async ({ page }) => {
  await preparePage(page);
  const registeredOrigin = harness.origin;
  evidence.registeredWorkerOrigin = registeredOrigin;
  evidence.nativeHttpsOrigin = new URL(registeredOrigin).protocol === 'https:';
  expect(evidence.nativeHttpsOrigin).toBe(true);
  const about = await page.goto(`${harness.origin}/about`);
  expect(about?.status()).toBe(200);
  expect(isRegisteredWorkerOrigin(page.url(), registeredOrigin)).toBe(true);
  evidence.finalPageUrls.push(page.url());
  await expect(page.locator('.cartiglio h1')).toBeVisible();

  const api = await page.evaluate(async () => {
    const paths = [
      '/api/data/site',
      '/api/data/config',
      '/api/data/albums',
      '/api/data/albums/qa-gallery/manifest',
      '/api/data/albums/missing/manifest',
    ];
    const responses = await Promise.all(
      paths.map(async url => {
        const response = await fetch(url);
        return { url, status: response.status, body: await response.json() };
      }),
    );
    return responses;
  });
  expect(api.map(item => item.status)).toEqual([200, 200, 200, 200, 404]);
  expect(api[0].body.name).toBe('Davide Tarsi');
  expect(api[1].body).toEqual({ r2PublicUrl: 'https://qa-images.invalid', turnstileSitekey: 'qa-sitekey' });
  expect(api[3].body).toHaveLength(2);

  const album = await page.goto(`${harness.origin}/qa-gallery`);
  expect(album?.status()).toBe(200);
  expect(isRegisteredWorkerOrigin(page.url(), registeredOrigin)).toBe(true);
  evidence.finalPageUrls.push(page.url());
  await expect(page.locator('#photo-atlas-album h2')).toHaveText('Galleria di prova');
});

test('Worker gives the board and every project their own head, and 404 to the others', async ({ page }) => {
  await preparePage(page);
  // The harness certificate is known to the page only, so the raw answers are read from there.
  await page.goto(`${harness.origin}/about`);
  const read = url =>
    page.evaluate(async path => {
      const response = await fetch(path);
      const head = new DOMParser().parseFromString(await response.text(), 'text/html');
      return {
        status: response.status,
        csp: response.headers.get('content-security-policy') ?? '',
        title: head.title,
        image: head.querySelector('meta[property="og:image"]')?.content ?? null,
        blocking: head.querySelector('script[type="module"]')?.getAttribute('blocking'),
      };
    }, url);
  const board = await read('/software');
  expect(board).toMatchObject({ status: 200, title: 'Software — Davide Tarsi', blocking: 'render' });
  expect(board.image).toContain('/og/scheda-software.jpg');
  expect(board.csp).toContain("style-src 'self'");
  const project = await read('/software/valigia');
  expect(project).toMatchObject({
    status: 200,
    title: 'Valigia — Davide Tarsi',
    image: 'https://qa-images.invalid/_collections/software/valigia/insieme.webp',
  });
  expect((await read('/software/none')).status).toBe(404);

  const violations = [];
  page.on('console', message => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  await page.goto(`${harness.origin}/software/valigia`);
  await expect(page.locator('#software-project h2')).toHaveText('Valigia');
  await page.getByRole('button', { name: 'Chiudi il progetto' }).click();
  await page.locator('[data-board-menu]').click();
  await expect(page.locator('#board-menu[open]')).toBeVisible();
  expect(violations).toEqual([]);

  // A document the page cannot read never becomes a 404.
  await harness.env.BUCKET.put('_collections/software.json', '{"tagline":3}');
  expect((await read('/software/valigia')).status).toBe(200);
  await page.goto(`${harness.origin}/software`);
  await expect(page.locator('#progetti')).toContainText('I progetti non sono disponibili ora.');
});

test('browser contact form posts to the Worker and stores the message privately', async ({ page }) => {
  evidence.contactPost = false;
  evidence.contactPostHasQaToken = false;
  evidence.turnstileScriptMocked = false;
  await preparePage(page);
  const registeredOrigin = harness.origin;
  evidence.registeredWorkerOrigin = registeredOrigin;
  evidence.nativeHttpsOrigin = new URL(registeredOrigin).protocol === 'https:';
  expect(evidence.nativeHttpsOrigin).toBe(true);
  const about = await page.goto(`${harness.origin}/about`);
  expect(about?.status()).toBe(200);
  expect(isRegisteredWorkerOrigin(page.url(), registeredOrigin)).toBe(true);
  evidence.finalPageUrls.push(page.url());
  const form = page.locator('.contact-form');
  await expect(form).toBeVisible();
  await expect(form.locator('.contact-form__turnstile')).toHaveAttribute('data-sitekey', 'qa-sitekey');
  await expect.poll(() => evidence.turnstileScriptMocked).toBe(true);
  await page.waitForFunction(() => window.turnstile?.getResponse?.() === 'qa-token');
  await form.locator('[name="name"]').fill('QA Browser User');
  await form.locator('[name="email"]').fill('browser@example.invalid');
  await form.locator('[name="message"]').fill('Synthetic QA only');

  const responsePromise = page.waitForResponse(
    response =>
      resolveRegisteredWorkerUrl(response.url(), harness.origin) === `${harness.origin}/api/contact` &&
      response.request().method() === 'POST',
  );
  await form.locator('.contact-form__submit').click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(response.request().postDataJSON()['cf-turnstile-response']).toBe('qa-token');
  evidence.contactPostHasQaToken = true;
  expect(evidence.turnstileScriptMocked).toBe(true);
  await expect(form.locator('.contact-form__feedback')).toContainText('Messaggio arrivato');

  const messages = (await harness.env.PRIVATE_BUCKET.list()).objects;
  expect(messages).toHaveLength(1);
  const saved = await harness.env.PRIVATE_BUCKET.get(messages[0].key);
  expect(await saved.text()).toContain('Synthetic QA only');
  expect((await harness.env.BUCKET.list({ prefix: '_messages/' })).objects).toHaveLength(0);
  expect(harness.siteverifyCalls).toHaveLength(1);
  expect(harness.notificationCalls).toHaveLength(1);
});
