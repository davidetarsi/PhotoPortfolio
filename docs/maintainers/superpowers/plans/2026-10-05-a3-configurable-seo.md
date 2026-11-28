# A3 — SEO configurabile prima dell'attivazione — Implementation Plan

> **For agentic workers:** un solo Luna 6 esegue i due task collegati, poi review del coordinatore. Non creare altri subagent.

**Goal:** preparare canonical/social e sitemap corrette senza scegliere il dominio definitivo o pubblicare progetti.
**Architecture:** un validatore di origine condiviso; integrazione opt-in nei metadati Vite/F3 e negli album Worker; sitemap prima del fallback album, con cataloghi validati e errori non cacheabili.
**Tech Stack:** JavaScript ESM, Vite multipagina, Worker/R2, Vitest; nessuna nuova dipendenza.
**Spec:** `docs/superpowers/specs/2026-10-05-autonomous-local-preparation-design.md`; variazione A3 al piano R4 approvata da Davide il 2026-10-05.

## Global Constraints

- Dipende solo da A0; mantenere `/fotografia` e gli URL album `/<slug>`. Nessun dominio scelto per Davide, nessun redirect nuovo, nessun progetto o asset pubblico inserito.
- `PUBLIC_SITE_ORIGIN` assente: niente canonical/og:url che deducano un'origine; GET sitemap restituisce 503 non cacheabile. Valore presente invalido: build fallisce; Worker risponde 503 senza esporre configurazione.
- Origine valida: HTTPS, DNS pubblico, niente credenziali/path oltre `/`, query, fragment, porte non standard, localhost/IP, `.local`, hostname di preview `.workers.dev`/`.pages.dev`. Normalizzare trailing slash.
- Origine sintetica `https://portfolio.example` solo nei test. Mai scriverla in config reali, seed o wrangler.
- Template helpers generici restano compatibili: nuove opzioni additive; Vite personale passa esplicitamente origine configurata oppure null. Nessun routing Software duplicato nel Worker.
- Sitemap completa solo se manifest album e indice Software sono leggibili/validi; progetti validati con il validator M5 pure, senza importare moduli Node nel Worker. Le URL riservate/admin/API/preview non compaiono.
- Gate C3, contenuti, dominio e live restano aperti. Nessun deploy.

## Review Focus

1. Origine assente/invalida: niente hostname di esempio, localhost o request Host nel canonical/sitemap.
2. Input HTML/XML con Unicode/virgolette: escaping e URL assoluti corretti.
3. Indice vuoto valido vs indice assente/malformato: solo il primo può produrre una sitemap valida.
4. Album in errore o duplicati/path riservati: no sitemap parziale o URL private.
5. POST/errore sitemap e album metadata: status/cache/security header coerenti, nessun leak di eccezioni.

### Task 1: Origine e metadati statici/dinamici

**Files:** create `src/shared/public-site-origin.js`, `.test.js`, `src/utils/publicPageSeo.js`, `.test.js`; modify `vite.config.js`, `src/utils/customPagesPlugin.js` e test, `src/utils/injectPageMeta.js` se necessario per canonical vuoti, `src/worker/page-meta.js`, `album-page.js` e test pertinenti. Conservare `custom/pages.config.js` e lo schema M5.

**Interfaces:** `validatePublicSiteOrigin(value) -> string|null` (null solo per valore assente/vuoto; invalido throws); `absolutePublicUrl(path, origin) -> string` consuma origine validata e path site-relative; `injectPublicPageSeo(html,{origin,path,image}) -> html` aggiorna canonical/og:url e immagini locali dove sono presenti. Nuova opzione `customPagesPlugin(pages,{publicSiteOrigin})`; undefined conserva il vecchio contratto generico, null disabilita i meta URL personali.

- [ ] RED del validatore, almeno questi casi:

