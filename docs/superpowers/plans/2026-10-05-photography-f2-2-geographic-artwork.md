# F2.2 — Costa, isobate e fasce reali nello stage condiviso — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans per l'implementatore, superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un Luna 6 per l'intero piano, poi review Codex; nessun agente aggiuntivo.

**Goal:** sostituire costa/fondali inventati con geometria locale verificabile e preparare lo stage della composizione.
**Architecture:** generazione offline separata per costa, bathymetry e griglia; JSON di path sicuri, trasformazione geografica unica. HTML non scalato; aree di cartiglio/controlli riservate al successivo F2.3.
**Tech Stack:** Node ESM, d3-geo/d3-contour solo pipeline autore; React/CSS/Vitest e ResizeObserver esistenti.
**Spec:** [Fase 2 aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md), §§3–4/6–8.
**Stato:** IMPLEMENTATO / REVIEW CODEX APPROVED 2026-10-07, checkpoint ead0ec0; evidenza e limiti nell'indice F2. Il primo viewport landscape resta responsabilità F2.3.

## Global Constraints

- Input/frame/provenienza F2.1; nessuna acquisizione di rete durante rigenerazione o build.
- Costa, isobate, fasce, coordinate nello stesso Mercator; territorio intero, scala uniforme.
- Niente pin, route tra album, fondali inventati, fari/boe o claim nautici.
- Geometria totale incluse maschere ≤150 KiB gzip; precisione path 3 decimali, semplificazione dichiarata.
- Le stampe sono CSS indipendente, mai associate a coordinate o scalate col SVG.
- Nessun input raster globale nel dist, innerHTML di SVG remoto o import d3 runtime.
- Nessuna modifica a rotte, Worker, manifest R2, dashboard o template generale; niente push/deploy.

## Review Focus

1. Winding/fori/isole: terra e mare non invertiti, niente seam di ritaglio trattato come costa.
2. NoData/zero/terra: nessuna falsa isobata lungo buchi, costa o bordo del raster.
3. Soglie fuori range: nessuna curva/label inventata o colore non coerente con l'isobata.
4. Resize/font/stage zero: nessun NaN, deformazione o observer rimasto attivo.
5. Mismatch coast/raster o geometria troppo pesante: STOP, non correzioni manuali invisibili.

### Task 1 — Layer batimetrici e generatore deterministico

**Files:** Create `scripts/maps/build-bathymetry.js`, `build-bathymetry.test.js`, `build-atlas.js`, `build-atlas.test.js`, `custom/photography/geo/generated/atlas-geometry.json`; Modify package.json e `docs/design/geography/source.md`.
**Interfaces:**
- `buildBathymetryLayers({grid,frame,thresholds}) → {isobates,depthBands,validWaterPaths,depthLabels}`.
- isobates `{depth,paths:string[]}`, depthBands `{minDepth,paths:string[]}`, labels `{depth,x,y,text}`, validWaterPaths string[].
- `buildAtlasGeometry({land,coastline,bathymetry,config,provenance}) → geometry`.
- geometry `{schemaVersion:1,frame,landPaths,coastPaths,gridPaths,gridLabels,isobates,depthBands,validWaterPaths,depthLabels,attribution,sourceHashes}`.
- `atlas:build` scrive output locale; `atlas:check` rigenera in memoria/confronta byte, non scrive.

- [ ] **RED:** test con piano batimetrico sintetico noto, non due rendering dello stesso path.

```js
import { expect, it } from 'vitest';
import { createAtlasFrame } from '../../custom/photography/geo/projection.js';
import { buildBathymetryLayers } from './build-bathymetry.js';
it('deriva soglie soltanto dove esistono dati', () => {
  const grid = {columns:3,rows:3,longitudes:[12,13,14],latitudes:[44,43,42],
    elevation:[-10,-30,-50,-10,-30,-50,-10,-30,-50],datum:'LAT',units:'m'};
  const out = buildBathymetryLayers({grid,frame:createAtlasFrame([12,42,14,44]),thresholds:[20,40,100]});
  expect(out.isobates.map(x=>x.depth)).toEqual([20,40]);
  expect(out.depthBands.every(x=>[20,40].includes(x.minDepth))).toBe(true);
  expect(JSON.stringify(out)).not.toMatch(/NaN|Infinity/);
});
```

Aggiungere test numerico della soglia 20 a longitude12.5, conversione cell-center corretta, latitudine north→south, null centrale, cella terrestre, raster costante e halo. Nessuna linea di soglia nel campo costante, nessun collegamento attraverso NoData. Fixture Polygon con buco/MultiPolygon, coastline attraversante bbox senza chiusura artificiale, soglie duplicate/negative/non finite rifiutate.
- [ ] **Verificare RED:** `npx vitest run scripts/maps/build-bathymetry.test.js scripts/maps/build-atlas.test.js`.
- [ ] **Implementare contour:** usare d3-contour sul depth positivo, conservando separatamente validità della griglia. Il centro campione corrisponde a `[i+.5,j+.5]`; conversione prima in WGS84, poi nel frame unico.

```js
import { contours } from 'd3-contour';
const values = grid.elevation.map(e => e === null || e >= 0 ? NaN : -e);
const polygons = contours().size([grid.columns,grid.rows]).thresholds(thresholds)(values);
const lon = x => grid.longitudes[0]+(x-.5)*(grid.longitudes[1]-grid.longitudes[0]);
const lat = y => grid.latitudes[0]+(y-.5)*(grid.latitudes[1]-grid.latitudes[0]);
```

