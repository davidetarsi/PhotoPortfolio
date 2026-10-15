# QX3 — Copertura visiva e responsive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** associare geometria responsive e comparazioni visive alla matrice QX1.
**Architecture:** riusare VISUAL_CASES, createWideCases e policy QA02; distinguere
check geometrici eseguiti da confronto pixel senza baseline approvata.
**Tech Stack:** Playwright Test1.63.0, Vitest e baseline-policy esistenti.
**Spec:** [qualità/UX/SEO](../specs/2026-10-15-quality-coverage-ux-seo-design.md), sezioni3–4,9–10.

## Global Constraints

- Dipende da QX1 e osservazioni browser QX2; [contratti QX](../../qa/quality-coverage-contracts.md).
- Nessuna baseline visiva viene approvata automaticamente.
- Preservare environmentId e provenienza font/engine QA02; niente aggiornamento snapshot.
- Non confondere geometria PASS con pixel diff PASS.

## Review Focus

- Dimensione assente nel report: cella NOT_RUN, non coperta da viewport vicina.
- Font/browser diversi: confronto UNVERIFIED.
- Baseline candidata o mancante: UNVERIFIED anche con screenshot prodotto.
- Diff reale: FAIL conservato senza ricatturare l'oracolo.
- Stato album e mappa: non usare lo stesso screenshot come prova di entrambi.

### Task 1 — Matrice e adapter visuale

**Files:** Create `scripts/qa/quality/visual-adapter.js`, `visual-adapter.test.js`;
Modify `scripts/qa/visual/cases.js`, `cases.test.js`, `scripts/qa/viewport-cases.test.js`,
`docs/qa/quality-catalog.json`.
**Interfaces:** produce observationsFromVisual del contratto QX1, consume report
QA02 reale. Nessuna modifica a validateBaselineApproval o permessi dell'owner.

- [ ] RED sui cinque Review Focus; fissare esplicitamente caso engine/viewport/state
  e non aggregare solo per route. Assertion su baseline assente:
  `expect(observations.every(x=>x.status!=='PASS')).toBe(true)`.
- [ ] Matrice minima: fotografia map/album a320×568,390×844,768×1024,1440×900,
  3440×1440; Software home/indice/dettaglio e About mobile/tablet/desktop,
  ultrawide per home/indice/About. Riutilizzare i casi esistenti senza duplicati.
- [ ] Implementare adapter conservando FAIL/BLOCKED/UNVERIFIED dal report QA02;
  un file PNG presente non certifica confronto. Registrare geometria browser
  in check distinti tramite adapter QX1.
- [ ] `npx vitest run scripts/qa/quality/visual-adapter.test.js scripts/qa/visual/cases.test.js scripts/qa/viewport-cases.test.js`:
  RED poi GREEN. Commit `feat(qa): map responsive and visual coverage`.

### Task 2 — Candidate e review delle prove

**Files:** Modify `scripts/qa/visual/run.js` solo per collegare output supplementare,
`scripts/qa/pipeline/run.js`, `scripts/qa/pipeline/run.test.js`;
Create `docs/qa/qx3-visual-review.md` alla verifica.

- [ ] Confermare nel parser di run.js i modi capture/compare e output richiesti.
  Collegare `observationsFromVisual` al supplemento del coordinatore QA01 usando
  soltanto il report del run corrente. Come per QX1, un processo fallito, scaduto
  o interrotto non può importare PASS dal JSON grezzo. Aggiungere regressioni
  per importazione e risultato del processo; non modificare stati/exit QA01,
  scheduler o lista delle suite richieste. Correzione del piano: il solo output
  del runner visuale non era sufficiente a raggiungere il consumer QX1.
  Eseguire capture su nuova directory: `npm run qa:visual -- --mode capture --out .superpowers/qa/qx3-candidates`.
- [ ] Se browser/font mancano registrare BLOCKED senza installazioni. Conservare
  fingerprint, catalogo casi e screenshot prodotti; non modificare riferimenti storici.
- [ ] Richiedere a Davide l'approvazione solo delle candidate effettive tramite
  procedura QA02 owner-owned; fino a quel momento visuale UNVERIFIED. I controlli
  geometrici possono essere verificati indipendentemente.
- [ ] Dopo approvazione disponibile, un compare deve mostrare diff e un negativo
  sintetico QA02 deve continuare a fallire. Codex verifica report e font-policy,
  documenta limiti; commit dei soli file intended, niente immagini private nel Git.

**Completion:** codice/adapter revisionati; accettazione visuale separata e
marcata BLOCKED/UNVERIFIED finché manca la baseline umana dell'ambiente.
