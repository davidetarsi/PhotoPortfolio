# F2.5 — QA geografica integrata, budget e consegna — Implementation Plan

> **DA ALLINEARE — NON ESEGUIRE (2026-10-07).** G04 richiede QA dell'album diretto
> e G07 QA di isobate/fasce reali; G08 richiede primo viewport mappa, scroll verso
> elenco inline completo e fixture demo locali. Il corpo sotto non copre ancora
> questi requisiti, navigazione URL/Indietro né le verifiche batimetriche della
> [spec aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans per l'implementatore; superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un Luna 6 per piano, review finale Codex. Non creare altri agenti.

**Goal:** verificare il candidato geografico e consegnare evidenze senza chiudere gate manuali/live.
**Architecture:** estendere il harness locale con fixture di composizione isolate e
oracle geografico indipendente per la sola carta; verificare separatamente il layout
editoriale degli album, browser Vite, build distribuibile e acceptance umana.
**Tech Stack:** Vitest, Playwright/axe, Node gzip/crypto, React/Vite esistenti.
**Spec:** [Fase 2](../specs/2026-10-05-photography-geography-phase-2-design.md), §§8–9.
**Stato:** NON ESEGUIRE prima di review APPROVED F2.1–F2.4.

## Global Constraints

- Matrice 320×568,390×844,768×1024,1024×768,1440×900,844×390; soglie 703/704,
  1023/1024 se conservate; nessuna emulazione di zoom dichiarata zoom browser reale.
- Scenari 0/1/3/8/30, slot collidenti, bordi, slot invalidi e misure card mancanti,
  API slow/error, cover missing/broken, testi lunghi e movimento ridotto.
- Budget 150 KiB gzip geometria, +15 KiB gzip JS runtime fotografia, zero richieste
  cartografiche esterne; CLS≤0.1 e ≤baseline+0.02 con fixture ripetibili.
- Nessuna geolocalizzazione album (G03), cataloghi fixture non pubblicati, sorgenti
  geografici globali non nel build, no dati live/secret.
- Nessun push/merge/deploy/migrazione; gate privacy/infrastruttura invariati.

## Review Focus

1. Confrontare due funzioni che condividono lo stesso errore non verifica la carta.
2. La rotta reale deve esercitare composizione default, override e fallback in flow.
3. Trasformazione geografica e rettangoli delle stampe hanno controlli indipendenti.
4. Mock sintetici non certificano contenuti reali, font distribuiti o performance R2;
   nessuna prova o dichiarazione di geolocalizzazione degli album.
5. Artefatti riferiti a commit precedente: report deve specificare candidato esatto.

### Task 1 — Harness geografico e isolamento fixture

**Files:** Create `scripts/qa/photography-geography.js`, `photography-geography.test.js`,
`scripts/qa/composition-fixtures.js`, `composition-fixtures.test.js`;
Modify `scripts/qa/public-pages-browser.js`, `browser-fixtures.js`,
`browser-fixtures.test.js`, `photography-overlays.js` e test interessati.
**Interfaces:** `makeCompositionFixtures(mode,cards) → composition`;
`inspectPhotographyGeography(page,{bounds,expectedSlugs,maxVisible}) → observations`
con throw su requisito violato; report include geographicAlignmentErrorPx,
printCollisions, visibleSlugs, flowSlugs, allListSlugs, sourceHashes,
attributionVisible e mapNetworkRequests.

- [ ] **Step 1 — RED/characterization.** Aggiungere oracle di Mercator in helper QA
indipendente dal modulo runtime; test numerico con dati attesi calcolati separatamente.
La fixture Vite della rotta reale intercetta **solo nel browser QA** il modulo
`/custom/data/photography-layout.config.js`, con export ESM da JSON.stringify
di input sintetici validati. Nessun endpoint/override nel codice prodotto.

```js
// Nel context.route del harness, prima del fallback route.continue:
if (pathName === '/custom/data/photography-layout.config.js' && scenario.compositionMode) {
  return route.fulfill({status:200,contentType:'text/javascript',
    body:`export const albumComposition = ${JSON.stringify(composition)};`});
}
```

Testare che il request del modulo sia effettivamente intercettato (counter e
assert stampe posizionate/in flow), non assumere che il mock abbia funzionato.
Build normale non è il server Vite: provare separatamente la composizione default.
Ready selector Fotografia aggiornato per stampa posizionata/in flow o stato vuoto, non soltanto
vecchio `.photo-atlas__routes .photo-atlas__select`. Slow: menu disponibile prima
del gate dati; geometria locale non attende la risposta degli album.
- [ ] **Step 2 — Verificare RED.** Test fixture/helper e prima esecuzione reale del
nuovo scenario; se prodotto già passa, registrare characterization PASS, non
inventare un RED. Test dell'oracle deve fallire con offset/assi alterati nella fixture.
- [ ] **Step 3 — Implementare controlli.** Misurare stage e trasformazione SVG
dopo fontsettled/ResizeObserversettled: allineamento costa/griglia verificato con
oracle indipendente, errore≤1 CSS px. Non confrontare stampe e costa: le stampe
sono editoriali e possono riposizionarsi al resize. Verificare separatamente
rettangoli delle card, target minimi44px, margine focus e collisioni con i controlli.
Slot senza spazio/misure producono flow normale senza overflow orizzontale;
nessun candidato sparisce e tutti gli album restano nella lista. Ridurre/ingrandire
viewport della stessa page più volte. Nessun pin GPS o linea di localizzazione album.
Layer coastline e griglia visivamente coerenti con input, almeno tre landmark
indipendenti nell'area approvata con fonti/coordinate documentate: non usare
approssimazioni di città come «punto della linea costiera» né inventare tolleranze
di metri per Natural Earth. Verificare anche terra vs mare con fixture topologiche.
- [ ] **Step 4 — GREEN.** Suite helper/fixture e browser matrix --strict-a11y.
Per 30 serie, i primi maxVisible sono posizionati oppure in flow; tutti e 30
sono presenti in Tutte le serie,
ultimo album apribile; mouse/tastiera/Tabreverse/Escape/scrollrestore reali.
Recordare errori/networkfail, token tema nel portal e nessuna barra nera fotografica.
- [ ] **Step 5 — Checkpoint.** `test: verify geographic atlas interactions in browser`.

### Task 2 — Build pubblica, misure, documentazione e review finale

**Files:** Create `scripts/maps/check-atlas-budget.js`, `check-atlas-budget.test.js`,
`docs/qa/2026-10-05-photography-geography-phase-2.md`;
Modify README.md, indice F2/roadmap, spec soltanto per stato effettivo,
`docs/design/geography/source.md`, `authoring.md`, preview R3/interaction-review.
**Interfaces:** budget check legge output candidato e baseline F1 generata nello
stesso ambiente/worktree separato non distruttivo. Confronta JS della pagina
Fotografia + relativi chunk condivisi per closure import, non tutti i file dist
né solo il nome entry. Gzip uguale procedura; tutte le soglie riportate.

- [ ] **Step 1 — RED.** Test del checker con fixture ≤/oltre150KiB e delta≤/oltre15KiB;
baseline assente → INCOMPLETE non PASS. Artifacts missing/hash diverso → FAIL.
Per JS chunk condiviso contare una volta; dipendenza d3 transitiva runtime → FAIL.
- [ ] **Step 2 — Verificare RED.** `npx vitest run scripts/maps/check-atlas-budget.test.js`.
- [ ] **Step 3 — Implementare checker e misure.** `node scripts/maps/check-atlas-budget.js`
su candidate/baseline espliciti, nessun cambio automatico delle soglie. Due
atlas:build offline byteidentiche, atlas:check verde; checksum input/output conservati.
Build baseline F1 da `297cae5` in worktree temporaneo separato senza toccare checkout
principale; niente reset del worktree corrente e niente rimozione prima del report.
Se ambiente non permette baseline, registrare INCOMPLETE e non chiudere budget.
Misurare CLS con stessi dati; 5 run warm/cold esplicitamente separati, riportare
mediana/p95 locali, non prestazioni Internet o certificazione Core Web Vitals.

```bash
npm run atlas:build
npm run atlas:check
npm test
npm run build
RUN_PROJECTS_PREVIEW_HTTP=1 npx vitest run scripts/projects-preview.integration.test.js
QA_BROWSER_CHANNEL=chrome npm run qa:browser -- --matrix --strict-a11y
node scripts/maps/check-atlas-budget.js --baseline BASELINE_DIST --candidate dist
git diff --check
```

`BASELINE_DIST` è un parametro di percorso prodotto dal worktree baseline, non una
directory da cancellare/copiarci dentro dati personali. Registrare il percorso reale
nel report e usare il comando con quel path quotato. Non modificare i default del
server live; porte loopback effimere preservano preview già attive.

- [ ] **Step 4 — Smoke build reale e documenti.** Avviare vite preview loopback
dell'output candidato su porta libera, usare stub API locali autorizzati ma nessuna
intercettazione modulo Vite sul bundle. Verificare deep link/reload Fotografia,
About, Software e un album; nessun file geografico sorgente globale/bozza software
nel build. Screenshot init/menu/list/flow/sheet in path ignorato
`.superpowers/qa/photography-f2/`, non assets demo pubblici. Report SHA, comandi/exit,
font/browser, matrice, budgetnumeri, fonti dei landmark, limiti e gate aperti.
- [ ] **Step 5 — Checkpoint e consegna review.** Commit `docs: record geographic atlas local QA`.
Codex revisiona diff complessivo F2, ripete npm test/build/atlas:check e controlli
browser pertinenti; registra APPROVED solo con prove. Davide decide estetica,
manual/device e release. Sito personale non «pronto in produzione» per il solo QA
locale. Nessun agente successivo senza review né aggiornamento delle decisioni.
