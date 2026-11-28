# F2.5 — Preview demo, QA integrata e consegna — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans per l'implementatore, superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un solo Luna 6 per l'intero piano, poi review finale Codex; nessun agente aggiuntivo.

**Goal:** permettere il confronto visivo con album locali di prova e verificare carta, catalogo e album senza dichiarare chiusi i gate reali.
**Architecture:** fixture condivise validate, server preview loopback separato, harness browser su rotta reale e bundle; oracle geografico/batimetrico indipendente, budget misurati contro baseline F1.
**Tech Stack:** Node/ESM/Vitest, Vite, Playwright/axe esistenti; gzip/crypto, nessuna nuova dipendenza runtime.
**Spec:** [Fase 2 aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md), §§8–9.
**Stato:** IMPLEMENTATA / review Codex APPROVED 2026-10-07 sul commit `4c914ed`, con verifica indipendente di suite, HTTP preview, build/atlas:check, budget e Chrome sul bundle. Davide ha autorizzato l'intero ciclo locale F2; gate manuali e remoti aperti, risultati nel [report QA](../../qa/2026-10-07-photography-f2-local.md).

## Global Constraints

- Matrice320×568,390×844,768×1024,1024×768,1440×900,844×390; soglie703/704,1023/1024 se conservate e griglia639/640.
- Primo viewport carta/cartiglio/bussola, massimo3 stampe; scroll naturale verso catalogo completo, album diretto.
- Scenari0/1/3/8/30, slot collidenti/invalidi, stage zero, misure mancanti, API slow/error e manifest A/B fuori ordine.
- Cover mixed-ratio/missing/broken, titoli lunghi, reduced-motion; mock locali non pubblicati.
- Geometria incluse maschere ≤150 KiB gzip; aumento closure JS fotografia ≤15 KiB gzip; zero richieste cartografiche esterne.
- CLS locale≤0.1 e ≤baseline+0.02; timings5 run, mediana/p95, no claim Core Web Vitals Internet.
- Nessuna geolocalizzazione degli album, foto reali necessarie, nuova rotta pubblica o API debug nel prodotto.
- Niente push/merge/deploy/storage; VoiceOver, telefono reale, zoom reale200%, accettazione estetica e staging restano gate distinti.

## Review Focus

1. Oracle che usa lo stesso codice di generazione: non prova posizione, segno o profondità.
2. Mock non attivato e dataset precedente: contare intercettazioni/slugs, non supporre fixture caricata.
3. Reload canonico album o visualizzatore sopra top-layer: browser reale obbligatorio.
4. Card off-map o ultima della lista: catalogo completo e focus/scroll ripristinati.
5. Artefatti/hash/baseline mancanti: INCOMPLETE, non PASS ottenuto alzando budget.

### Task 1 — Album demo e preview loopback isolata

**Files:** Create `scripts/qa/photography-fixtures.js`, `photography-fixtures.test.js`, `scripts/photography-preview-server.js`, `photography-preview-server.test.js`, `scripts/preview-photography.js`; Modify `scripts/qa/browser-fixtures.js`, `browser-fixtures.test.js`, `docs/design/r3/preview.jsx`, package.json; Create `docs/design/geography/preview.md`.
**Interfaces:**
- `makePhotographyFixtures(count=8,{longTitles=false,coverMode='mixed',manifestMode='ready'}={}) → {site,albums,config,manifests,images}`.
- albums risultato wrapper esistente, manifests Map slug→manifest response; images Map path→{bytes,contentType}, fixture con almeno portrait/landscape/panorama.
- `createPhotographyFixturePlugin(fixtures)` serve solo API /api/data e immagini /__demo-images nel server locale, no scritture su disco pubblico.
- `createPhotographyPreviewServer({root,port=0,count=8}) → Promise<ViteServer>`, non auto-listen, host127.0.0.1.
- CLI `npm run photography:preview -- --count 8` ascolta e stampa URL reale `/fotografia`, chiusura pulita SIGINT.

- [x] **RED/GREEN:** validateSiteShape/validateAlbumsShape/validateManifestShape su dataset0/1/3/8/30; slug unici e manifest per album, fixture isolate. Server loopback, no API reali/upload, noindex/no-store, missing 404.

```js
import { expect, it } from 'vitest';
import { makePhotographyFixtures } from './photography-fixtures.js';
it('rende otto album solo come fixture locali', () => {
  const f = makePhotographyFixtures(8);
  expect(f.albums.albums).toHaveLength(8);
  expect(new Set(f.albums.albums.map(a=>a.slug)).size).toBe(8);
  expect(f.manifests.size).toBe(8);
  expect(f.site.bio).toContain('demo');
});
```

