import { describe, it, expect, vi } from 'vitest';
import { handleContactRequest } from './contact-routes.js';
import { makeFakeBucket } from './test-helpers.js';

const NOW = 1_800_000_000_000;
const VALIDO = { name: 'Mario', email: 'm@e.it', message: 'Ciao', 'cf-turnstile-response': 'dummy-token' };

const makeDeps = (over = {}) => ({
  now: () => NOW,
  rand: () => 'aaaaaa',
  notify: vi.fn(async () => {}),
  verify: vi.fn(async () => true),
  ...over,
});

const makeEnv = (over = {}) => ({
  BUCKET: makeFakeBucket(),
  PRIVATE_BUCKET: makeFakeBucket(),
  TURNSTILE_SECRET: 'dummy-secret',
  TURNSTILE_SITEKEY: 'dummy-sitekey',
  CONTACT_RATE_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
  ...over,
});

const post = (env, body, deps = makeDeps()) =>
  handleContactRequest(
    new Request('https://x.dev/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env,
    deps,
  );

describe('handleContactRequest', () => {
  it.each([
    ['sitekey without secret', { TURNSTILE_SECRET: '' }],
    ['TURNSTILE_REQUIRED without the secret', { TURNSTILE_REQUIRED: 'true', TURNSTILE_SECRET: '' }],
    ['TURNSTILE_REQUIRED without the sitekey', { TURNSTILE_REQUIRED: 'true', TURNSTILE_SITEKEY: '' }],
    ['no rate limiter', { CONTACT_RATE_LIMITER: undefined }],
  ])('refuses with 503 when protection is half configured: %s', async (_case, over) => {
    const env = makeEnv(over);
    const res = await post(env, VALIDO);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'PROTECTION_UNAVAILABLE' });
  });

  it('without Turnstile, and not required, accepts a valid message behind the rate limit', async () => {
    const env = makeEnv({ TURNSTILE_SECRET: '', TURNSTILE_SITEKEY: '' });
    const verify = vi.fn(async () => false);
    const res = await post(env, VALIDO, makeDeps({ verify }));
    expect(res.status).toBe(200);
    expect(verify).not.toHaveBeenCalled();
    expect(env.CONTACT_RATE_LIMITER.limit).toHaveBeenCalledOnce();
  });

  it('salva il messaggio su R2 e risponde 200', async () => {
    const env = makeEnv();
    const res = await post(env, VALIDO);
    expect(res.status).toBe(200);
    const chiavi = [...env.PRIVATE_BUCKET.store.keys()];
    expect(chiavi).toHaveLength(1);
    expect(chiavi[0]).toBe('_messages/2027-01-15T08-00-00-000Z-aaaaaa.json');
    expect(JSON.parse(env.PRIVATE_BUCKET.store.get(chiavi[0]).text).name).toBe('Mario');
    expect(env.BUCKET.store.size).toBe(0);
  });

  it('does not acknowledge or notify when private R2 is missing or write fails', async () => {
    const missing = makeEnv({ PRIVATE_BUCKET: undefined });
    const missingDeps = makeDeps();
    const missingResponse = await post(missing, VALIDO, missingDeps);
    expect(missingResponse.status).toBe(500);
    expect(await missingResponse.json()).toEqual({ error: 'STORAGE_UNAVAILABLE' });
    expect(missingDeps.notify).not.toHaveBeenCalled();
    expect(missing.BUCKET.store.size).toBe(0);

    const failing = makeEnv();
    failing.PRIVATE_BUCKET.put = async () => {
      throw new Error('private R2 detail');
    };
    const failingDeps = makeDeps();
    expect((await post(failing, VALIDO, failingDeps)).status).toBe(503);
    expect(failingDeps.notify).not.toHaveBeenCalled();
    expect(failing.BUCKET.store.size).toBe(0);
  });

  it('rifiuta i metodi diversi da POST', async () => {
    const res = await handleContactRequest(
      new Request('https://x.dev/api/contact', { method: 'GET' }),
      makeEnv(),
      makeDeps(),
    );
    expect(res.status).toBe(405);
  });

  it('rifiuta un corpo non valido senza toccare R2', async () => {
    const env = makeEnv();
    const res = await post(env, { name: 'Mario' });
    expect(res.status).toBe(400);
    expect(env.BUCKET.store.size).toBe(0);
  });

  it('rifiuta JSON malformato senza esplodere', async () => {
    const env = makeEnv();
    const res = await post(env, '{non json');
    expect(res.status).toBe(400);
    expect(env.BUCKET.store.size).toBe(0);
  });

  it('scarta in silenzio se l honeypot e compilato', async () => {
    // Risponde 200 di proposito: un bot che riceve 400 riprova, uno che
    // riceve 200 crede di aver funzionato e se ne va.
    const env = makeEnv();
    const res = await post(env, { ...VALIDO, botcheck: 'sono un bot' });
    expect(res.status).toBe(200);
    expect(env.BUCKET.store.size).toBe(0);
  });

  it('fallisce chiuso senza configurazione protettiva anche con verifier iniettato', async () => {
    const env = makeEnv({ TURNSTILE_SECRET: '', TURNSTILE_SITEKEY: '', CONTACT_RATE_LIMITER: undefined });
    const deps = makeDeps();
    const res = await post(env, VALIDO, deps);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'PROTECTION_UNAVAILABLE' });
    expect(deps.verify).not.toHaveBeenCalled();
    expect(deps.notify).not.toHaveBeenCalled();
    expect(env.PRIVATE_BUCKET.store.size).toBe(0);
  });

  it('applica il limiter prima di verificare il token e usa solo CF-Connecting-IP', async () => {
    const env = makeEnv({ CONTACT_RATE_LIMITER: { limit: vi.fn(async () => ({ success: false })) } });
    const deps = makeDeps();
    const request = new Request('https://x.dev/api/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '203.0.113.7',
        'X-Forwarded-For': '198.51.100.99',
      },
      body: JSON.stringify(VALIDO),
    });
    const res = await handleContactRequest(request, env, deps);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(env.CONTACT_RATE_LIMITER.limit).toHaveBeenCalledWith({
      key: 'https://x.dev/api/contact:203.0.113.7',
    });
    expect(deps.verify).not.toHaveBeenCalled();
    expect(env.PRIVATE_BUCKET.store.size).toBe(0);
  });

  it('condivide la chiave limiter tra alias con slash e aggiunge header comuni al 429 diretto', async () => {
    const keys = [];
    const env = makeEnv({
      CONTACT_RATE_LIMITER: {
        limit: vi.fn(async ({ key }) => {
          keys.push(key);
          return { success: false };
        }),
      },
    });
    for (const path of ['/api/contact', '/api/contact/']) {
      const res = await handleContactRequest(
        new Request(`https://x.dev${path}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.7',
            'X-Forwarded-For': '198.51.100.99',
          },
          body: JSON.stringify(VALIDO),
        }),
        env,
        makeDeps(),
      );
      expect(res.status).toBe(429);
      expect(res.headers.get('Retry-After')).toBe('60');
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
      expect(res.headers.get('Permissions-Policy')).toBe('geolocation=(), microphone=(), camera=()');
    }
    expect(keys).toEqual(['https://x.dev/api/contact:203.0.113.7', 'https://x.dev/api/contact:203.0.113.7']);
  });

  it('tratta eccezioni e risultati malformati del limiter come protezione indisponibile', async () => {
    for (const limit of [
      vi.fn(async () => {
        throw new Error('private binding detail');
      }),
      vi.fn(async () => ({})),
    ]) {
      const env = makeEnv({ CONTACT_RATE_LIMITER: { limit } });
      const res = await post(env, VALIDO, makeDeps());
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: 'PROTECTION_UNAVAILABLE' });
      expect(env.PRIVATE_BUCKET.store.size).toBe(0);
    }
  });

  it('blocca se Turnstile non passa, senza toccare R2', async () => {
    const env = makeEnv();
    const res = await post(env, VALIDO, makeDeps({ verify: async () => false }));
    expect(res.status).toBe(403);
    expect(env.BUCKET.store.size).toBe(0);
  });

  it('integra Siteverify e vincola il token a hostname e action attesi', async () => {
    const env = makeEnv();
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            hostname: 'wrong.example',
            action: 'contact',
          }),
        ),
    );
    const deps = makeDeps({ verify: undefined, fetch: fetchImpl });
    const res = await post(env, VALIDO, deps);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      expect.objectContaining({ method: 'POST', signal: expect.any(AbortSignal) }),
    );
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({
      secret: 'dummy-secret',
      response: 'dummy-token',
    });
    expect(res.status).toBe(403);
    expect(env.PRIVATE_BUCKET.store.size).toBe(0);
  });

  it('notifica dopo aver salvato', async () => {
    const env = makeEnv();
    const deps = makeDeps();
    await post(env, VALIDO, deps);
    expect(deps.notify).toHaveBeenCalledOnce();
  });

  it('notifica con la dashboard assoluta dell host chiamato', async () => {
    const env = makeEnv();
    const deps = makeDeps();
    await post(env, VALIDO, deps);

    expect(deps.notify).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ name: 'Mario' }),
      'https://x.dev/admin',
    );
  });

  it('se la notifica fallisce il messaggio resta salvato e la risposta e 200', async () => {
    // Un visitatore non deve vedere "invio fallito" perche' il telefono
    // del proprietario era irraggiungibile (spec §4).
    const env = makeEnv();
    const deps = makeDeps({
      notify: async () => {
        throw new Error('webhook giu');
      },
    });
    const res = await post(env, VALIDO, deps);
    expect(res.status).toBe(200);
    expect(env.PRIVATE_BUCKET.store.size).toBe(1);
  });

  it('registra un HTTP 429 del provider senza perdere il messaggio o esporre il secret', async () => {
    const env = makeEnv({ CONTACT_NOTIFY_URL: 'https://ntfy.sh/topic-segreto' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 429 }));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await post(env, VALIDO, makeDeps({ notify: undefined }));
      expect(res.status).toBe(200);
      expect(env.PRIVATE_BUCKET.store.size).toBe(1);
      expect(fetchSpy).toHaveBeenCalledOnce();
      expect(logSpy).toHaveBeenCalledWith('notification failed:', 'HTTP 429');
      expect(JSON.stringify(logSpy.mock.calls)).not.toContain('topic-segreto');
    } finally {
      fetchSpy.mockRestore();
      logSpy.mockRestore();
    }
  });

  it('non registra URL o token se la richiesta di notifica genera un errore di rete', async () => {
    const env = makeEnv({ CONTACT_NOTIFY_URL: 'https://ntfy.sh/topic-segreto' });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('request to https://ntfy.sh/topic-segreto failed'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await post(env, VALIDO, makeDeps({ notify: undefined }));
      expect(res.status).toBe(200);
      expect(env.PRIVATE_BUCKET.store.size).toBe(1);
      expect(logSpy).toHaveBeenCalledWith('notification failed:', 'request error');
      expect(JSON.stringify(logSpy.mock.calls)).not.toContain('topic-segreto');
    } finally {
      fetchSpy.mockRestore();
      logSpy.mockRestore();
    }
  });

  it('rifiuta un corpo enorme, senza toccare R2', async () => {
    const env = makeEnv();
    const res = await post(env, { ...VALIDO, message: 'x'.repeat(100_000) });
    expect(res.status).toBe(400);
    expect(env.BUCKET.store.size).toBe(0);
  });

  it('richiede application/json e accetta parametri charset', async () => {
    const unsupported = await handleContactRequest(
      new Request('https://x.dev/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(VALIDO),
      }),
      makeEnv(),
      makeDeps(),
    );
    expect(unsupported.status).toBe(415);

    const accepted = await handleContactRequest(
      new Request('https://x.dev/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(VALIDO),
      }),
      makeEnv(),
      makeDeps(),
    );
    expect(accepted.status).toBe(200);
  });

  it('limita i byte reali anche con Content-Length piccolo e testo multibyte', async () => {
    const env = makeEnv();
    const deps = makeDeps();
    const body = JSON.stringify({ ...VALIDO, extra: '😀'.repeat(6_000) });
    const request = new Request('https://x.dev/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': '1' },
      body,
    });
    const response = await handleContactRequest(request, env, deps);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'TOO_LARGE' });
    expect(env.PRIVATE_BUCKET.store.size).toBe(0);
    expect(deps.verify).not.toHaveBeenCalled();
    expect(deps.notify).not.toHaveBeenCalled();
  });

  it('respinge sul Content-Length, prima ancora di leggere il corpo', async () => {
    // Un corpo enorme non deve finire in memoria per poi essere scartato.
    // L'intestazione puo' mentire, ma quando dice la verita' risparmia il
    // lavoro; il controllo sulla lunghezza reale resta come seconda rete.
    const env = makeEnv();
    let letto = false;
    const req = new Request('https://x.dev/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': '999999' },
      body: JSON.stringify(VALIDO),
    });
    const spiato = new Proxy(req, {
      get(target, prop) {
        if (prop === 'body') {
          letto = true;
          return target.body;
        }
        const v = Reflect.get(target, prop);
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
    const res = await handleContactRequest(spiato, env, makeDeps());
    expect(res.status).toBe(400);
    expect(letto).toBe(false);
    expect(env.BUCKET.store.size).toBe(0);
  });

  it('receivedAt e la chiave dichiarano lo stesso istante', async () => {
    // now() va chiamato una volta sola: due chiamate a Date.now possono
    // restituire millisecondi diversi, e la chiave direbbe un'ora e il
    // contenuto un'altra. Col tempo congelato nei test non si vedrebbe.
    const env = makeEnv();
    let t = 1_000_000;
    await post(env, VALIDO, makeDeps({ now: () => t++ }));
    const [chiave] = [...env.PRIVATE_BUCKET.store.keys()];
    const salvato = JSON.parse(env.PRIVATE_BUCKET.store.get(chiave).text);
    const nellaChiave = new Date(
      chiave
        .slice('_messages/'.length, -'-aaaaaa.json'.length)
        .replace(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, '$1T$2:$3:$4.$5Z'),
    ).getTime();
    expect(nellaChiave).toBe(salvato.receivedAt);
  });

  it('non salva i campi estranei arrivati dal client', async () => {
    const env = makeEnv();
    await post(env, { ...VALIDO, receivedAt: 1, ip: '1.2.3.4' });
    const salvato = JSON.parse([...env.PRIVATE_BUCKET.store.values()][0].text);
    expect(salvato.receivedAt).toBe(NOW);
    expect('ip' in salvato).toBe(false);
  });
});
