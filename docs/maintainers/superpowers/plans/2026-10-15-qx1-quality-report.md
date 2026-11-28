# QX1 — Matrice e report supplementare Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rendere visibili copertura, lacune e rilievi senza alterare gli esiti core.
**Architecture:** modello puro e writer separato, richiamato opzionalmente dal
writer QA01. Il manifest versione1 e il contratto delle richieste restano validi.
**Tech Stack:** Node ES modules, Vitest; nessuna nuova dipendenza.
**Spec:** [qualità/UX/SEO](../specs/2026-10-15-quality-coverage-ux-seo-design.md), sezioni3,6,9.

## Global Constraints

- Nessun punteggio complessivo UX/SEO.
- `NOT_RUN` e `NOT_APPLICABLE` appartengono solo alla matrice supplementare.
- [Contratti QX](../../qa/quality-coverage-contracts.md) obbligatori; dipende da QX0.
- Nessuna nuova suite obbligatoria o exit code QA01; niente VPS o browser.

## Review Focus

- Cella required senza dati: coverage UNVERIFIED, core preservato.
- Duplicato o id estraneo: raccolta invalidata, non ultimo risultato vincente.
- Traversal/symlink negli artefatti: rifiuto prima della scrittura.
- Testo ostile Markdown/HTML: escaping, nessun contenuto eseguibile.
- Ambiente incompleto o diverso: confronto UNVERIFIED, niente regressione inventata.

### Task 1 — Modello e adattamento dei report esistenti

**Files:** Create `scripts/qa/quality/model.js`, `model.test.js`, `browser-adapter.js`,
`browser-adapter.test.js` nella stessa directory. Consume catalogo QX0 e manifest
QA01. Produce `buildQualityReport`, `compareQualityReports`, `observationsFromBrowser`
con le firme esatte dei contratti; non aggiungere un aggregatore globale alternativo.

- [ ] RED in `model.test.js`: missing required, duplicate/id sconosciuto, observation
  malformata, CANCELLED, N/A senza giustificazione, core PASS con coverage FAIL,
  confronti con font/fixture/build/browser diversi o metadati null.
  Assertion minima usando fixture `manifest,catalog,environment` definite nel test:
  `expect(buildQualityReport({manifest,catalog,environment,observations:[]}).coverageStatus).toBe('UNVERIFIED')`.
- [ ] RED adapter: pages vuote, report troncato, engine inatteso e pagina PASS senza
  prova del singolo journey non producono PASS journey. Metriche assenti restano null.
- [ ] `npx vitest run scripts/qa/quality/model.test.js scripts/qa/quality/browser-adapter.test.js`:
  prima FAIL sulle API mancanti, poi implementare validazione/pure mapping e ottenere PASS.
- [ ] Commit `feat(qa): model explicit quality coverage` dopo review del contratto.

### Task 2 — Writer e collegamento compatibile QA01

**Files:** Create `scripts/qa/quality/report.js`, `report.test.js`; Modify
`scripts/qa/pipeline/report.js`, `report.test.js`; docs `README.md`.
Modify anche `scripts/qa/pipeline/run.js`, `run.test.js` per raccogliere le prove
del run corrente senza invocare altre suite.
Produce `writeQualityReport` e parametro opzionale qualityInput del writer core.

- [ ] RED con directory temporanee: scrittura atomica/0600; traversal, symlink e
  artefatti mancanti rifiutati; markup/pipe/newline escaped; input senza supplemento
  mantiene output e hash manifest QA01. Con supplemento quality.json/md collegati.
  `expect(JSON.parse(await readFile(manifestPath,'utf8'))).toEqual(manifest)`.
- [ ] Implementare writer sul modello della verifica artefatti QA01, evitando
  letture arbitrarie. Link sempre relativo nella directory del run.
- [ ] In runPipeline raccogliere i report browser già letti per suiteAdapter e
  produrre observationsFromBrowser. Costruire qualityInput da catalogo revisionato
  e ambiente effettivo, senza importare report di altri run. Scrivere supplemento
  anche nel finally per timeout/cancellazione; metriche sconosciute restano null.
  Il report core deve esplicitare «coreStatus» e copertura supplementare incompleta.
  Nei test finti nessun child supplementare viene avviato e l'exit QA01 resta identico.
- [ ] Eseguire `npx vitest run scripts/qa/quality scripts/qa/pipeline/report.test.js scripts/qa/pipeline/run.test.js`.
  Nessun browser avviato; includere errore writer con dati core ancora recuperabili.
- [ ] Aggiornare esempi README e commit `feat(qa): render coverage alongside core report`.

**Completion:** report core compatibile e supplemento con tutte le celle, anche
quelle non eseguite. Nessuna modifica di manifest.js/suites.js richiesta.