```js
expect(validatePublicSiteOrigin('')).toBeNull();
expect(validatePublicSiteOrigin('https://portfolio.example/')).toBe('https://portfolio.example');
for (const bad of ['http://portfolio.example','https://localhost','https://127.0.0.1','https://a.workers.dev','https://a.pages.dev','https://u:p@portfolio.example','https://portfolio.example/path','https://portfolio.example?q=1']) {
  expect(() => validatePublicSiteOrigin(bad)).toThrow();
}
```

- [ ] RED per helper HTML: origine assente rimuove canonical e og:url personali; origine valida produce URL assoluti e image site-relative assoluta, URL immagini HTTPS esistenti restano tali; nessuna trasformazione di HTML script/body. Testare duplicati dei meta e escaping.
- [ ] Implementare validator e helper. In Vite leggere l'env una volta; siteMetaPlugin usa i path pubblici delle pagine root/single F3; per le collection applicare helper dopo `injectPageMeta` nel plugin, usando `entry.url` e cover del record. Non associare canonical generico al guscio album o admin.
- [ ] Negli album Worker passare al metadata helper origine validata oppure null, mantenendo i metadati titolo/descrizione e l'immagine; niente canonical derivato dal dominio di staging della request quando configurazione personale manca. Opzioni default dei helper puri restano additive per i chiamanti esistenti.
- [ ] GREEN dei test dei helper/plugin/album. Build normale senza env: zero progetti e nessun canonical di esempio. Build con fixture in directory temporanea: due dettagli con canonical/og:image assoluti, nessun placeholder; non usare `content/projects/` reale per questa prova.

### Task 2: Sitemap, integrazione e documentazione

**Files:** create `src/worker/sitemap.js`, `.test.js`; modify `src/worker.js`, `.test.js`, README e `docs/software-content.md`; create `docs/qa/2026-10-05-a3-seo.md`. Eventuali fixture nei soli test.

**Interfaces:** `handleSitemapRequest(request,env) -> Promise<Response>` legge `env.PUBLIC_SITE_ORIGIN`, `env.ASSETS.fetch` per `/generated/software/projects-index.json`, `env.BUCKET.get('_data/albums.json')`. GET/HEAD consentiti; altri metodi 405. XML UTF-8 con `/`, `/about`, `/software`, `/fotografia`, dettagli Software e album realmente raggiungibili. Dedupe e ordine stabile; escludere prefissi/slug riservati alle pagine private o tecniche. I namespace foto/software condivisi seguono precedenza delle rotte pubbliche già esistenti.

- [ ] RED test: origine assente/invalida 503 no-store; POST 405/Allow; due progetti M5 e due album validi producono tutte le URL previste; indice `[]` e albums `[]` restano validi; duplicati/JSON invalido/storage failure/HTML fallback al posto del JSON producono 503 no-store. Nessun admin/API/generated/preview e nessuna lettura messaggi.
- [ ] Implementare handler e registrare `/sitemap.xml` prima del fallback album in `dispatch`. Applicare gli header già centralizzati nel fetch Worker; non allargare CSP. HEAD ha stessa semantica ma body vuoto.
- [ ] Eseguire `npx vitest run src/shared/public-site-origin.test.js src/utils/publicPageSeo.test.js src/utils/customPagesPlugin.test.js src/worker/sitemap.test.js src/worker/album-page.test.js src/worker/page-meta.test.js src/worker.test.js custom/software/page-shells.test.js` (adeguare soltanto nomi test effettivamente presenti).
- [ ] Build e `git diff --check`; documentare `PUBLIC_SITE_ORIGIN` build/Worker senza assegnare un valore reale, errori/assenza e gate di attivazione C3. Self-review e commit locale dei soli file pertinenti.

**Acceptance:** meccanismo configurabile verificato con fixture, default locale senza origine inventata, errori storage/metadata controllati, sitemap completa e pubblica solo con input validi; dominio/slug/album reali ancora da accettare in C3.
