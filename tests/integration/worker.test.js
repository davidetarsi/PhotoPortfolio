import { expect, test } from 'vitest';
import https from 'node:https';
import { connect } from 'node:net';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startWorkerHarness, withIsolatedWranglerEnvironment } from './harness.js';

const payload = {
  name: 'QA User',
  email: 'qa@example.invalid',
  message: 'Synthetic QA only',
  'cf-turnstile-response': 'qa-token',
};

function contact(h, ip, body = payload) {
  return h.server.fetch('/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: JSON.stringify(body),
  });
}

async function getJsonOverVerifiedTls(url, certificatePath) {
  const ca = await readFile(certificatePath);
  return new Promise((resolve, reject) => {
    https
      .get(url, { ca, timeout: 5000 }, response => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', chunk => {
          body += chunk;
        });
        response.on('end', () => {
          try {
            resolve({ status: response.statusCode, body: JSON.parse(body) });
          } catch (error) {
            reject(error);
          }
        });
      })
      .on('timeout', () => reject(new Error('Verified TLS request timed out')))
      .on('error', reject);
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

test('disables Wrangler log files only inside the isolated environment and restores prior values', async () => {
  const scratch = await mkdtemp(path.join(os.tmpdir(), 'qa03-harness-env-'));
  const envKeys = [
    'HOME',
    'XDG_CONFIG_HOME',
    'XDG_DATA_HOME',
    'WRANGLER_SEND_METRICS',
    'WRANGLER_WRITE_LOGS',
    'WRANGLER_HTTPS_KEY_PATH',
    'WRANGLER_HTTPS_CERT_PATH',
  ];
  const original = new Map(envKeys.map(key => [key, process.env[key]]));
  const before = {
    HOME: '/private/tmp/qa03-original-home',
    XDG_CONFIG_HOME: '/private/tmp/qa03-original-xdg-config',
    XDG_DATA_HOME: '/private/tmp/qa03-original-xdg-data',
    WRANGLER_SEND_METRICS: 'qa-original-metrics',
    WRANGLER_WRITE_LOGS: 'true',
    WRANGLER_HTTPS_KEY_PATH: '/private/tmp/qa03-original-key-path',
    WRANGLER_HTTPS_CERT_PATH: '/private/tmp/qa03-original-cert-path',
  };
  Object.assign(process.env, before);
  try {
    await withIsolatedWranglerEnvironment(
      () => {
        expect(process.env.HOME).toBe(scratch);
        expect(process.env.XDG_CONFIG_HOME).toBe(path.join(scratch, '.config'));
        expect(process.env.XDG_DATA_HOME).toBe(path.join(scratch, '.local', 'share'));
        expect(process.env.WRANGLER_SEND_METRICS).toBe('false');
        expect(process.env.WRANGLER_WRITE_LOGS).toBe('false');
        expect(process.env.WRANGLER_HTTPS_KEY_PATH).toBe('/private/tmp/qa03-generated-key');
        expect(process.env.WRANGLER_HTTPS_CERT_PATH).toBe('/private/tmp/qa03-generated-cert');
      },
      scratch,
      { keyPath: '/private/tmp/qa03-generated-key', certPath: '/private/tmp/qa03-generated-cert' },
    );
    expect(Object.fromEntries(envKeys.map(key => [key, process.env[key]]))).toEqual(before);
    await expect(
      withIsolatedWranglerEnvironment(() => {
        expect(process.env.WRANGLER_WRITE_LOGS).toBe('false');
        throw new Error('synthetic scoped failure');
      }, scratch),
    ).rejects.toThrow('synthetic scoped failure');
    expect(Object.fromEntries(envKeys.map(key => [key, process.env[key]]))).toEqual(before);
  } finally {
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await rm(scratch, { recursive: true, force: true });
  }
});

