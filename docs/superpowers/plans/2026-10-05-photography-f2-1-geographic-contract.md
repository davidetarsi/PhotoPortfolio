# F2.1 — Fonti costiere e batimetriche, provenienza e proiezione — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans per l'implementatore, superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un solo Luna 6 per l'intero piano; review finale Codex, nessun agente aggiuntivo.

**Goal:** preparare input locali verificati e il frame condiviso della carta, senza cambiare ancora il prodotto.
**Architecture:** proiezione pura runtime/build, acquisizione esplicita costiera e raster batimetrico normalizzato offline. Input e metadati congelati fuori dal sito pubblico; nessun dato geografico degli album.
**Tech Stack:** Node ≥22.12.0, ESM, Vitest, gzip/crypto nativi; proposte devDependency esatte `d3-geo@3.1.1` e `d3-contour@4.0.2`, mai import runtime.
**Spec:** [Fase 2 aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md), §§2–5/8.
**Stato:** APPROVATO PER ESECUZIONE LOCALE 2026-10-07 da Davide, incluse T01–T04; implementazione avviata con Luna 6, review Codex ancora da svolgere.

## Global Constraints

- Solo PhotoPortfolio nel checkout isolato; niente push/merge/deploy, Cloudflare, secret o storage.
- G01/G02: Adriatico centrale/Marche, panorama regionale. Bounds candidati `[11.5,42,16,45]`; non cambiare territorio senza decisione.
- WGS84 `[longitude,latitude]`, Mercator nord in alto, scala uniforme; niente zoom/pan cartografico.
- G07: isobate/fasce da modello reale, non scandagli certificati; elevation negativa sotto LAT. Fari/boe e pin decorativi esclusi.
- Mai inventare revisioni/hash/licenze: fonte inadeguata o condizioni ambigue → STOP.
- Nessuna geolocalizzazione degli album; nessuna rete in build ordinaria, né input globali in public/dist.
- Acquisizione esplicita di sole fonti pubbliche, dopo autorizzazione; questa stesura non scarica dati.
- Ogni input ≤50 MiB decompressi; griglia regionale ≤250.000 campioni, risoluzione/decimazione dichiarate.

## Review Focus

1. Assi invertiti, punti fuori area e bounds invalidi: rifiuto deterministico.
2. CSV con unità sbagliate, NaN, duplicati o griglia incompleta: nessun fondale inventato.
3. Download parziale o sostituzione fallita: conservare tutti gli input precedenti.
4. Metadati dinamici: snapshot congelato, nessun timestamp aggiunto in rigenerazione.
5. Dipendenze di generazione o raster importati dal browser: vietato.

### Task 1 — Frame geografico puro

**Files:** Create `custom/data/atlas-map.config.js`, `custom/photography/geo/projection.js`, `projection.test.js` nella stessa cartella.
**Interfaces:**
- `atlasMapConfig={id:'adriatic-marche',bounds:[11.5,42,16,45],width:1200,gridStep:.5,depthThresholds:[20,50,100,200]}`.
- `createAtlasFrame(bounds,width=1200) → {bounds,width,height,westRad,northMercator,scale}`.
- `projectPosition([lon,lat],frame) → {x,y}|null`.
- `fitAtlasViewport({width,height},frame) → {width,height,scale,offsetX,offsetY}|null`.
Frame/config invalidi → TypeError; punto/viewport invalido → null; mai mutare input.
Soglie candidate positive crescenti in metri: F2.2 verifica quali esistono nel campione; non genera curve per soglie assenti.

- [ ] **RED:** creare test con oracle indipendente.

```js
import { expect, it } from 'vitest';
import { createAtlasFrame, projectPosition, fitAtlasViewport } from './projection.js';
it('mantiene Mercator e la scala uniforme', () => {
  const f = createAtlasFrame([12,42,15,45],1200);
  const m = lat => Math.log(Math.tan(Math.PI/4 + lat*Math.PI/360));
  expect(projectPosition([12,45],f)).toEqual({x:0,y:0});
  expect(projectPosition([13.5,43.5],f).y)
    .toBeCloseTo((m(45)-m(43.5))*1200/(3*Math.PI/180),8);
  expect(projectPosition([43.5,13.5],f)).toBeNull();
  const v = fitAtlasViewport({width:390,height:600},f);
  expect(v.scale).toBe(Math.min(390/f.width,600/f.height));
  expect(v.offsetX).toBeCloseTo((390-f.width*v.scale)/2);
  expect(() => createAtlasFrame([15,42,12,45])).toThrow();
});
```

Aggiungere array corti, stringhe/NaN/infinito, confini inclusivi, poli ≥85°, antimeridiano/span≥180°, zero-span, width≤0 e viewport zero.
- [ ] **Verificare RED:** `npx vitest run custom/photography/geo/projection.test.js`.
- [ ] **Implementare:** validare prima di applicare queste formule; frame immutabile.

```js
const rad = x => x*Math.PI/180;
const mercator = lat => Math.log(Math.tan(Math.PI/4+rad(lat)/2));
const scale = width/rad(east-west);
const height = (mercator(north)-mercator(south))*scale;
const x = (rad(lon)-rad(west))*scale;
const y = (mercator(north)-mercator(lat))*scale;
```

- [ ] **GREEN:** stessa suite, nessun d3 importato nel modulo runtime.
- [ ] **Checkpoint:** commit `feat: define shared atlas projection contract` con config/modulo/test.

### Task 2 — Acquisizione e normalizzazione verificabili