- [x] **Verificare RED/GREEN:** `npx vitest run scripts/qa/photography-fixtures.test.js scripts/photography-preview-server.test.js`.
- [ ] **Implementare:** SVG generati in memoria come immagini con ratio diverse, bytes/data deterministici, nomi manifest validi .webp ma MIME image/svg+xml esplicito per stub; non fotografie o contenuti falsamente personali. Covers failure mode solo mock, mai replace manifest/R2/config reale. Dataset error/empty/slow separati.
Riutilizzare createProjectsPreviewServer e il suo createServerImpl injection per
aggiungere il plugin fixture via configureServer, senza aggiungere middleware
dopo i fallback Vite. Port0 usa la riserva loopback esistente, nessuna preview già
attiva terminata. CLI count validato, nessuna credenziale/env file necessario.
Demo identificabile nel cartiglio/bio e in documentazione, niente banner alto
prima della carta che falsifichi il primo viewport. R3 preview aggiornata per
catalogo inline e nessun riferimento ai vecchi dialoghi lista/sheet.

```json
{ "photography:preview":"node scripts/preview-photography.js" }
```

- [x] **GREEN/preview:** server/unit test e preview8 verificati; screenshot separati viewport iniziale/catalogo, album finale e viewer nella prova bundle.
- [x] **Checkpoint:** `feat: add isolated photography demo preview` (commit locale `f416410` include Task1 già committato).

### Task 2 — QA geografica, viewport, catalogo e navigazione

**Files:** Create `scripts/qa/photography-geography.js`, `photography-geography.test.js`, `composition-fixtures.js`, `composition-fixtures.test.js`; Modify `scripts/qa/public-pages-browser.js`, `photography-overlays.js`, `browser-fixtures.js` e rispettivi test; Create `docs/qa/2026-10-07-photography-f2-local.md`.
**Interfaces:**
- `makeCompositionFixtures(mode) → albumComposition`, mode `default|collision|edge|invalid`.
- `inspectPhotographyGeography(page,{bounds,expectedSlugs,maxVisible}) → observations`.
- observations `{chartHeightPx,viewportHeightPx,geographicAlignmentErrorPx,printCollisions,placedSlugs,catalogueSlugs,sourceHashes,mapNetworkRequests}`.
- Report contiene anche history/scroll/focus/top-layer, datum/thresholds/source version e stati manuali.
- Harness output `.superpowers/qa/photography-f2/`, CLI default aggiornata, non dati pubblici.

- [x] **RED/characterization:** oracle Mercator indipendente con assi/offset errati, fixture composizione, intercettazione dev-only e hit counters.

```js
if (pathName === '/custom/data/photography-layout.config.js' && scenario.compositionMode) {
  fixtureHits.composition++;
  return route.fulfill({status:200,contentType:'text/javascript',
    body:`export const albumComposition = ${JSON.stringify(composition)};`});
}
```

Test puntuali validità della bathymetry: piano con soglie analitiche, null mask,
terra vs mare, soglie/label assenti dal range e fonte campioni congelata.
Nuovo scenario deve fallire su vecchio codice F1; se requisito già passa,
registrare characterization PASS invece di inventare RED.
- [x] **Verificare RED/GREEN:** `npx vitest run scripts/qa/photography-geography.test.js scripts/qa/composition-fixtures.test.js`.
- [x] **Implementare controlli numerici:** settle font/ResizeObservers, un solo scale
SVG, frame/griglia vs oracle errore≤1 CSS px dopo resize. Separatamente stamp rect:
max3, gap/margini/aree riservate, zero overflow; catalogo contiene esattamente
tutti gli expectedSlugs in ordine. No confronto album-punto geografico.
Tre coordinate campione della costa prese dall'input congelato, proiettate con
oracle indipendente e fonte/hash riportati; sono controllo conversione, non
certificazione della costa reale. Confronto visivo fonte/ritaglio/terra-mare separato.
Bathymetry: campioni originali vs normalizzati, segno/unità/LAT, quattro-corner
mask e segmenti attraversanti threshold; renderer duplicato non è oracle.
- [x] **Implementare flussi browser:** carta iniziale top0 e altezza viewport entro2CSSpx in condizioni normali, menu/cartiglio dentro viewport, nessun catalogo/album preview aperto.
L'eccezione reflow è esplicita: testi leggibili, no tagli, meno stampe, list reachable.
Scroll verso catalogo completo; link Tutte le serie sposta focus al titolo anche dal menu.
Per8/30 aprire ultimo album da elenco, eseguire Next, Back, Forward, Chiudi,
Escape foto→album→mappa, trigger/focus/scroll preservati e cleanup. Verificare
target44px, tab/reverse-tab, sfondo inert, nessuna doppia trap o viewer sotto
dialogo nativo. Test639/640 senza crop o cambio griglia, resize durante apertura.
Manifest A/B tardivo, empty/notfound/network/malformed, cover assente/rotta e
gallery errors espliciti senza perdita della possibilità di chiudere.
Non cancellare test F1 validi: sostituire solo aspettative obsolete lista modale,
scheda breve e classi dei button diventati anchor.
- [x] **GREEN:** browser matrice e strict-a11y; token nei portal, reduced-motion,
Software/About/standalone non alterati. Distinguere font esterni bloccati dal
harness da eventuali richieste cartografiche: zero richieste mappa misurate.
- [ ] **Checkpoint:** `test: verify atlas catalogue and direct album navigation`.

