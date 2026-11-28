# QA03 — Browser, Worker e storage locale Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Verificare veri percorsi HTTP e salvataggi nello storage del runtime locale,
senza scambiare un'intercettazione del browser per prova del backend.

**Architecture:** `createTestHarness` Wrangler avvia `src/worker.js` con ASSETS da
dist, due R2 locali e protezioni sintetiche. Solo servizi esterni sono simulati;
il browser chiama realmente `/api/contact` e `/api/data/*`. Test API e browser separati
usano lo stesso harness, che viene resettato e chiuso anche in errore.

**Tech Stack:** Wrangler 4.149.0 esistente, Playwright Test QA02, MSW 2.15.0 exact dev.

**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../../qa/2026-10-11-autonomous-qa-contracts.md). Dipende da QA01/QA02.

## Global Constraints

- Nessun merge, deploy, invio form reale o accesso ai dati di produzione implicito.
- Per frontend -> Worker -> archivio usare il runtime locale Cloudflare e dati temporanei.
- Non introdurre bypass anti-spam nel codice prodotto; mockare solo l'uscita Siteverify.
- Non leggere `wrangler.json`, `.env`, `.dev.vars` personali per costruire i test:
  config QA autonoma in directory isolata; nessun binding remoto o account ID.
- Una nuova dipendenza solo dev; se la versione non è reperibile, fermarsi e riportarlo.
- Il browser usa HTTPS nativo del harness su loopback per rispettare la CSP di
  produzione; vietati relay `route.fetch/fulfill` o downgrade delle API a HTTP.
  Certificati sono sintetici/temporanei, senza modifica della truststore o TLS globale.

## Review Focus

1. 200 honeypot senza storage: distinto dal salvataggio vero, nessun falso positivo.
2. CAPTCHA rifiutato/hostname diverso, input invalido o limiter: nessun nuovo messaggio.
3. Notifica fallita: messaggio salvato comunque, endpoint reale non chiamato.
4. Reset/chiusura e porta rimasta viva: FAIL anche se le assertion sono verdi.
5. Intercettazione outbound non efficace o config che legge secret: blocco fail-closed.

## Task 1 — Harness isolato e primi test API

**Files:** creare `tests/integration/{harness,network,seed}.js`,
`tests/integration/worker.test.js`, `vitest.integration.config.js`;
modificare package/lock, `vite.config.js` (esclusione `tests/integration/**` dalla
suite unit), `scripts/qa/pipeline/suites.js`. Nessuna modifica a `src/worker.js`.

**Interfaces:** `startWorkerHarness({root,outDir})` ->
`{server,origin,env,reset:async()=>void,close:async()=>void}`;
`seedPublicData(env)`; `installOutboundMocks({expectedHostname,notifyUrl})` ->
`{network,notificationCalls,close}`. `env` proviene da `server.getWorker().getEnv()`.

- [ ] Scrivere RED con questo contratto di storage e con reset che deve eliminare
  messaggi del caso precedente; eseguire con `npm exec -- vitest run --config
  vitest.integration.config.js --maxWorkers=1`.

```js
import { expect, test } from 'vitest';
import { startWorkerHarness } from './harness.js';
test('successful contact writes only private local bucket', async () => {
  const h=await startWorkerHarness({root:process.cwd(),outDir:'.superpowers/qa/worker-contract'});
  try {
    const payload={name:'QA User',email:'qa@example.invalid',message:'Synthetic QA only','cf-turnstile-response':'qa-token'};
    const response=await h.server.fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    expect(response.status).toBe(200);
    expect((await h.env.MESSAGES_BUCKET.list()).objects).toHaveLength(1);
    expect((await h.env.BUCKET.list({prefix:'_messages/'})).objects).toHaveLength(0);
    await h.reset();
    expect((await h.env.MESSAGES_BUCKET.list()).objects).toHaveLength(0);
  } finally { await h.close(); }
});
```

- [ ] Installare `npm install --save-dev --save-exact msw@2.15.0`; verificare export
  `createTestHarness` nel Wrangler in lock e usare config inline/su file generato
  sotto outDir isolato, che è anche il root del harness per non caricare env del
  checkout. `main` punta allo stesso `src/worker.js`; ASSETS a dist;
  `BUCKET` e `MESSAGES_BUCKET` hanno nomi QA locali, `remote:false`. `secrets` contiene
  solo `TURNSTILE_SECRET:'qa-not-a-secret'`; sitekey QA, limiter reale locale con
  soglia di test. Non fare deploy, neppure per verificare il bundle.
- [ ] MSW Node registra Siteverify con hostname dell'origin del harness e action
  `contact`, e notifica su loopback; rifiutare ogni richiesta esterna non prevista.
  Prima del caso positivo provare rifiuto Siteverify e contare l'intercettazione:
  se Workerd non attraversa il mock, fermarsi, non abilitare Internet o secret reali.
- [ ] Seed di `_site/site.json`, `_data/albums.json`, `qa-gallery/manifest.json` da
  fixture validate esistenti; images solo sintetiche. `reset` richiama server.reset,
  aggiorna origin/env, reinstalla mock col nuovo hostname e risemina public data.