test('contact failures are rejected and successful contact stays in the private local bucket', async () => {
  const managedEnv = {
    HOME: '/private/tmp/qa03-original-home',
    XDG_CONFIG_HOME: '/private/tmp/qa03-original-xdg-config',
    XDG_DATA_HOME: '/private/tmp/qa03-original-xdg-data',
    WRANGLER_SEND_METRICS: 'qa-original-metrics',
    WRANGLER_WRITE_LOGS: 'qa-original-write-logs',
    WRANGLER_HTTPS_KEY_PATH: '/private/tmp/qa03-original-key-path',
    WRANGLER_HTTPS_CERT_PATH: '/private/tmp/qa03-original-cert-path',
  };
  const previousEnv = new Map(Object.keys(managedEnv).map(key => [key, process.env[key]]));
  Object.assign(process.env, managedEnv);
  let h;
  try {
    h = await startWorkerHarness({ root: process.cwd(), outDir: '.superpowers/qa/worker-contract' });
    expect(Object.fromEntries(Object.keys(managedEnv).map(key => [key, process.env[key]]))).toEqual(
      managedEnv,
    );
    expect(new URL(h.origin).protocol).toBe('https:');
    expect(['127.0.0.1', 'localhost']).toContain(new URL(h.origin).hostname);
    expect(path.dirname(h.isolation.wranglerConfigPath)).toBe(h.isolation.harnessRoot);
    expect(path.dirname(h.isolation.viteConfigPath)).toBe(h.isolation.envDir);
    expect(path.dirname(h.isolation.viteWranglerConfigPath)).toBe(h.isolation.envDir);
    expect(path.relative(h.isolation.harnessRoot, h.isolation.envDir)).toMatch(/^\.vite-build-/);
    const pageResponse = await h.server.fetch('/about');
    expect(pageResponse.headers.get('Content-Security-Policy')).toContain(
      'https://challenges.cloudflare.com',
    );
    const configResponse = await h.server.fetch('/api/data/config');
    expect(configResponse.status).toBe(200);
    const expectedConfig = {
      r2PublicUrl: 'https://qa-images.invalid',
      turnstileSitekey: 'qa-sitekey',
    };
    expect(await configResponse.json()).toEqual(expectedConfig);
    const tlsConfig = await getJsonOverVerifiedTls(
      `${h.origin}/api/data/config`,
      h.isolation.tlsCertificatePath,
    );
    expect(tlsConfig).toEqual({ status: 200, body: expectedConfig });
    expect(path.dirname(h.isolation.tlsCertificatePath)).toBe(h.isolation.tlsDirectory);
    expect((await fetch('https://qa-outbound.invalid/unhandled')).status).toBe(500);
    expect(
      (await fetch(`https://127.0.0.1:${Number(new URL(h.origin).port) + 1}/unregistered-port`)).status,
    ).toBe(500);

    expect((await contact(h, '192.0.2.10', {})).status).toBe(400);
    expect(h.siteverifyCalls).toHaveLength(0);

    expect(
      (await contact(h, '192.0.2.11', { ...payload, 'cf-turnstile-response': 'rejected-token' })).status,
    ).toBe(403);
    expect(h.siteverifyCalls).toHaveLength(1);
    expect(h.siteverifyCalls[0]).toEqual({ response: 'rejected-token', secretIsQa: true });

    h.setVerificationResponse({ success: true, hostname: 'wrong.qa.invalid', action: 'contact' });
    expect((await contact(h, '192.0.2.12')).status).toBe(403);
    h.setVerificationResponse({
      success: true,
      hostname: new URL(h.origin).hostname,
      action: 'wrong-action',
    });
    expect((await contact(h, '192.0.2.13')).status).toBe(403);
    h.setVerificationResponse(null);

    const beforeHoneypot = (await h.env.PRIVATE_BUCKET.list()).objects.length;
    expect((await contact(h, '192.0.2.14', { botcheck: 'synthetic' })).status).toBe(200);
    expect((await h.env.PRIVATE_BUCKET.list()).objects).toHaveLength(beforeHoneypot);

    h.setNotificationStatus(503);
    expect((await contact(h, '192.0.2.15')).status).toBe(200);
    expect(h.siteverifyCalls).toHaveLength(4);
    expect(h.notificationCalls).toHaveLength(1);
    expect((await h.env.PRIVATE_BUCKET.list()).objects).toHaveLength(1);
    expect((await h.env.BUCKET.list({ prefix: '_messages/' })).objects).toHaveLength(0);

    expect((await contact(h, '192.0.2.15')).status).toBe(429);
    expect((await h.env.PRIVATE_BUCKET.list()).objects).toHaveLength(1);
    const [storedMessage] = (await h.env.PRIVATE_BUCKET.list()).objects;
    const message = await h.env.PRIVATE_BUCKET.get(storedMessage.key);
    expect(await message.text()).toContain('Synthetic QA only');

    expect((await h.server.fetch('/api/data/site')).status).toBe(200);
    expect((await h.server.fetch('/api/data/albums/qa-gallery/manifest')).status).toBe(200);
    expect((await h.server.fetch('/api/data/albums/missing/manifest')).status).toBe(404);

    await h.reset();
    expect(Object.fromEntries(Object.keys(managedEnv).map(key => [key, process.env[key]]))).toEqual(
      managedEnv,
    );
    expect(new URL(h.origin).protocol).toBe('https:');
    expect(h.siteverifyCalls).toHaveLength(0);
    expect(h.notificationCalls).toHaveLength(0);
    expect(
      await getJsonOverVerifiedTls(`${h.origin}/api/data/config`, h.isolation.tlsCertificatePath),
    ).toEqual({ status: 200, body: expectedConfig });
    expect((await h.env.PRIVATE_BUCKET.list()).objects).toHaveLength(0);
    const site = await h.env.BUCKET.get('_site/site.json');
    expect(await site.json()).toHaveProperty('name', 'Davide Tarsi');
  } finally {
    try {
      await h?.close();
      if (h) await expect(stat(h.isolation.tlsDirectory)).rejects.toMatchObject({ code: 'ENOENT' });
      expect(Object.fromEntries(Object.keys(managedEnv).map(key => [key, process.env[key]]))).toEqual(
        managedEnv,
      );
    } finally {
      for (const [key, value] of previousEnv) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }
});

test('starts the real HTTPS Worker under the runner-owned external artifact root', async () => {
  const ownerRoot = await mkdtemp(path.join(os.tmpdir(), 'qa03-external-artifacts-'));
  const priorOwnerRoot = process.env.QA_WORKER_OUT_DIR;
  process.env.QA_WORKER_OUT_DIR = ownerRoot;
  let h;
  try {
    h = await startWorkerHarness({ root: process.cwd(), outDir: path.join(ownerRoot, 'harness') });
    expect(path.relative(await realpath(ownerRoot), h.isolation.harnessRoot)).not.toMatch(/^\.\./);
    expect(new URL(h.origin).protocol).toBe('https:');
    const config = await h.server.fetch('/api/data/config');
    expect(config.status).toBe(200);
    expect(await config.json()).toMatchObject({
      r2PublicUrl: 'https://qa-images.invalid',
      turnstileSitekey: 'qa-sitekey',
    });
  } finally {
    try {
      await h?.close();
    } finally {
      if (priorOwnerRoot === undefined) delete process.env.QA_WORKER_OUT_DIR;
      else process.env.QA_WORKER_OUT_DIR = priorOwnerRoot;
      await rm(ownerRoot, { recursive: true, force: true });
    }
  }
});

test('rejects an external harness output without a runner-owned artifact root', async () => {
  const externalRoot = await mkdtemp(path.join(os.tmpdir(), 'qa03-unowned-artifacts-'));
  const priorOwnerRoot = process.env.QA_WORKER_OUT_DIR;
  delete process.env.QA_WORKER_OUT_DIR;
  try {
    await expect(
      startWorkerHarness({ root: process.cwd(), outDir: path.join(externalRoot, 'harness') }),
    ).rejects.toThrow('runner-owned artifact root');
    expect(await readdir(externalRoot)).toEqual([]);
  } finally {
    if (priorOwnerRoot === undefined) delete process.env.QA_WORKER_OUT_DIR;
    else process.env.QA_WORKER_OUT_DIR = priorOwnerRoot;
    await rm(externalRoot, { recursive: true, force: true });
  }
});

test('contact returns 503 when anti-abuse protection is missing', async () => {
  const h = await startWorkerHarness({
    root: process.cwd(),
    outDir: '.superpowers/qa/worker-unprotected',
    protections: false,
  });
  try {
    expect((await contact(h, '192.0.2.20')).status).toBe(503);
    expect(h.siteverifyCalls).toHaveLength(0);
    expect((await h.env.PRIVATE_BUCKET.list()).objects).toHaveLength(0);
  } finally {
    await h.close();
  }
});

test('post-listen cancellation closes the HTTPS listener and removes its private TLS directory', async () => {
  const scratchRoot = path.join(process.cwd(), '.superpowers', 'qa');
  await mkdir(scratchRoot, { recursive: true });
  const tempRoot = await mkdtemp(path.join(scratchRoot, 'worker-seed-failure-'));
  const tlsNamesBefore = (await readdir(os.tmpdir()))
    .filter(name => name.startsWith('qa03-worker-tls-'))
    .sort();
  let failedOrigin;
  try {
    await expect(
      startWorkerHarness({
        root: process.cwd(),
        outDir: path.join(tempRoot, 'harness'),
        seedPublicDataImpl: async (_env, { origin }) => {
          failedOrigin = origin;
          throw new DOMException('synthetic post-listen cancellation', 'AbortError');
        },
      }),
    ).rejects.toMatchObject({ name: 'AbortError', message: 'synthetic post-listen cancellation' });
    expect(new URL(failedOrigin).protocol).toBe('https:');
    expect(await portReachable(Number(new URL(failedOrigin).port))).toBe(false);
    expect((await readdir(os.tmpdir())).filter(name => name.startsWith('qa03-worker-tls-')).sort()).toEqual(
      tlsNamesBefore,
    );
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
