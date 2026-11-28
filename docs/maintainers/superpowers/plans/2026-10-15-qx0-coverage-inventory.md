# QX0 — Inventario della copertura Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** collegare le verifiche esistenti a rotte/flussi e individuare le lacune.
**Architecture:** inventario documentale prima del codice. Il catalogo è versionato,
ma non attesta esecuzioni; report storici separati da copertura disponibile.
**Tech Stack:** Markdown, JSON; lettura sorgenti JavaScript/JSX e test esistenti.
**Spec:** [qualità/UX/SEO](../specs/2026-10-15-quality-coverage-ux-seo-design.md), sezioni2,4,5,9–10.

## Global Constraints

- Nessun punteggio complessivo UX/SEO.
- Nessuna modifica al codice o esecuzione browser/VPS in QX0.
- Preservare QA01–QA08 e gate H1–H5.
- Contratti: [quality coverage](../../qa/quality-coverage-contracts.md).

## Review Focus

- Test definito ma mai eseguito: indicare disponibilità, non PASS.
- Solo Chromium nativo: non estenderne l'esito a WebKit.
- Percorso parziale: non dichiarare coperto l'intero journey.
- Rotte sintetiche: indicare origine fixture e limiti dei contenuti.
- Metriche custom: non presentarle come Core Web Vitals certificate.

### Task 1 — Catalogo e matrice delle lacune

**Files:** Create `docs/qa/quality-catalog.json`, `docs/qa/quality-coverage-inventory.md`.
Read `scripts/qa/public-pages-browser.js`, `scripts/qa/pipeline/suites.js`,
`scripts/qa/visual/cases.js`, `scripts/qa/worker/run.js`, `scripts/qa/home-footer-smoke.js`,
`scripts/qa/page-readiness-smoke.js`, `src/worker/sitemap.test.js` e report QA05 corrente.
**Interfaces:** produce CoverageCatalog dei contratti; sourceSuite/sourceCase devono
puntare a produttori reali. Le lacune hanno sourceSuite/sourceCase esplicitamente
`gap` e required false fino all'attivazione nel piano proprietario.

- [ ] Leggere export/CLI e assertion dei soli file citati; annotare riferimenti
  file+riga verificati, engine e dipendenze. Non rileggere le chat storiche.
- [ ] Inserire per le sette rotte del pilot i controlli effettivi funzionali,
  tastiera/axe; associare visuale, Worker e footer ai loro casi specifici.
- [ ] Inserire i tre flussi della spec e loading/error/empty solo dove supportati.
  Per esempio il ritorno indice Software già testato non prova About/contatti.
- [ ] Documentare per ogni lacuna piano proprietario QX2–QX6 e criterio di chiusura.
  Riportare i cinque Review Focus come controlli della review documentale.
- [ ] Verificare JSON, unicità id e link/file citati senza avviare test di prodotto:
  `node -e 'const f=require("fs");const c=JSON.parse(f.readFileSync("docs/qa/quality-catalog.json"));if(c.schemaVersion!==1||new Set(c.checks.map(x=>x.id)).size!==c.checks.length)process.exit(1)'`.
  Atteso exit0; catalogo non vuoto e ogni check con route/area/engine verificati.
- [ ] Review Codex su matrice, lacune e confini; `git diff --check` e commit solo
  dei due documenti: `docs(qa): inventory quality coverage and gaps`.

**Completion:** inventario riutilizzabile da QX1, nessuna cella PASS inventata;
le lacune restano visibili e non vengono cancellate per far sembrare completa la suite.