**Files:** Create `scripts/maps/fetch-source.js`, `source-provenance.js`, `source-provenance.test.js`, `bathymetry-source.js`, `bathymetry-source.test.js`; dati `scripts/maps/data/ne_10m_land.geojson.gz`, `ne_10m_coastline.geojson.gz`, `emodnet-dtm-2024.csv.gz`, `bathymetry-grid.json.gz`, `emodnet-metadata.json`, `source.json`; Create `docs/design/geography/source.md`, `authoring.md`; Modify package.json/package-lock.json.
**Interfaces:**
- `verifySource(bytes,sha256) → void`, throw su mismatch.
- `readVerifiedGeoJson(file,sha256) → Promise<FeatureCollection>`, hash sui byte decompressi.
- `parseBathymetryCsv(csv,{datum:'LAT',units:'m'}) → grid`.
- `grid={columns,rows,longitudes,latitudes,elevation,datum:'LAT',units:'m'}`: longitude crescente, latitude decrescente, elevation row-major; finite number oppure null, mai NaN serializzato.
- `readVerifiedBathymetry(file,sha256) → Promise<grid>`, validate dimensioni/assi/numero campioni.
- `source.json`: per ogni input file, dataset/versione, URL effettivo, revision quando disponibile, hash decompressi, licenseUrl/attribution, acquiredAt congelato; per raster anche stride, risoluzione effettiva, datum/units e hash CSV/metadata/normalizzato.

- [ ] **RED:** test byte cambiati, gzip troncato, JSON non FeatureCollection, coordinate non finite e fetch mockato con uno dei download falliti. Test CSV:

```js
import { expect, it } from 'vitest';
import { parseBathymetryCsv } from './bathymetry-source.js';
it('conserva segno e NoData, senza scambiare gli assi', () => {
  const csv = 'latitude,longitude,elevation\ndegrees_north,degrees_east,m\n42,12,-10\n42,13,NaN\n43,12,-50\n43,13,5\n';
  const g = parseBathymetryCsv(csv,{datum:'LAT',units:'m'});
  expect(g.longitudes).toEqual([12,13]);
  expect(g.latitudes).toEqual([43,42]);
  expect(g.elevation).toEqual([-50,5,-10,null]);
});
```

Ulteriori casi: righe disordinate, cella duplicata/mancante, unità cm o datum sconosciuto, passo irregolare, output >250.000 campioni, 0/positivo conservati come non-mare.
- [ ] **Verificare RED:** `npx vitest run scripts/maps/source-provenance.test.js scripts/maps/bathymetry-source.test.js`.
- [ ] **Implementare costiere:** Natural Earth land/coastline da una revisione commit immutabile di nvkelso/natural-earth-vector, dataset distinti registrati. HTTP ok, limite streaming/decompressione e validazione prima di scrittura; no URL master congelato. Stage temporaneo, sostituzione transazionale con rollback; senza `--replace` rifiutare input esistenti.
- [ ] **Implementare batimetria:** ERDDAP DTM 2024, variabile elevation in CSV; snapshot dei metadati ufficiali e condizioni del prodotto. Generare richiesta con start/stop nell'ordine degli assi sorgenti; un passo di halo campionato per lato consente curve al limite, senza scaricare il raster globale. Stride iniziale 8; aumentarlo solo quanto serve al limite 250.000, registrando query e risoluzione, senza spacciarla per risoluzione originale. Query candidata, da verificare contro metadata prima del fetch:

```js
const query = 'elevation[(42):8:(45)][(11.5):8:(16)]';
const url = new URL('https://erddap.emodnet.eu/erddap/griddap/bathymetry_dtm_2024.csv');
url.search = query; // il comando effettivo aggiunge l'halo verificato sugli assi.
const depthAt = elevation => elevation === null || elevation >= 0 ? null : -elevation;
```

Il parser legge header/unità, non assume colonne per indice. NoData resta null; non interpola i buchi. Verificare condizioni/attribuzione EMODnet per questo artefatto, non licenze di singoli survey sottostanti. Snapshot originale può contenere history dinamica: conservarlo/hasharlo una volta; mai rigenerarlo in build.

- [ ] **Installare solo dopo approvazione T02:** `npm install --save-dev --save-exact d3-geo@3.1.1 d3-contour@4.0.2`; confermare disponibilità, versioni/ISC e lockfile, non modificarlo manualmente.

```json
{ "atlas:source": "node scripts/maps/fetch-source.js" }
```

`npm run atlas:source` è l'unico download esplicito; normale build/import non lo chiamano.
- [ ] **GREEN:** test projection/provenance/raster, `npm test`, `npm run build`, `git diff --check`. Verificare nessun raster/GeoJSON/metadata sorgente o d3 nel dist. F2.1 non certifica ancora budget geometria/resa.
- [ ] **Report/commit:** `build: vendor verified coast and bathymetry inputs`; riportare dimensioni/hash/versioni/risoluzione/datum reali e limiti. Codex rivede contratti e provenienza prima di F2.2.

## Fonti tecniche consultate il 2026-10-07

- [ERDDAP DTM 2024 e attributi](https://erddap.emodnet.eu/erddap/griddap/bathymetry_dtm_2024.html): elevation, assi, LAT, NaN e limite non per navigazione.
- [EMODnet Bathymetry](https://emodnet.ec.europa.eu/en/bathymetry): provenienza e condizioni del prodotto.
- [d3-geo package](https://github.com/d3/d3-geo/blob/main/package.json) e [d3-contour package](https://github.com/d3/d3-contour/blob/main/package.json): versioni candidate, non installazioni eseguite.