- [ ] Testare 400 input invalido, 403 token/hostname/action errati, 429 limiter e
  503 protezioni assenti. Verificare conteggio prima/dopo in entrambi i bucket;
  l'honeypot può avere 200 ma zero nuovi oggetti. Notifica 503 deve lasciare il
  messaggio privato leggibile. Provare che una rotta pubblica non legge il messaggio.

## Task 2 — Browser reale verso Worker e lifecycle

**Files:** creare `tests/e2e/worker.spec.js`, `scripts/qa/worker/run.js`,
`scripts/qa/worker/run.test.js`; aggiornare configurazione Playwright con progetto
`worker` separato dal visual, adapter/extended profile, README.
Per il setup HTTPS locale, aggiungere `tests/integration/tls.js` e
`tests/integration/tls.test.js`, aggiornare `harness.js` e i relativi test; il modulo
TLS possiede soltanto generazione temporanea/cleanup dei certificati di test.

**Interfaces:** CLI `node scripts/qa/worker/run.js --out DIR`, adapter
`normalizeWorkerReport` con contratto QA01 e `id:'worker'`. Suite unit e worker non
condividono root di persistenza o server; `tests/e2e/visual.spec.js` resta fixture-only.

- [ ] Test RED del browser su `/about`: riempire `.contact-form [name="name"]`,
  `[name="email"]`, `[name="message"]`; inviare il bottone submit e attendere la
  vera risposta POST `/api/contact`. Verificare poi R2 dal Node test, non dal browser.
- [ ] Simulare solo lo script esterno Turnstile con `window.turnstile` che espone
  render, getResponse -> `qa-token`, reset e remove. Non intercettare gli endpoint
  `/api/data/*` o `/api/contact`; loggare richieste effettive e hit del mock outbound.
  Seed/sitekey reale di test rende il client percorrere il suo ramo normale.
- [ ] Verificare HTTP data/album 200/404 e binding ASSETS per pagine/dettagli. Le route
  custom devono essere servite come in produzione: non aggiungere un fallback dev che
  nasconda un errore del Worker. Se emerge un difetto prodotto, RED separato e scope
  da far approvare; non modificarlo incidentalmente per rendere verde questo piano.
- [ ] Testare eccezione dopo listen e cancellazione: finally deve chiudere harness,
  mock e browser, con porta non più raggiungibile. Il runner preserva report FAIL
  e non elimina lo storage utile alla diagnosi prima del report.
- [ ] **Chiarimento di review Codex, 12 ottobre — HTTPS locale:** `dev.local_protocol:
  'https'` e `WRANGLER_HTTPS_KEY_PATH`/`WRANGLER_HTTPS_CERT_PATH` sono opzioni
  Wrangler documentate; lo smoke del SDK 4.149 ha provato origin HTTPS e GET
  `/api/data/config` 200 con TLS verificato. Nessun cambiamento al Worker/CSP.
  Configurare il solo harness tramite questi valori, con HOME/XDG isolati.
  Generare certificato localhost/127.0.0.1 sintetico usando OpenSSL già disponibile,
  in directory temporanea privata distinta dal run artifact root; key/cert 0600,
  nessun byte/key nei log, Git, trace attachments o backup degli artifact.
  Per il solo progetto Playwright `worker`, `ignoreHTTPSErrors:true` accetta la
  CA di test; il guard egress ammette soltanto l'origin HTTPS/porta registrati e
  lo stub Turnstile esistente. Non impostare `NODE_TLS_REJECT_UNAUTHORIZED=0`,
  non aggiungere CA al portachiavi/OS, non fare proxy delle API.
- [ ] Testare la configurazione sintetica unica build/runtime: R2 URL non vuoto
  e sitekey identici, schema config valido e CSP permette Turnstile; Vite usa
  `envDir` scratch e config build locale. Canary in un SOURCE TEMP con `.env`,
  `.dev.vars` e `wrangler.json` dimostra che i dati personali non vengono letti;
  non leggere/modificare quelli veri per provare il caso.
- [ ] Test TLS lifecycle: origin `https:` su loopback, risposta e TLS verificati
  usando la sola CA sintetica; reset conserva configurazione e rinnova env/mocks;
  errori dopo listen e close/cancel chiudono server/sink, rimuovono soltanto la
  directory TLS generata dal test e ripristinano le variabili di processo precedenti.
  Artifact scan non include directory TLS o key/cert. Se HTTPS nativo non funziona
  nell'ambiente, marcare WebKit UNVERIFIED: non usare relay/downgrade per ottenere PASS.
- [ ] Eseguire build, suite unit e integration; browser Chromium/WebKit in serie.
  Extended combina visual (può restare UNVERIFIED senza G-VISUAL) e worker senza
  far scomparire uno dei due. Nessuna dichiarazione di sicurezza live.
- [ ] Report `docs/qa/2026-10-11-qa03-review.md`, commit locale, review Codex su
  messaggio davvero scritto, mock registrati, reset e cleanup. Aggiornare ledger.

Riferimenti: [Cloudflare harness](https://developers.cloudflare.com/workers/testing/test-harness/get-started/),
[integrazione MSW/Playwright](https://developers.cloudflare.com/workers/testing/test-harness/integrations/),
[MSW versione proposta](https://www.npmjs.com/package/msw?activeTab=versions).
