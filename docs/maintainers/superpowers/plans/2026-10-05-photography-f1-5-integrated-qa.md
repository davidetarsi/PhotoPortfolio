# F1.5 — QA integrata dell'atlante immersivo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax. Un Luna 6; review finale Codex. Non creare altri agenti.

**Goal:** verificare interazioni reali e layout della Fase 1, aggiornare preview e consegnare evidenze ripetibili senza chiudere gate non provati.
**Architecture:** estendere il harness browser esistente con un helper fotografico; fixture locali e build pubblica separati. Il report distingue stato iniziale e overlay, non certifica interazioni da screenshot statici.
**Tech Stack:** Vitest, Playwright/axe già presenti, React, Vite.
**Spec:** [Fase 1](../specs/2026-10-05-photography-immersive-phase-1-design.md), sezioni 7–10.

## Global Constraints

- F1.1–F1.4 approvate; solo QA locale, nessun deploy/Cloudflare/migrazione.
- 320/390/768/1024/1440 CSS px, 844×390 e lati delle soglie effettive.
- Zero/una/tre/quattro/otto serie, dati slow/error, cover missing/broken e testi lunghi.
- Tastiera, focus, background inert, scroll ripristinato e reduced-motion verificati realmente.
- Approval estetica, zoom reale, VoiceOver/telefono e staging non provati restano aperti.

## Review Focus

1. Harness precedente richiedeva preview fallback già visibile: ora deve aprire la scheda.
2. Dialogo nativo: apertura reale, trap Tab/Shift+Tab, Escape, backdrop e focus ritorno.
3. Menu disponibile prima di release della slow fixture, anche con h1 già presente.
4. Link, reload e altre pagine mantengono nav, hero e funzionamento originari.
5. Screenshot/misure: overlay controllati oltre al solo stato chiuso, zero falsi PASS.

### Task 1: Automazione browser e pacchetto di accettazione

**Files:** Modify `scripts/qa/public-pages-browser.js`, fixture/assertion collegate se necessario, `docs/design/r3/preview.html`, `docs/design/r3/photography-qa.md`; Create `scripts/qa/photography-overlays.js`, relativo test mirato se contiene logica derivata, `docs/qa/2026-10-05-photography-immersive-phase-1.md`. Aggiornare roadmap/spec/README/indice avanzamento solo per risultati realmente osservati.
**Interfaces:** helper `inspectPhotographyOverlays(page, { albumCount })` restituisce
misure/verifiche e throw su errore; il caller registra e rende fallibile il report.
Le fixture conservano API originarie, nessun dato demo pubblico.

- [ ] **Step 1 — RED browser.** Aggiungere nel harness la verifica della scheda
inizialmente assente, menu con link/active, elenco completo e scheda dell'ultimo
record. Eseguire prima del completamento degli assertion aggiornati: registrare
failure reali o incompatibilità con le vecchie aspettative. Esempio da includere
nel helper, non test di mock del page object:

```js
const menu = page.locator('[data-compass-menu]');
await menu.focus();
await page.keyboard.press('Enter');
await page.locator('dialog[open]').waitFor({ state: 'visible' });
await page.keyboard.press('Escape');
if (!await menu.evaluate(el => el === document.activeElement)) {
  throw new Error('Compass focus not restored');
}
```

Il RED deve rilevare almeno un comportamento assente o una vecchia aspettativa
incompatibile. Non inventare RED se l'implementazione già supera un nuovo test:
registrarlo come test di caratterizzazione/accettazione, senza falsa prova TDD.

- [ ] **Step 2 — Implementare controlli.** Per Fotografia verificare bordo/padding
esterno rimossi, carta larghezza viewport, min-height e nessun overflow; no barra
superiore. Screenshot iniziale, menu, elenco e album, con axe anche in dialogo.
Controllare tab forward/reverse da ultimo/primo controllo, focus sempre dentro,
Escape/Chiudi e backdrop (coordinate fuori box), click contenuto non chiude.
Confrontare scrollY e stili prima/dopo; aprire mentre pagina scorsa per verificare
nessun salto; resize/ridotta altezza con Chiudi raggiungibile e content scroll.

Per loading guard usare `[data-compass-menu]` prima della release slow; il fatto
che h1 esista dal primo render non significa album caricati. Ready selector dei
record aspetta pulsanti solo nei casi non-zero/non-error. Fallback cover nel
pannello si verifica aprendo esplicitamente la stampa; chiudere prima di misure
che devono descrivere la carta. Tutte le serie incluse, menu/list/sheet esclusivi.
Salvare numero/ordine di serie e URL CTA effettivi, non solo count dei dialog.

- [ ] **Step 3 — Regressione completa.**

```bash
npm test
npm run build
RUN_PROJECTS_PREVIEW_HTTP=1 npx vitest run scripts/projects-preview.integration.test.js
QA_BROWSER_CHANNEL=chrome npm run qa:browser -- --matrix --strict-a11y
git diff --check
```

Se Chrome non è disponibile, usare browser installato del progetto e registrarlo;
non installare un browser né saltare controlli senza riportare il blocco.
Ripetere i lati delle soglie 703/704 e 1023/1024 quando rimangono 44rem/64rem.
Artefatti in `.superpowers/qa/photography-f1/` o directory QA ignorata, non nel build.

- [ ] **Step 4 — Preview e report.** Aggiornare preview R3 perché usa componenti
reali e mostra il nuovo stato iniziale con apri/chiudi. Report con SHA codice,
comandi/exit, matrice, screenshot path, risultati e limiti. Confronto visivo umano
pendente fino al feedback di Davide; niente claim pixel-perfect/geografia reale.
Registrare zoom reale 200% come UNVERIFIED se non effettuato con browser UI. La
riduzione viewport non lo sostituisce. Includere review del coordinatore senza
inventarne esito prima che venga svolta.

- [ ] **Step 5 — Checkpoint/report.** Commit `test: verify immersive photography atlas interactions`; full report e risultati al coordinatore. Roadmap: implementazione/QA tecnica possono chiudersi, approvazione visiva e Fase 2 restano aperte.
