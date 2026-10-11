import { expect, test } from 'vitest';
import path from 'node:path';
import { startWorkerHarness } from './harness.js';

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

test('contact failures are rejected and successful contact stays in the private local bucket', async () => {
  const h = await startWorkerHarness({ root: process.cwd(), outDir: '.superpowers/qa/worker-contract' });
  try {
    expect(path.dirname(h.isolation.wranglerConfigPath)).toBe(h.isolation.harnessRoot);
    expect(path.dirname(h.isolation.viteConfigPath)).toBe(h.isolation.envDir);
    expect(path.dirname(h.isolation.viteWranglerConfigPath)).toBe(h.isolation.envDir);
    expect(path.relative(h.isolation.harnessRoot, h.isolation.envDir)).toMatch(/^\.vite-build-/);
    const pageResponse = await h.server.fetch('/about');
    expect(pageResponse.headers.get('Content-Security-Policy')).toContain('https://challenges.cloudflare.com');
    const configResponse = await h.server.fetch('/api/data/config');
    expect(configResponse.status).toBe(200);
    expect(await configResponse.json()).toEqual({
      r2PublicUrl: 'https://qa-images.invalid',
      turnstileSitekey: 'qa-sitekey',
    });

    expect((await contact(h, '192.0.2.10', {})).status).toBe(400);
    expect(h.siteverifyCalls).toHaveLength(0);

    expect((await contact(h, '192.0.2.11', { ...payload, 'cf-turnstile-response': 'rejected-token' })).status).toBe(403);
    expect(h.siteverifyCalls).toHaveLength(1);
    expect(h.siteverifyCalls[0]).toEqual({ response: 'rejected-token', secretIsQa: true });

    h.setVerificationResponse({ success: true, hostname: 'wrong.qa.invalid', action: 'contact' });
    expect((await contact(h, '192.0.2.12')).status).toBe(403);
    h.setVerificationResponse({ success: true, hostname: new URL(h.origin).hostname, action: 'wrong-action' });
    expect((await contact(h, '192.0.2.13')).status).toBe(403);
    h.setVerificationResponse(null);

    const beforeHoneypot = (await h.env.MESSAGES_BUCKET.list()).objects.length;
    expect((await contact(h, '192.0.2.14', { botcheck: 'synthetic' })).status).toBe(200);
    expect((await h.env.MESSAGES_BUCKET.list()).objects).toHaveLength(beforeHoneypot);

    h.setNotificationStatus(503);
    expect((await contact(h, '192.0.2.15')).status).toBe(200);
    expect(h.siteverifyCalls).toHaveLength(4);
    expect(h.notificationCalls).toHaveLength(1);
    expect((await h.env.MESSAGES_BUCKET.list()).objects).toHaveLength(1);
    expect((await h.env.BUCKET.list({ prefix: '_messages/' })).objects).toHaveLength(0);

    expect((await contact(h, '192.0.2.15')).status).toBe(429);
    expect((await h.env.MESSAGES_BUCKET.list()).objects).toHaveLength(1);
    const [storedMessage] = (await h.env.MESSAGES_BUCKET.list()).objects;
    const message = await h.env.MESSAGES_BUCKET.get(storedMessage.key);
    expect(await message.text()).toContain('Synthetic QA only');

    expect((await h.server.fetch('/api/data/site')).status).toBe(200);
    expect((await h.server.fetch('/api/data/albums/qa-gallery/manifest')).status).toBe(200);
    expect((await h.server.fetch('/api/data/albums/missing/manifest')).status).toBe(404);

    await h.reset();
    expect((await h.env.MESSAGES_BUCKET.list()).objects).toHaveLength(0);
    const site = await h.env.BUCKET.get('_site/site.json');
    expect(await site.json()).toHaveProperty('name', 'Davide Tarsi');
  } finally {
    await h.close();
  }
});

test('contact returns 503 when anti-abuse protection is missing', async () => {
  const h = await startWorkerHarness({ root: process.cwd(), outDir: '.superpowers/qa/worker-unprotected', protections: false });
  try {
    expect((await contact(h, '192.0.2.20')).status).toBe(503);
    expect(h.siteverifyCalls).toHaveLength(0);
    expect((await h.env.MESSAGES_BUCKET.list()).objects).toHaveLength(0);
  } finally {
    await h.close();
  }
});
