# Isole degli album Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La carta di `/fotografia` diventa un foglio di rotta in mare aperto con cinque isole fisse: ogni album in evidenza è attaccato sulla sua isola e la rotta va da un'isola all'altra.

**Architecture:** Due generatori deterministici producono dati versionati: `islands.json` (forme delle isole in larghezze di foglio, origine nel punto del nastro) e `open-sea.json` (mare aperto nello stesso schema della carta di oggi). La disposizione degli album resta quella di oggi (`layoutAlbumPrints`, che cerca il posto libero più vicino a ogni slot), con slot nuovi = posizioni delle isole. Le isole si disegnano nello svg dei segni a matita, ancorate al foglio dove è davvero finito.

**Tech Stack:** React 19, Vite, Vitest + jsdom, Node script, Natural Earth 1:10m (già in `scripts/maps/data`).

**Spec:** `docs/maintainers/superpowers/specs/2026-12-07-isole-album-design.md`

## Global Constraints

- Mare aperto: nessuna terra vera, nessuna etichetta di coordinate; cartiglio "Foglio di rotta · Carta n. 01".
- Cinque isole in stile A (terra `--personal-chart-land`, costa `--personal-chart-coast`, acqua bassa `--personal-chart-sea-1`); 1 e 2 generate (semi della tavola approvata), 3 = Margarita con nastro nella striscia sotto il golfo nord spostato a destra, 4 = Vava'u, 5 = Upolu; più un'isoletta libera per il telefono.
- L'isola non scende mai sotto il bordo inferiore del foglio; scogli sempre in mare, fuori dal foglio.
- Album N sull'isola N (ordine degli album in evidenza); isole senza album intere e libere; rotta solo tra isole con album, dal centro di un foglio al centro del successivo, sotto i fogli; numero della tappa a matita vicino al nastro, niente cerchi.
- Posizioni (centri dei fogli, frazioni della carta) — computer: (0,20; 0,63) (0,39; 0,36) (0,57; 0,70) (0,74; 0,34) (0,90; 0,64); telefono: (0,29; 0,48) (0,72; 0,41) (0,62; 0,79), isoletta libera (0,20; 0,88).
- Isole scalate con la larghezza del foglio, al massimo 200 px.
- Restano: scogli e relitto; spariscono faro e ancoraggio.
- Restano invariati: caricamento a due tempi ed entrata, catalogo, vista album, dashboard.

## Review Focus

- Foglio orizzontale basso (copertina 3:2, titolo corto): l'isola sotto non deve spuntare dal bordo inferiore. Test in Task 4.
- Uno o due album soli: le isole libere restano, la rotta non si disegna con un solo album. Test in Task 4.
- Un foglio spostato dalla rete di sicurezza (slot occupato da cartiglio o rosa): l'isola segue il foglio dov'è finito. Test in Task 4.
- Zoom al 200% e schermi bassi (disposizione compatta): tre slot del telefono, niente fogli fuori dalla carta. Task 3 e collaudo Task 6.
- Profondità scritte sopra la terra di un'isola: devono essere nascoste. Test in Task 4.

---

### Task 1: Forme delle isole

**Files:**
- Create: `scripts/maps/islands.js`, `scripts/maps/islands.test.js`, `scripts/maps/build-islands.js`, `custom/photography/geo/generated/islands.json`
- Modify: `package.json` (script `islands:build`, `islands:check`; `prebuild` aggiunge `npm run islands:check`)

**Interfaces:**
- Produces: `islands.json` = `{ schemaVersion: 1, islands: Island[5], islet: Island }`, con
  `Island = { coast: [x, y][], rocks: { at: [x, y], size: number, cross: boolean }[] }`, coordinate in larghezze di foglio, origine nel punto del nastro (centro del bordo superiore del foglio), y verso il basso.
- Produces: `generateIslands({ naturalEarthLand }) -> { schemaVersion, islands, islet }` (puro, deterministico).

La logica è quella della tavola approvata (`basePolygon`, `roughen`, `fitReal`, ancoraggio nel golfo per la 3, `rocks`), portata in modulo con gli stessi semi e scatole: 1 `[35,-58,160,110]` seme 11, 2 `[45,-72,290,185]` seme 23, 3 Margarita `[-60,-46,245,225]` seme 37, 4 Vava'u `[-105,-98,150,165]` seme 41, 5 Upolu `[-35,-42,255,92]` seme 53, su un foglio di riferimento 190 × 270; l'isoletta è la forma 1 a scala 0,4.

