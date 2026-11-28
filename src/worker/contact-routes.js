/**
 * Contact form submission handler.
 * This is the only unauthenticated write in the system. Every validation here
 * exists because anyone can call this endpoint.
 */
import { jsonResponse } from './http.js';
import { validateContactShape } from '../shared/contact-rules.js';
import { buildMessage, messageKey } from './lib/buildMessage.js';
import { notifyBody } from './lib/notifyBody.js';
import { verifyTurnstile } from './turnstile.js';
import { readBoundedBody } from './bounded-body.js';

const MAX_BODY = 16 * 1024;
const NOTIFY_TIMEOUT_MS = 3000;

class NotificationHttpError extends Error {
  constructor(status) {
    super('notification endpoint rejected the request');
    this.status = status;
  }
}

function isConfigured(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function randSuffix() {
  return Math.random().toString(36).slice(2, 8).padEnd(6, '0');
}

async function inviaNotifica(env, messaggio, adminUrl) {
  const url = env.CONTACT_NOTIFY_URL;
  if (!url) return;
  const response = await fetch(url, {
    method: 'POST',
    body: notifyBody(messaggio, adminUrl),
    signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
  });
  if (!response.ok) throw new NotificationHttpError(response.status);
}

/**
 * Handles a contact form submission: validates, stores, and notifies.
 * @param {Request} request - The incoming HTTP request with contact form data in JSON.
 * @param {object} env - Cloudflare Worker environment with PRIVATE_BUCKET and CONTACT_NOTIFY_URL.
 * @param {{now?: () => number, rand?: () => string, notify?: Function, verify?: Function}} deps - Injected dependencies for testing.
 * @returns {Promise<Response>} JSON response with ok: true on success or error details.
 */
export async function handleContactRequest(request, env, deps = {}) {
  if (request.method !== 'POST') return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);

  // Fail closed: a form that refuses is noticed at once, one that accepts everything is not.
  // Turnstile is optional unless TURNSTILE_REQUIRED is "true", but never half configured:
  // a sitekey without its secret would draw the widget and verify nothing.
  const limiter = env.CONTACT_RATE_LIMITER;
  const hasSecret = isConfigured(env.TURNSTILE_SECRET);
  const hasSitekey = isConfigured(env.TURNSTILE_SITEKEY);
  const turnstileRequired = env.TURNSTILE_REQUIRED === 'true';
  if (
    (hasSitekey && !hasSecret) ||
    (turnstileRequired && !(hasSecret && hasSitekey)) ||
    typeof limiter?.limit !== 'function'
  ) {
    console.error('contact: Turnstile or CONTACT_RATE_LIMITER is not configured; refusing submissions.');
    return jsonResponse({ error: 'PROTECTION_UNAVAILABLE' }, 503);
  }

  let limitResult;
  try {
    const url = new URL(request.url);
    const ip = request.headers.get('CF-Connecting-IP')?.trim() || 'anonymous';
    const route = url.pathname.replace(/\/+$/, '') || '/';
    limitResult = await limiter.limit({ key: `${url.origin}${route}:${ip}` });
  } catch {
    return jsonResponse({ error: 'PROTECTION_UNAVAILABLE' }, 503);
  }
  if (limitResult?.success === false) {
    const response = jsonResponse({ error: 'RATE_LIMITED' }, 429);
    response.headers.set('Retry-After', '60');
    return response;
  }
  if (limitResult?.success !== true) return jsonResponse({ error: 'PROTECTION_UNAVAILABLE' }, 503);

  const now = deps.now ?? Date.now;
  const rand = deps.rand ?? randSuffix;
  const notify = deps.notify ?? inviaNotifica;
  const verify =
    deps.verify ??
    ((token, options) => verifyTurnstile(token, env.TURNSTILE_SECRET, deps.fetch ?? fetch, options));

  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('Content-Type') ?? '')) {
    return jsonResponse({ error: 'UNSUPPORTED_MEDIA_TYPE' }, 415);
  }

  let raw;
  try {
    const bytes = await readBoundedBody(request, { maxBytes: MAX_BODY, timeoutMs: 5_000 });
    raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    return jsonResponse({ error: error?.code === 'TOO_LARGE' ? 'TOO_LARGE' : 'INVALID_BODY' }, 400);
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: 'INVALID_JSON' }, 400);
  }

  // Honeypot: intentionally returns 200 success. A bot receiving an error retries
  // with variations; one receiving success stops and moves on.
  if (data?.botcheck) return jsonResponse({ ok: true });

  const esito = validateContactShape(data);
  if (!esito.ok) return jsonResponse({ error: 'INVALID', detail: esito.error }, 400);

  // With a secret, every submission must carry a token Cloudflare confirms for this
  // hostname and the "contact" action. Without one, the honeypot and the rate limit remain.
  if (hasSecret) {
    const token = data?.['cf-turnstile-response'];
    if (typeof token !== 'string' || token.trim().length === 0 || token.length > 2048) {
      return jsonResponse({ error: 'CHALLENGE_FAILED' }, 403);
    }
    const url = new URL(request.url);
    let verified = false;
    try {
      verified = await verify(token, {
        required: true,
        expectedHostname: url.hostname,
        expectedAction: 'contact',
      });
    } catch {
      verified = false;
    }
    if (!verified) {
      return jsonResponse({ error: 'CHALLENGE_FAILED' }, 403);
    }
  }

  // Call now() exactly once: calling it twice produces different timestamps
  // for the key and the message content. Tests with frozen time would never catch this.
  // Messages are personal data: only the private bucket, never the public photo bucket.
  if (!env.PRIVATE_BUCKET) {
    console.error('contact: PRIVATE_BUCKET binding is missing; refusing submissions.');
    return jsonResponse({ error: 'STORAGE_UNAVAILABLE' }, 500);
  }
  const ts = now();
  const messaggio = buildMessage(data, ts);
  try {
    await env.PRIVATE_BUCKET.put(messageKey(ts, rand()), JSON.stringify(messaggio), {
      httpMetadata: { contentType: 'application/json' },
    });
  } catch {
    return jsonResponse({ error: 'STORAGE_ERROR' }, 503);
  }

  // Message is already safely stored. If notification fails, the visitor
  // must not know or suffer any consequences.
  try {
    const adminUrl = new URL('/admin', request.url).href;
    await notify(env, messaggio, adminUrl);
  } catch (err) {
    console.error(
      'notification failed:',
      err instanceof NotificationHttpError ? `HTTP ${err.status}` : 'request error',
    );
  }

  return jsonResponse({ ok: true });
}
