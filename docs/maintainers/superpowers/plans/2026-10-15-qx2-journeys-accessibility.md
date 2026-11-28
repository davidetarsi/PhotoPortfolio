# QX2 — Percorsi UX e accessibilità Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** misurare il completamento di compiti sintetici tra più pagine e stati.
**Architecture:** estrarre i passi di navigazione già presenti nel browser harness
e completarli in helper piccoli; stesso fixture/server, engine e cleanup esistenti.
**Tech Stack:** Playwright, axe, Vitest già presenti.
**Spec:** [qualità/UX/SEO](../specs/2026-10-15-quality-coverage-ux-seo-design.md), sezioni4–5.

## Global Constraints

- Dipende da QX0/QX1; [contratti QX](../../qa/quality-coverage-contracts.md).
- Fixture solo sintetiche, nessun invio form o apertura di link esterni.
- Nessuna modifica UI, assertion esistente indebolita o browser scaricato.
- VoiceOver/Safari/device reali restano accettazione umana.

## Review Focus

- Reload/back nel dettaglio: destinazione e focus recuperabili.
- Errore/loading: menu e via d'uscita rimangono operabili.
- Overlay album: Escape/chiusura ripristinano focus e stato mappa.
- API vuota o lenta: nessun dato vecchio esposto come corrente.
- Axe fallisce o non eseguito: non dichiarare accessibilità PASS.

### Task 1 — Estrarre e completare i journey

**Files:** Create `scripts/qa/journeys.js`, `journeys.test.js`; Modify
`scripts/qa/public-pages-browser.js`, `scripts/qa/quality/browser-adapter.js`, relativi test;
catalogo `docs/qa/quality-catalog.json`.
Consume installFixtures/context già esistenti. Produce
`runJourneys({page,baseUrl,engine,scenario}) -> Promise<{steps,observations}>`;
step `{id,status,reason}` e observations del contratto QX1.

- [ ] RED con page adapter finto per i cinque Review Focus e sequenze interrotte:
  `expect(result.observations.some(x=>x.status==='FAIL')).toBe(true)` quando manca il
  target atteso; nessun passo successivo PASS se il precedente non completato.
- [ ] Riutilizzare `[data-project-card]`, `#software-project-title`,
  `#software-index-title`, `[data-compass-menu]` e selettori album già nel harness.
  Includere percorso Software→dettaglio→reload→indice→About, percorso mappa→serie→
  album→chiusura e menu fra le due identità. Registrare i singoli step, non stringhe OK.
- [ ] In error/empty/slow usare installFixtures: testare solo le azioni presenti
  nello stato. Axe su stato iniziale e overlay aperto; distinguere errore scanner
  UNVERIFIED da violazioni FAIL. Limiti per singola azione <=15s e cleanup finally.
- [ ] `npx vitest run scripts/qa/journeys.test.js scripts/qa/quality/browser-adapter.test.js`:
  RED prima degli helper, GREEN dopo. Commit `feat(qa): record synthetic user journeys`.

### Task 2 — Prova browser locale e report

**Files:** Modify `scripts/qa/public-pages-browser.js`, `docs/qa/quality-catalog.json`;
Create `docs/qa/qx2-journeys-review.md` al termine.

- [ ] Collegare helper alle baseline mobile/desktop del browser harness; preservare
  controlli esistenti e trasferire le osservazioni al supplemento QX1.
- [ ] Eseguire una volta per engine disponibile, output nuovo:
  `node scripts/qa/public-pages-browser.js --engine chromium --out .superpowers/qa/qx2-chromium`;
  poi WebKit analogo. Engine mancante => BLOCKED, nessun download.
- [ ] Un negativo controllato deve provare FAIL se la destinazione sparisce;
  il report deve essere scritto e il server chiuso. Preferire fixture di test,
  non modifiche al sito per produrre il guasto.
- [ ] Review Codex su evidenze dei percorsi, axe, cleanup e skip; aggiornare
  catalogo e report con engine realmente eseguiti. Commit quando verde.

**Completion:** ogni journey previsto ha passi verificabili o limite esplicito;
nessuna conclusione su efficacia editoriale o soddisfazione degli utenti.