### Task 3 — Budget, output distribuibile e consegna finale

**Files:** Create `scripts/maps/check-atlas-budget.js`, `check-atlas-budget.test.js`; Modify report QA precedente, README/indice/roadmap/source/authoring/preview solo con risultati effettivi.
**Interfaces:** checker con argomenti `--baseline` e `--candidate` obbligatori; baseline297cae5, stesso Node/npm/compressione.
Closure JS della pagina Fotografia incluse importazioni dinamiche album/grid/lightbox
e chunk condivisi contati una sola volta, non solo entry o somma di tutto dist.
Entry e grafo import build ottenuti da manifest Vite locale generato in entrambi
i build con la stessa opzione; se assente grafo, INCOMPLETE. Geometria misurata
anche separatamente per evitare doppio conteggio o omissione del JSON bundlato.

- [x] **RED/GREEN:** geometry gzip150KiB+1/deltaJS gzip15KiB+1 falliscono; baseline/graph assenti INCOMPLETE, artifact/hash mismatch FAIL, shared chunk singolo, dinamico incluso.
INCOMPLETE, input/hash/artifact mismatch FAIL, shared chunk contato una volta,
d3-geo/d3-contour importati runtime FAIL. Aggiungere chunk dinamico sfuggente
per provare che il budget non ignora la galleria lazy.
- [x] **Verificare RED/GREEN:** `npx vitest run scripts/maps/check-atlas-budget.test.js`.
- [x] **Implementare misure:** baseline F1 in checkout separato non distruttivo
da297cae5, stesso ambiente. Nessun reset del corrente o della copia staging;
conservare artefatti fino al report. Due atlas:build offline byte identiche;
atlas:check non scrive. JS/geometry gzip reali, CLS con stessa fixture e5run
warm/cold separati, mediana/p95 locali. Non modificare soglie per dichiarare PASS.

```bash
npm run atlas:build
npm run atlas:check
npm test
npm run build -- --manifest
RUN_PROJECTS_PREVIEW_HTTP=1 npx vitest run scripts/projects-preview.integration.test.js
QA_BROWSER_CHANNEL=chrome npm run qa:browser -- --matrix --strict-a11y
git diff --check
```

La baseline usa `npm run build -- --manifest` come candidato. Nel report indicare
path baseline reale e comando budget con quel path quotato; ambiente incapace
di produrla → INCOMPLETE, non approvazione del budget.
- [x] **Smoke bundle:** Vite preview loopback del candidato più middleware locale
di fallback sulle rotte esistenti se necessario: /fotografia→shell fotografia,
/qa-gallery→album.html; testare il resolver attuale e non modificare Worker.
Stub API/immagini autorizzati solo nel browser; nessuna intercettazione modulo
Vite per bundle. Reload/deep link fotografia/album/Software/About, click
normale vs Ctrl/Meta, error states, zero raster/GeoJSON/fixture/bozza nel dist.
Artifact screenshot init/menu/catalogue/album/photo e report hash HEAD/build/input.
Nuovo `photography:preview` non deve entrare negli input build pubblici.
- [x] **Report:** PASS/FAIL/UNVERIFIED/N/A e motivo per ogni criterio; piano QA
navigazione/accessibilità coperto, VoiceOver/zoom200%/device/estetica aperti se non
eseguiti davvero. Non usare setViewportSize come prova di zoom browser reale.
- [ ] **Commit/review:** `docs: record photography phase two local QA`; Codex
review complessiva e ripetizione test/build/atlas:check + casi browser pertinenti.
Nessun gate live chiuso da prove locali: bucket privati reali, protezioni
configurate, eventuale migrazione messaggi e verifica completa in staging.
