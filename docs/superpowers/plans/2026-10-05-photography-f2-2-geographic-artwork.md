# F2.2 — Costa reale, griglia e stage responsive — Implementation Plan

> **DA ALLINEARE — NON ESEGUIRE (2026-10-07).** G07 aggiunge isobate e fasce reali:
> generazione offline, segno/unità/datum/NoData, maschera mare, coerenza soglie/costa
> e budget da definire. Il corpo sotto non copre ancora la
> [spec aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans per l'implementatore; superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un Luna 6 per piano, poi review Codex. Non creare altri agenti.

**Goal:** sostituire l'artwork inventato con carta locale derivata da dati geografici.
**Architecture:** generatore offline per land/coast/grid, output JSON con path;
stage React con un'unica trasformazione viewport per il solo artwork; F2.3 usa
le misure CSS dello stage per la composizione visiva, non la proiezione geografica.
**Tech Stack:** React/CSS/Vitest, Node ESM, d3-geo solo nella pipeline autore.
**Spec:** [Fase 2](../specs/2026-10-05-photography-geography-phase-2-design.md), §§3–4/6–8.
**Stato:** NON ESEGUIRE prima di F2.1 APPROVED e decisione G07.

## Global Constraints

- Consuma config/frame e input bloccati F2.1; non cambia area/fonte senza consenso.
- Background edge-to-edge; territorio approvato intero, scala uniforme, nord in alto.
- Nessuna profondità/rotta/pin decorativo presentato come dato; nessun servizio remoto.
- Nessun d3 nel browser; nessun SVG esterno montato come markup.
- Rotte, template, R2/dashboard e primitive modali restano invariati.

## Review Focus

1. Land con buchi/anelli invertiti: mare non riempito e isole non cancellate.
2. Ritaglio: niente bordo/seam land disegnato come linea costiera.
3. Portrait/landscape: perdita del territorio o scale X/Y diverse vietate.
4. Font/resize/container zero: niente geometria NaN o observer non smontati.
5. Dati corrotti o budget superato: fail-fast, non costa disegnata a mano come fallback.

### Task 1 — Geometria generata riproducibile

**Files:** Create `scripts/maps/build-atlas.js`, `scripts/maps/build-atlas.test.js`,
`custom/photography/geo/generated/atlas-geometry.json`; Modify `package.json`,
`docs/design/geography/source.md`.
**Interfaces:** `buildAtlasGeometry({land,coastline,config,provenance}) → geometry`;
`geometry={frame,landPaths,coastPaths,gridPaths,gridLabels,attribution,sourceHashes}`.
Ogni path è stringa di coordinate, le etichette `{position:[lon,lat],text}`.
`npm run atlas:build` rigenera da input locali; `npm run atlas:check` confronta
l'output in memoria con il committato ed esce nonzero se diverso, senza scrivere.

- [ ] **Step 1 — RED.** Testare Polygon rettangolare con buco, MultiPolygon con due
isole, LineString costa e punto di griglia noto. Due build producono gli stessi byte:

```js
const a = buildAtlasGeometry({land,coastline,config,provenance});
const b = buildAtlasGeometry({land,coastline,config,provenance});
expect(JSON.stringify(a)).toBe(JSON.stringify(b));
expect(a.frame).toEqual(createAtlasFrame(config.bounds,config.width));
expect(a.landPaths.length).toBeGreaterThan(0);
expect(a.coastPaths.length).toBeGreaterThan(0);
expect(a.landPaths.join('')).not.toMatch(/NaN|Infinity/);
```

Fixture con costa attraversante il limite deve essere clipped, non chiusa con un
segmento lungo il bordo. Winding RFC e D3 normalizzati danno stessa terra/mare;
verificare anelli/fori per ruolo e geoArea, non reverse indiscriminato. GeoJSON
invalido/mismatch input/frame senza area → throw. Verificare griglia su meridiani
e paralleli esatti con formule projection; no etichette inventate.
- [ ] **Step 2 — Verificare RED.** `npx vitest run scripts/maps/build-atlas.test.js`.
- [ ] **Step 3 — Implementare.** Creare geoMercator con scala/traslazione equivalenti
a F2.1, clipExtent `[0,0]–[width,height]`, geoPath con output a 3 decimali.

```js
const projection = geoMercator().scale(frame.scale).translate([
  -frame.westRad*frame.scale, frame.northMercator*frame.scale,
]).clipExtent([[0,0],[frame.width,frame.height]]);
const path = geoPath(projection).digits(3);
```

Normalizzare geometrie sorgenti con test dei fori; land fill senza stroke,
coastPaths separati senza chiusure artificiali. Griglia ogni 0.5° se G07 approvata,
etichette sobrie evitando duplicati sui bordi; metadata da provenance senza Date.now.
Misurare gzip output con Node zlib: budget geometry totale 150 KiB. Nessuna
semplificazione che aggiusta costa/punti manualmente per farli sembrare allineati.

```json
{ "atlas:build":"node scripts/maps/build-atlas.js", "atlas:check":"node scripts/maps/build-atlas.js --check" }
```

Build ordinaria usa output committato; aggiungere atlas:check al flusso prebuild
dopo content:build, senza rete. Se manca output/input o differisce, messaggio con
`npm run atlas:build` e uscita nonzero. Documentare aggiornamento solo esplicito.
- [ ] **Step 4 — GREEN.** Test mirati, `npm run atlas:build`, `npm run atlas:check`;
seconda rigenerazione senza diff. Hash/byte e layer land/coast registrati.
- [ ] **Step 5 — Checkpoint.** `feat: generate reproducible adriatic atlas geometry`.

### Task 2 — Stage reale senza nuove posizioni degli album

**Files:** Create `custom/photography/geo/AtlasStage.jsx`, `AtlasStage.test.jsx`,
`useAtlasViewport.js`, `useAtlasViewport.test.jsx`; Modify `AtlasArtwork.jsx`,
`PhotoAtlas.jsx`, `photo-atlas.css`, relativi test e `docs/design/r3/preview.jsx`.
**Interfaces:** `AtlasStage({frame,geometry,renderSeries})` crea stage con ref e
chiama `renderSeries({width,height})` per il layout compositivo; misura nulla/zero
gestita dal fallback flow F2.3. `useAtlasViewport(ref,frame)`
produce viewport fit F2.1, cleanup ResizeObserver/document.fonts listener.
`AtlasArtwork({geometry,viewport})` usa offset/scale soltanto per costa/griglia/etichette.

- [ ] **Step 1 — RED.** Mock controllato ResizeObserver: 390×600 → 1440×600;
attendere effetti, verificare offset/scale geografici condivisi, zero-size → nessun NaN,
unmount → disconnect. Test componente rimuove pin/route/contour inventati e conserva
CompassArtwork. Menu/cartiglio/serie/loading/errore restano usabili.

```jsx
expect(el.querySelector('.photo-atlas__route')).toBeNull();
expect(el.querySelector('.photo-atlas__pin')).toBeNull();
expect(el.querySelector('[data-atlas-stage]')).not.toBeNull();
expect(el.textContent).toContain('non per navigazione');
```

- [ ] **Step 2 — Verificare RED.**
`npx vitest run custom/photography/geo custom/photography/PhotoAtlas.test.jsx`.
- [ ] **Step 3 — Implementare.** Cartiglio/stage/controlli in flusso, fondo carta
intero. `AtlasArtwork` monta path React dal JSON e un gruppo con
`translate(offsetX offsetY) scale(scale)`, SVG viewport width/height reali senza
ulteriore preserveAspectRatio implicita. UI/stampe HTML non scalate col gruppo.
Etichette decorative SVG con attributi sicuri; nota/attribuzione HTML raggiungibili.
Stampe attuali in zona non geografica «Serie da esplorare» fino a F2.3; non collegate
a costa o coordinate. Identificare `[data-atlas-stage]` per QA reale.
Aggiornare solo aspettative CSS non più valide, non eliminare i casi F1.
- [ ] **Step 4 — GREEN/browser.** Test mirati, build e diff check. Aprire pagina
reale a 390×844, 1440×900 e 844×390, controllare territorio intero e cartiglio/Menu
leggibili; confronto visivo coastline/land nell'area con la fonte, senza claim
precisione portuale. Registrare screenshot e possibile fonte insufficiente.
- [ ] **Step 5 — Commit/report.** `feat: render geographic atlas with a shared viewport`;
review Codex su projection/path/viewport. Nessuna localizzazione album già dichiarata.