- [ ] **Step 1: test che falliscono** (`scripts/maps/islands.test.js`, con il file Natural Earth vero):
  - genera 5 isole e un'isoletta, ognuna con almeno 100 punti di costa;
  - due chiamate danno lo stesso risultato;
  - ogni scoglio sta fuori dalla costa della sua isola e non sotto il foglio (non `|x| < 0,52 && y > -0,03`);
  - l'isola 1 resta entro la larghezza del foglio (|x| ≤ 0,5) sopra il nastro; la 2 esce a destra (max x > 0,6) e non a sinistra (min x > -0,5); la 3 esce da entrambi i lati; la 4 esce a sinistra e sale più di tutte (min y più basso); la 5 esce da entrambi i lati e scende meno di tutte;
  - per la 3 il punto (0, 0) sta sulla terra.
- [ ] **Step 2:** FAIL; **Step 3:** implementa `scripts/maps/islands.js`; `build-islands.js` scrive il JSON con 4 decimali e con `--check` fallisce se il file non coincide; **Step 4:** PASS.
- [ ] **Step 5:** `npm run islands:build && npm run islands:check`; commit `feat(isole): forme delle cinque isole e dell'isoletta`.

### Task 2: Mare aperto

**Files:**
- Create: `scripts/maps/build-open-sea.js`, `scripts/maps/build-open-sea.test.js`, `custom/photography/geo/generated/open-sea.json`
- Modify: `custom/photography/geo/useAtlasGeometry.js` (importa `open-sea.json`), `custom/photography/geo/AtlasSources.jsx`, `custom/texts.it.js` (fonti e cartiglio), `custom/data/chart-marks.config.js` (via faro e ancoraggio), `package.json` (`sea:build`, `sea:check` in `prebuild`), `scripts/og/share-image.js` (input: `open-sea.json` e `islands.json` al posto di `atlas-geometry.json`)

**Interfaces:**
- Produces: `buildOpenSea(frame) -> AtlasGeometry` con lo stesso `frame` di `atlas-geometry.json` (così zoom, fuoco e scala in miglia non cambiano), `landPaths`, `coastPaths`, `isobates`, `depthBands`, `depthLabels`, `gridLabels` vuoti, `gridPaths` della griglia di oggi, `validWaterPaths` = rettangolo della carta, `soundings` deterministici tra 400 e 1600 m su una griglia di 90 px con scarto, `attribution: { land, bathymetry, stride: 0 }`.

- [ ] **Step 1: test che falliscono:** `isAtlasGeometry(buildOpenSea(frame))` true; nessuna terra; nessuna etichetta di coordinate; soundings tutti tra 400 e 1600; due chiamate uguali; `AtlasSources` con `stride: 0` non scrive la frase sul passo; i segni sono solo `rock` e `wreck`; `texts.photography.atlas.eyebrow === 'Foglio di rotta · Carta n. 01'`.
- [ ] **Step 2:** FAIL; **Step 3:** implementa; testi delle fonti: `land` = "Isole inventate; tre forme riprese da Natural Earth (pubblico dominio).", `bathymetry` = "Carta e profondità inventate, non per la navigazione."; **Step 4:** PASS.
- [ ] **Step 5:** `npm run sea:build && npm run sea:check`; commit `feat(isole): foglio di rotta in mare aperto`.

### Task 3: Posizioni delle isole

**Files:**
- Modify: `custom/data/photography-layout.config.js`, `custom/photography/composition/album-layout.js`, `custom/photography/composition/AlbumComposition.jsx`, `custom/photography/photo-atlas.css`
- Test: `custom/photography/composition/album-layout.test.js`

**Interfaces:**
- Produces: `albumComposition.slots` = le 5 posizioni del computer, `albumComposition.compactSlots` = le 3 del telefono, `albumComposition.isletSlot` = (0,20; 0,88); `layoutAlbumPrints(cards, stage, rects, composition, { reservedRects, compact })` usa `compactSlots` quando `compact`.

