# V1 — compatibilità WebKit: piano di implementazione/verifica

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Il coordinatore usa subagent-driven-development; l'implementatore non avvia altri agenti.

**Goal:** Diagnosticare la carta azzurra senza costa segnalata in Safari e prevenire regressioni dimostrate.
**Architecture:** Usare gli harness Playwright e le fixture esistenti; osservare viewport, trasformazioni SVG e rendering prima di intervenire. Mantenere la proiezione e il design correnti.
**Tech Stack:** React, SVG, ResizeObserver, Vite, Playwright Chromium/WebKit, Vitest.
**Spec:** `docs/roadmaps/2026-10-08-local-readiness.md`.

## Global Constraints

Valgono tutti i vincoli della specifica. Non cambiare impostazioni Safari, usare API private o chiamare servizi reali. Eccezione autorizzata da Davide il 2026-10-09: scaricare **solo WebKit** mediante il CLI Playwright già installato nel progetto (`node node_modules/playwright/cli.js install webkit`). Non aggiornare dipendenze npm, installare altri browser o controllare applicazioni native. Playwright WebKit non è Safari macOS/iOS: nominarli separatamente.

## Ripresa autorizzata — 2026-10-09

Base `ba96755`, worktree pulita e isolata; il confronto Chromium storico e V2/V3 non vanno rieseguiti da zero. Installare il solo runtime WebKit come sopra; verificare percorso, versione ed esecuzione headless. Riprendere Task 1 sul medesimo build con otto fixture, cold load 390×844 e 1440×900, desktop→mobile→desktop e reload, aspettando geometria/paint stabili. Conservare screenshot viewport (non affidarsi a full-page), errori pagina e richieste fallite; nessuna chiamata esterna al sito. Se il difetto è riprodotto, diagnostica/test RED prima del fix minimo previsto dalla Task 1. Se non è riprodotto, nessuna patch speculativa.

Report nuovo: `docs/qa/2026-10-09-webkit-resumption.md`; report scratch separato: `.superpowers/sdd/2026-10-08-v1-webkit-compatibility/task-1-webkit-resumption-report.md`. Non sovrascrivere il report storico WebKit assente. Il gate Safari reale/telefono resta distinto anche in caso di PASS WebKit.

## Review Focus

- Finestra ridotta dopo caricamento: viewport misurato e carta aggiornata senza ricaricare.
- Caricamento iniziale o font tardivi: nessun SVG permanentemente assente.
- SVG presente ma non dipinto: geometria DOM non basta come prova visuale.
- ResizeObserver con borderBoxSize array/oggetto/assente: fallback finito e cleanup.
- Browser mancante: risultato non verificato, non PASS né fix presunto.

### Task 1: Diagnosi riproducibile e regressione circoscritta

**Files:** leggere `custom/photography/AtlasArtwork.jsx`, `geo/useAtlasViewport.js`, `geo/AtlasStage.jsx`, `photo-atlas.css` (individuare percorso effettivo con `rg --files custom`); harness `scripts/qa/public-pages-browser.js`, `photography-geography.js`, `photography-dist-smoke.js`; test adiacenti. Creare `docs/qa/2026-10-08-v1-webkit.md`. Modificare codice di prodotto solo alla causa dimostrata; eventuale helper browser piccolo in `scripts/qa/browser-engine.js` con test adiacente.

**Interfaces:** consumare fixture esistenti e `fitAtlasViewport`; produrre report con motore/versione, comandi, screenshot, failure/limiti e commit. Se utile estendere l'harness con `QA_BROWSER_ENGINE=webkit|chromium`, default Chromium e `QA_BROWSER_CHANNEL=chrome` solo per Chromium; invalid engine deve fallire, non fare fallback silenzioso.

- [ ] Verificare baseline con test mirati e disponibilità browser senza installare: `node --input-type=module -e 'import {webkit} from "playwright"; import {existsSync} from "node:fs"; console.log({path:webkit.executablePath(),installed:existsSync(webkit.executablePath())})'`.
- [ ] Sullo stesso build locale con otto fixture, eseguire 390×844, 1440×900, desktop→mobile→desktop e reload. Registrare `getBoundingClientRect`, SVG CTM, focus/scala, numero path costa/isobate, errori, screenshot e risorse. Bloccare richieste esterne con fixture come l'harness corrente. Isolare CSS stacking/clip/mask solo con probe diagnostici non mantenuti senza evidenza.
- [ ] Se WebKit manca, documentare esatto limite e confronto Chromium; nessuna modifica prodotto basata su supposizioni. Se disponibile e il difetto è riprodotto, scrivere prima regressione che fallisce per il comportamento osservato, quindi fix minimo e test GREEN; non alterare zoom/focus per far comparire la costa.
- [ ] Se aggiunto helper motore, testare selezione con valori `undefined`, `chromium`, `webkit`, `invalid`: default Chromium, WebKit senza channel, valore invalido rifiutato. Non impostare un numero minimo nuovo di stampe.
- [ ] Eseguire `npx vitest run custom/photography/geo/useAtlasViewport.test.jsx custom/photography/AtlasArtwork.test.jsx custom/photography/geo/AtlasStage.test.jsx` e test helper eventuale; build se toccato prodotto/harness. Eseguire full suite una volta prima del commit se modificato codice; riportare output e RED/GREEN, oppure nessun fix necessario/non verificabile.
- [ ] Salvare report e commit locali mirati, restituire al coordinatore risultati/limiti. Non proseguire V2 prima della review.
