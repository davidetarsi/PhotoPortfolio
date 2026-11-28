# QX5 — SEO tecnica prima della pubblicazione Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** verificare markup e URL del sito, mostrando i prerequisiti mancanti.
**Architecture:** controlli statici su dist e contratti Worker locali già esistenti;
nessun crawler su Internet. Report supplementare con classificazione per requisito.
**Tech Stack:** Node, jsdom e Vitest già installati, Worker locale solo in test esistenti.
**Spec:** [qualità/UX/SEO](../specs/2026-10-15-quality-coverage-ux-seo-design.md), sezioni4,8.

## Global Constraints

- Dipende da QX0/QX1; [contratti QX](../../qa/quality-coverage-contracts.md).
- Il crawler QA non usa il proprio host come fallback per canonical.
- Nessuna modifica automatica di title/description/canonical/contenuti.
- Nessun Search Console, tracking, invio URL o richiesta a servizi esterni.

## Review Focus

- Origine canonica assente: BLOCKED nei controlli dipendenti, altri controlli eseguiti.
- Canonical localhost/preview/host request: rilevare errore, non normalizzarlo.
- Pagina aggiornata solo via JavaScript: distinguere head iniziale da head renderizzato.
- Sitemap dinamica: file dist assente non prova che il Worker non la serva.
- JSON-LD valido sintatticamente ma senza contenuti pertinenti: segnale di review, non certificazione.

### Task 1 — Analizzatore del documento e delle URL

**Files:** Create `scripts/qa/seo/{checks.js,checks.test.js}`; Read
`src/shared/public-site-origin.js`, `src/worker/sitemap.js`,
`src/worker/album-head.contract.test.js`, `src/worker/sitemap.test.js`,
`docs/qa/2026-10-05-a3-seo.md`, `vite.config.js`. Modify
`scripts/qa/quality/model.js`, `model.test.js` solo per la policy N/A esplicita.
**Interfaces:** `inspectSeoDocument({html,route,origin}) -> QualityObservation[]`
e `inspectSitemap({xml,origin,expectedRoutes}) -> QualityObservation[]`;
ID definiti in catalogo QX0 aggiornato, nessuna rete dalle funzioni.

- [ ] RED per title assente/duplicato/vuoto, description assente, heading principale
  ambiguo, canonical incoerente, noindex, OG URL, alt immagini e link interni rotti.
  Link esterni registrati senza fetch; alt decorativo vuoto non è errore automatico.
- [ ] RED origin null: `expect(observations.find(x=>x.checkId==='seo.canonical').status).toBe('BLOCKED')`.
  URL relativa viene risolta solo contro origin validata. JSON-LD malformato FAIL,
  assente non obbligatorio NOT_APPLICABLE con ragione prevista nella policy.
  Il modello QX1 rifiuta N/A finché manca quella policy: introdurre nel solo check
  pertinente `applicability:{notApplicableReasons:string[]}` (ragioni non vuote,
  esplicite e univoche) e ammettere N/A esclusivamente se la ragione corrisponde
  esattamente. Testare anche il rifiuto senza policy/con ragione diversa; nessuna
  esenzione generica o conversione di skipped. Aggiornare il contratto condiviso.
- [ ] RED sitemap con URL esterne/duplicate/non indicizzabili; XML sintetico
  locale valido PASS. Distinguere pagine pubbliche da admin/API e fixture QA.
- [ ] Implementare checks puri usando validatore origin già presente;
  `npx vitest run scripts/qa/seo/checks.test.js src/shared/public-site-origin.test.js src/worker/sitemap.test.js`.
  Commit `feat(qa): inspect local technical SEO documents`.

### Task 2 — Scansione build e consegna

**Files:** Create `scripts/qa/seo/{run.js,run.test.js}`; Modify `package.json`
(`qa:seo`), `docs/qa/quality-catalog.json`; Create `docs/qa/qx5-seo-review.md`.
**Interfaces:** `runSeo({root,outDir,sha,origin:null|string}) -> envelope QX1`.

- [ ] RED dist mancante/SHA incerto, path escape/symlink e route mancante =>
  UNVERIFIED, niente PASS dal solo exit0. File esclusi admin/API dichiarati,
  non crawling generico del repository. Output privato tramite helper QA esistenti.
- [ ] Leggere HTML prodotto per home/Software/About/Fotografia; test sitemap e
  album dinamici attraverso il contratto Worker locale, dichiarando quando
  servono dati sintetici. Non richiedere Cloudflare reale o secret.
- [ ] Report con head iniziale vs eventuale head renderizzato dichiarati;
  testo pertinente, titoli duplicati e alt ambigui diventano raccomandazioni
  editoriale/umana. Non inventare limiti rigidi di caratteri come ranking gate.
- [ ] `npx vitest run scripts/qa/seo`; poi build e
  `npm run qa:seo -- --out .superpowers/qa/qx5-seo` con origin assente; verificare
  BLOCKED specifici. Test con origin sintetica `https://portfolio.example` solo
  nelle fixture, mai scritta nella configurazione personale.
- [ ] Codex verifica risultati negativi e assenza di rete. SEO è diagnostica
  fino alla decisione di Davide sul gate di release; commit quando verde.

**Completion:** controlli locali ed envelope revisionati; indicizzazione e
ranking restano fuori copertura, dominio reale non è necessario per il codice.
