# F2.5 — QA geografica integrata, budget e consegna — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans per l'implementatore; superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un Luna 6 per piano, review finale Codex. Non creare altri agenti.

**Goal:** verificare il candidato geografico e consegnare evidenze senza chiudere gate manuali/live.
**Architecture:** estendere il harness locale con fixture sidecar isolate e oracle
geometrico indipendente; separare browser Vite, build distribuibile e acceptance umana.
**Tech Stack:** Vitest, Playwright/axe, Node gzip/crypto, React/Vite esistenti.
**Spec:** [Fase 2](../specs/2026-10-05-photography-geography-phase-2-design.md), §§8–9.
**Stato:** NON ESEGUIRE prima di review APPROVED F2.1–F2.4.

## Global Constraints

- Matrice 320×568,390×844,768×1024,1024×768,1440×900,844×390; soglie 703/704,
  1023/1024 se conservate; nessuna emulazione di zoom dichiarata zoom browser reale.
- Scenari 0/1/3/8/30, collidenti, bordi, fuori area, geo missing/invalid/duplicate,
  API slow/error, cover missing/broken, testi lunghi e movimento ridotto.
- Budget 150 KiB gzip geometria, +15 KiB gzip JS runtime fotografia, zero richieste
  cartografiche esterne; CLS≤0.1 e ≤baseline+0.02 con fixture ripetibili.
- Nessuna coord di test nel prodotto, source files non nel build, no dati live/secret.
- Nessun push/merge/deploy/migrazione; gate privacy/infrastruttura invariati.

## Review Focus

1. Confrontare due funzioni che condividono lo stesso errore non verifica geografia.
2. Casi positivi assenti perché sidecar vuoto: harness deve provare anche pin veri.
3. Pin/print/gruppo confusi: misurare ancora, target, linee e copertura distinti.
4. Mock sintetici: non certificano coord reali, font distribuiti o performance R2.
5. Artefatti riferiti a commit precedente: report deve specificare candidato esatto.

### Task 1 — Harness geografico e isolamento fixture

**Files:** Create `scripts/qa/photography-geography.js`, `photography-geography.test.js`,
`scripts/qa/geography-fixtures.js`, `geography-fixtures.test.js`;
Modify `scripts/qa/public-pages-browser.js`, `browser-fixtures.js`,
`browser-fixtures.test.js`, `photography-overlays.js` e test interessati.
**Interfaces:** `makeGeographyFixtures(mode,cards) → locations`;
`inspectPhotographyGeography(page,{bounds,locations,expectedSlugs}) → observations`
con throw su requisito violato; report include anchorErrorPx, targetCollisions,
coveredSlugs, sourceHashes, attributionVisible e mapNetworkRequests.

- [ ] **Step 1 — RED/characterization.** Aggiungere oracle di Mercator in helper QA
indipendente dal modulo runtime; test numerico con dati attesi calcolati separatamente.
La fixture Vite della rotta reale intercetta **solo nel browser QA** il modulo
`/custom/data/photography-locations.config.js`, con export ESM da JSON.stringify
di input sintetici validati. Nessun endpoint/override nel codice prodotto.

```js
// Nel context.route del harness, prima del fallback route.continue:
if (pathName === '/custom/data/photography-locations.config.js' && scenario.geoMode) {
  return route.fulfill({status:200,contentType:'text/javascript',
    body:`export const photographyLocations = ${JSON.stringify(locations)};`});
}
```

Testare che il request del modulo sia effettivamente intercettato (counter e
assert pin count), non assumere che il mock abbia funzionato. Build normale
non è il server Vite: provare separatamente il suo sidecar vuoto/approvato.
Ready selector Fotografia aggiornato per punto/stampa o stato vuoto, non soltanto
vecchio `.photo-atlas__routes .photo-atlas__select`. Slow: menu disponibile prima
del gate dati; geometria locale non attende la risposta degli album.
- [ ] **Step 2 — Verificare RED.** Test fixture/helper e prima esecuzione reale del
nuovo scenario; se prodotto già passa, registrare characterization PASS, non
inventare un RED. Test dell'oracle deve fallire con offset/assi alterati nella fixture.
- [ ] **Step 3 — Implementare controlli.** Misurare stage, trasformazione SVG e
coordinate visuali dei pin dopo fontsettled/ResizeObserversettled, errore≤1 CSS px.
Per gruppo misurare ancora del primo membro, non centroide; per stampa misurare
termine linea geografico e rettangolo card separati. Collisioni dei target44px
e printRects assenti; un punto sul bordo può comparire in overflow, ma nessun
album sparisce dalla lista. Ridurre/ingrandire viewport stessa page più volte.
Layer coastline e griglia visivamente coerenti con input, almeno tre landmark
indipendenti nell'area approvata con fonti/coordinate documentate: non usare
approssimazioni di città come «punto della linea costiera» né inventare tolleranze
di metri per Natural Earth. Verificare anche terra vs mare con fixture topologiche.
- [ ] **Step 4 — GREEN.** Suite helper/fixture e browser matrix --strict-a11y.
Per 30 serie, ogni slug coperto da pin/gruppo/overflow e presente in Tutte le serie,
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
npm run atlas:locations:check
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
nel build. Screenshot init/menu/list/group/sheet in path ignorato
`.superpowers/qa/photography-f2/`, non assets demo pubblici. Report SHA, comandi/exit,
font/browser, matrice, budgetnumeri, fonti dei landmark, limiti e gate aperti.
- [ ] **Step 5 — Checkpoint e consegna review.** Commit `docs: record geographic atlas local QA`.
Codex revisiona diff complessivo F2, ripete npm test/build/atlas:check e controlli
browser pertinenti; registra APPROVED solo con prove. Davide decide estetica,
manual/device e release. Sito personale non «pronto in produzione» per il solo QA
locale. Nessun agente successivo senza review né aggiornamento delle decisioni.