Questi poligoni includono chiusure del dominio: **non strokarli interamente come isobate**.
Per ogni segmento candidato conservare solo intersezioni di soglia dentro celle con
quattro campioni marini validi e valori che attraversano la soglia. Spezzare alle
celle invalide/bordo; non chiudere le polilinee spezzate. Test indipendente sul piano
conferma longitude attesa e nessuna linea periferica. L'halo serve solo alla
generazione, output ritagliato al bbox. Fasce come riempimenti sovrapposti ordinati
per minDepth con stessa tabella colori/soglie, non contorni strokkati.
Generare footprint delle sole celle con quattro vertici validi; maschera mare
combina footprint e esclusione land. Applicarla a fasce/isobate nel medesimo frame:
terra disegnata sopra da sola non è prova sufficiente di assenza di fondali su terra.

- [ ] **Implementare coast/grid:** normalizzare winding RFC/D3 per ruolo degli anelli, non reverse indiscriminato; land fill senza stroke, coast separata. Griglia ogni .5°, label effettive ai margini, poche label depth su segmenti sufficientemente lunghi. Usare clipping geografico, non null→0 per punti halo.

```js
import { geoMercator, geoPath } from 'd3-geo';
const projection = geoMercator().scale(frame.scale).translate([
  -frame.westRad*frame.scale,frame.northMercator*frame.scale,
]).clipExtent([[0,0],[frame.width,frame.height]]);
const path = geoPath(projection).digits(3);
```

Semplificazione deterministica in coordinate proiettate con deviazione massima
.5 unità SVG, preservando segmenti/maschera/buchi; ridurre label/curve molto corte
senza sostituirle a mano. Se il budget non basta o coast/modello non si allineano
in modo credibile, STOP con campioni e screenshot, nessun cambio fonte/area autonomo.
Attribution include datum, modello interpolato/non per navigazione, stride/hash.

```json
{ "atlas:build":"node scripts/maps/build-atlas.js", "atlas:check":"node scripts/maps/build-atlas.js --check" }
```

Aggiungere atlas:check al prebuild preservando content:build; mai atlas:source.
Output ordinato stabile, nessuna data corrente; test mutazione/hash fail-fast.
- [ ] **GREEN:** suite mirata, due atlas:build offline byte identiche, atlas:check, gzip totale ≤150 KiB.
- [ ] **Checkpoint:** `feat: generate real coastline and bathymetry atlas layers`.

### Task 2 — Stage React condiviso

**Files:** Create `custom/photography/geo/AtlasStage.jsx`, `AtlasStage.test.jsx`, `useAtlasViewport.js`, `useAtlasViewport.test.jsx`; Modify `custom/photography/AtlasArtwork.jsx`, `PhotoAtlas.jsx`, `photo-atlas.css` e relativi test.
**Interfaces:** `AtlasStage({geometry,renderSeries,labelExclusions=[]})` espone `[data-atlas-stage]` con classe `photo-atlas__chart-stage`, chiama `renderSeries({width,height})`; `useAtlasViewport(ref,frame)` produce fit|null; `AtlasArtwork({geometry,viewport,labelExclusions=[]})` monta path e gruppo geografico unico. labelExclusions sono rettangoli CSS nello stage, non coordinate WGS84.
Chart conserva composizione utilizzabile F1 in questo checkpoint; F2.3 completa altezza iniziale/catalogo e rimuove i comportamenti album superati.

- [ ] **RED:** ResizeObserver mockato 390×600→1440×600→zero→ripristino, document.fonts, cleanup; nessun SVG NaN, nessun marker/route inventato, bussola rimane.

```jsx
expect(el.querySelector('.photo-atlas__route')).toBeNull();
expect(el.querySelector('.photo-atlas__pin')).toBeNull();
expect(el.querySelector('[data-atlas-stage]')).not.toBeNull();
expect(el.textContent).toContain('non per navigazione');
```

Usare helper render/act già presenti in PhotoAtlas.test.jsx; aggiungere test maschera condivisa e ID SVG unici se due preview montate.
- [ ] **Verificare RED:** `npx vitest run custom/photography/geo custom/photography/PhotoAtlas.test.jsx`.
- [ ] **Implementare:** SVG nel rettangolo CSS misurato, `translate(offsetX offsetY) scale(scale)` condiviso da land/coast/bath/grid/labels. Nessuna seconda scala implicita. Maschere con ID React univoci e coordinate userSpaceOnUse. SVG decorativo aria-hidden, nota/attribution HTML consultabili via tastiera e touch, testi mai innerHTML remoto.
UI e stampe fuori dalla trasformazione; hook scollega observer/listener, zero-size non crea NaN.
Le depth label che collidono con UI/stampe vanno omesse, non spostate su fondali diversi:
misurare label SVG con getBBox dopo font settled, trasformare bounding rect nel
medesimo stage CSS e confrontarlo con labelExclusions. Test collisione e resize;
nessun riposizionamento del dato. In F2.3 le esclusioni includono reservedRects e placed.
F2.3 consumer misura i rettangoli riservati di cartiglio/controlli sullo stesso stage CSS.
- [ ] **GREEN/browser:** suite mirata, build/diff check; 390×844,1440×900,844×390 con territorio intero e comandi leggibili. Confrontare coast/land/modello congelati, registrare mismatch e limiti senza claim portuali.
- [ ] **Report/commit:** `feat: render geographic atlas with a shared viewport`; screenshot ignorati, versioni/hash/output/budget reali. Review Codex prima di F2.3.

## Riferimento per contour

[D3 contour](https://d3js.org/d3-contour/contour), consultato il 2026-10-07:
output planare a centri di cella, poligoni delle aree sopra soglia; non isobate
pronte da strokkare con bordi/NoData. Nessun pacchetto è stato installato in questa fase documentale.
