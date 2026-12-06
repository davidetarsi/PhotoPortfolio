# V2 — responsive wide: piano di implementazione/verifica

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Nessun subagente dell'implementatore.

**Goal:** Verificare il sito oltre 1440 CSS px e correggere difetti tecnici riproducibili senza ridisegnarlo.
**Architecture:** Estendere la matrix opt-in dell'harness esistente, riusare gli oracle geografici indipendenti e le fixture. CSS di prodotto cambia solo se un assert o screenshot dimostra un problema.
**Tech Stack:** Playwright, axe, Vitest, CSS responsive e componenti React esistenti.
**Spec:** `docs/roadmaps/2026-10-08-local-readiness.md`.

## Global Constraints

Tutti i vincoli della specifica. Focus `[13.9, 43.82]`, zoom `2`, max tre stampe, no minimo garantito, tutte le serie nel catalogo. Non introdurre nuovi breakpoint per ragioni estetiche non approvate. Nessun runtime mapping.

## Review Focus

- 3440×1440: testo e card leggibili senza stiramenti/overflow.
- Disclosure fonti aperta e titoli lunghi: elementi operabili, nessuna collisione.
- Tablet e landscape: cartiglio/bussola raggiungibili, primo viewport intero.
- Album overlay/lightbox: focus, chiusura, scroll e ritorno al punto iniziale.
- Selezione `--only` errata: niente falso PASS con zero casi.

### Task 1: Matrix ampia e correzioni dimostrate

**Files:** modificare `scripts/qa/public-pages-browser.js`; eventuale estrazione pura `scripts/qa/viewport-cases.js` e test adiacente se evita duplicazioni; test/stylesheet componente solo per difetti dimostrati. Creare `docs/qa/2026-10-08-v2-wide.md`.

**Interfaces:** consumare selezione motore V1 se presente e gli inspector correnti. Produrre selezione wide opt-in documentata, report/screenshot con route e dimensioni esplicite, reject zero casi per filtro invalido.

- [ ] Aggiungere casi wide opt-in riproducibili per home, fotografia, Software, About, galleria a 1920×1080, 2560×1440 e 3440×1440; fotografia con otto album e variante titoli lunghi. Testare costruzione/selezione dei casi con assert su dimensioni e route, e filtro non corrispondente che deve fallire (non zero PASS).
- [ ] Eseguire nuove matrix Chromium Chrome, strict axe, errori console, overflow, focus visibile e reduced motion. Eseguire controlli geografici sulle tre dimensioni wide; stampare screenshot e confrontare coast/depth/layers sullo stesso uniforme CTM. Includere 768×1024 e 844×390 come riferimento. Verificare menu, fonti aperte, catalogo e apertura/chiusura album/lightbox.
- [ ] Prima di qualsiasi fix CSS scrivere riproduzione fallente e poi regressione; mantenere scala/focus, hit target e tipi di layout. Non cambiare l'estetica Software o font. Se un difetto richiede una scelta di design segnalarlo nel report, senza scegliere al posto di Davide.
- [ ] Controllare almeno screenshot 390×844, 1920×1080 e 3440×1440; conservare percorsi artefatti. Annotare motore e fixture, senza chiamare questo risultato accettazione su dispositivo reale.
- [ ] Eseguire test mirati e `npm run build`; full suite una volta prima del commit per codice modificato. Aggiornare report con risultati, cambiamenti e limiti, commit locale mirato. Review Codex prima di V3.