- [ ] **Step 1: test che falliscono:** con carta libera il foglio i ha il centro esattamente sullo slot i (computer e compatto); con uno slot sotto un rettangolo riservato il foglio si sposta ma resta sulla carta (comportamento di oggi); `compact` usa `compactSlots`.
- [ ] **Step 2:** FAIL; **Step 3:** implementa; `AlbumComposition` passa `compact`. CSS: sul computer `--atlas-print-width: clamp(10rem, 15vw, 17rem)` (i fogli seguono la carta; 12rem sotto i 1023 px resta); **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(isole): gli album sulle posizioni delle isole`.

### Task 4: Isole sulla carta e rotta tra le isole

**Files:**
- Create: `custom/photography/chart/islands.js`, `custom/photography/chart/islands.test.js`, `custom/photography/chart/Islands.jsx`
- Modify: `custom/photography/chart/ChartMarks.jsx`, `custom/photography/chart/route.js`, `custom/photography/PhotoAtlas.jsx`, `custom/photography/photo-atlas.css`
- Test: `custom/photography/chart/ChartMarks.test.jsx`, `custom/photography/chart/route.test.js`, `custom/photography/PhotoAtlas.test.jsx`

**Interfaces:**
- Consumes: `islands.json` (Task 1), slot e `isletSlot` (Task 3).
- Produces: `islandPlacements(placedRects, stage, { compact }) -> { shape, rect, free }[]` (prima le isole con album nell'ordine dei fogli, poi le libere sugli slot rimasti con un foglio virtuale di larghezza `min(200, 0,36 × larghezza carta)`, più l'isoletta se `compact`); `islandOutline(shape, rect) -> { path: string, rocks: {x, y, r, cross}[], bounds: rect }` (scala `k = min(rect.width, 200)`, origine al centro del bordo superiore, parte sotto il nastro schiacciata se supererebbe `rect.height - 0,1k`; per le libere niente schiacciamento).
- Produces: `routePoints` restituisce i centri dei fogli.

- [ ] **Step 1: test che falliscono:**
  - `islandOutline` su un foglio 260 × 230 (orizzontale basso) con l'isola 2: il punto più basso ≤ 230 − 20 sotto il bordo superiore;
  - con 3 fogli sul computer: 3 isole con album e 2 libere; con 1 foglio: 1 + 4 libere, e `ChartMarks` non disegna la rotta;
  - un foglio spostato: l'isola ha l'origine sul suo bordo superiore, non sullo slot;
  - compatto: 3 isole + isoletta;
  - `routePoints` dà i centri;
  - `ChartMarks` non ha più `[data-route-circle]`; ogni tappa ha `[data-route-number]` vicino al nastro e `--draw-at` come oggi;
  - `PhotoAtlas`: un sounding dentro i `bounds` di un'isola è nascosto (le isole entrano in `labelExclusions`).
- [ ] **Step 2:** FAIL; **Step 3:** implementa; in `ChartMarks` le isole vanno prima della rotta nel gruppo dei segni; stile A in `photo-atlas.css` con i token (aloni d'acqua bassa come tratto largo sotto la costa, scogli con alone); **Step 4:** PASS (`npx vitest run custom/photography`).
- [ ] **Step 5:** commit `feat(isole): ogni album sulla sua isola, rotta tra le isole`.

### Task 5: Immagine di condivisione

**Files:**
- Modify: `custom/photography/og/ShareCard.jsx`, `custom/photography/og/share-entry.jsx`, `custom/photography/og/ShareCard.test.jsx`, `public/og/carta-nautica.jpg`, firma

- [ ] **Step 1: test che fallisce:** la carta di condivisione disegna due isole libere, ai due capi di `SHARE_ROUTE`, e nessuna etichetta di coordinate.
- [ ] **Step 2:** FAIL; **Step 3:** implementa con `Islands`/`islandOutline` (isole 1 e 4); `npm run og:build`; guarda l'immagine; **Step 4:** PASS; commit `feat(isole): anteprima di condivisione sul foglio di rotta`. L'immagine va mostrata a Davide prima dell'unione.

### Task 6: Collaudo

- [ ] Anteprime (album di prova, in evidenza) a 1440 × 900, 1280 × 720, 1024 × 768, 390 × 844, 360 × 740, zoom 200%, movimento ridotto, con 1, 3 e 5 album: nessun foglio su cartiglio, scala, rosa, "Tutte le serie"; nessuna isola sotto un foglio; nessuno scroll orizzontale; entrata che funziona. Sul telefono controlla l'aria tra isola 1 e 3; se manca, fogli più piccoli sul telefono (ruling).
- [ ] `PUBLIC_SITE_ORIGIN=https://davidetarsi.com npm run ci:build` verde; push; link PR con titolo e descrizione; schermate a Davide.
