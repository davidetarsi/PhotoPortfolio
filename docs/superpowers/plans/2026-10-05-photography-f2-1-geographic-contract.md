# F2.1 — Contratto geografico, fonte e proiezione — Implementation Plan

> **DA ALLINEARE — NON ESEGUIRE (2026-10-07).** G07 include ora batimetria reale:
> aggiungere fonte candidata T04, acquisizione/provenienza/datum/condizioni e
> controlli NoData. Il corpo sotto descrive ancora soltanto gli input costieri;
> non soddisfa la [spec aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans per l'implementatore; superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un Luna 6 implementa questo intero piano, Codex revisiona. Non creare altri agenti.

**Goal:** fissare area, fonte riproducibile e proiezione prima di cambiare la carta.
**Architecture:** config personale validata, matematica pura condivisa runtime/build,
input geografici locali e provenienza verificata. Il prodotto mantiene l'artwork F1.
**Tech Stack:** Node ≥22.12.0, JavaScript ESM, Vitest, gzip/crypto nativi Node;
`d3-geo@3.1.1` devDependency esatta proposta.
**Spec:** [Fase 2](../specs/2026-10-05-photography-geography-phase-2-design.md), §§2–5/8.
**Stato:** NON ESEGUIRE prima di approvazione spec/piani, G01/G02/G05 e T01–T03.
G01/G02 confermate il 2026-10-07 (Adriatico centrale con le Marche, costa panoramica
regionale) e G05 (carta illustrata fissa, senza zoom/pan); proposte tecniche e
approvazione complessiva restano aperte. Nessun motore cartografico interattivo.

## Global Constraints

- Solo `PhotoPortfolio`, checkout isolato `codex/personal-autonomous-prep-2026-10-05`.
- WGS84 `[longitude, latitude]`; Mercator nord in alto, nessuna rotazione/zoom/pan.
- Area G01 confermata: Adriatico centrale con le Marche. Bounds tecnici candidati
  `[11.5,42.0,16.0,45.0]`; verificarli mantenendo l'area scelta prima del RED.
- Fonte locale con URL/revisione/SHA-256/licenza; mai rete in build ordinaria.
- Nessuna modifica a `src/`, manifest R2, dashboard, rotte, Cloudflare o template.
- Nessun dato geografico degli album: G03 prevede solo composizione visiva.
  Matematica di proiezione per costa/griglia/etichette, non per le stampe; no push/merge/deploy.

## Review Focus

1. Longitudine/latitudine invertite: nessuna coordinata interpretata in silenzio.
2. Bounds invalidi/poli/antimeridiano: errore d'autore esplicito, niente NaN nel sito.
3. Resize: stesso fattore X/Y, centro coerente e nessun ritaglio del territorio.
4. Fonte mutabile o download parziale: mismatch hash blocca la generazione.
5. D3 nelle dipendenze browser o sorgente globale nel build pubblico: vietati.

### Task 1 — Config e funzioni pure condivise

**Files:** Create `custom/data/atlas-map.config.js`,
`custom/photography/geo/projection.js`, `custom/photography/geo/projection.test.js`.
**Interfaces:** `atlasMapConfig={id:'adriatic-marche',bounds:[w,s,e,n],width:1200,gridStep:0.5}`;
`createAtlasFrame(bounds,width=1200) → {bounds,width,height,westRad,northMercator,scale}`;
`projectPosition(position,frame) → {x,y}|null`;
`fitAtlasViewport({width,height},frame) → {width,height,scale,offsetX,offsetY}|null`.
Config o frame invalido lancia TypeError; punto/viewport invalido restituisce null.
Il consumer non deve usare null come `{x:0,y:0}`.

- [ ] **Step 1 — RED.** Test con import delle tre funzioni e oracle indipendente:

```js
const frame = createAtlasFrame([12,42,15,45], 1200);
expect(projectPosition([12,45], frame)).toEqual({x:0,y:0});
expect(projectPosition([15,42], frame).x).toBeCloseTo(1200, 8);
const m = lat => Math.log(Math.tan(Math.PI/4 + lat*Math.PI/360));
expect(projectPosition([13.5,43.5], frame).y)
  .toBeCloseTo((m(45)-m(43.5))*1200/(3*Math.PI/180), 8);
expect(projectPosition([43.5,13.5], frame)).toBeNull();
expect(projectPosition([NaN,43], frame)).toBeNull();
expect(() => createAtlasFrame([15,42,12,45])).toThrow();
expect(() => createAtlasFrame([12,42,15,90])).toThrow();
```

Ripetere con stringhe, array corto, infinito, confini inclusivi, latitudine ±90,
bounds zero-span, attraversamento antimeridiano e larghezza ≤0. Viewport zero/NaN
→ null; per 390×600 e 1440×600 verificare contenimento e scala uniforme.

- [ ] **Step 2 — Verificare RED.**
`npx vitest run custom/photography/geo/projection.test.js`; import assente è RED reale.
- [ ] **Step 3 — Implementare.** La matematica minima è:

```js
const rad = degrees => degrees*Math.PI/180;
const mercatorY = lat => Math.log(Math.tan(Math.PI/4 + rad(lat)/2));
// Dopo validazione: west<east, south<north, |latitude|<85, span longitude<180.
const scale = width / rad(east-west);
const height = (mercatorY(north)-mercatorY(south))*scale;
// projectPosition dopo controllo range e contenimento:
const x = (rad(lon)-rad(west))*scale;
const y = (mercatorY(north)-mercatorY(lat))*scale;
// fitAtlasViewport: un solo rapporto, non due scale indipendenti.
const viewportScale = Math.min(viewport.width/frame.width, viewport.height/frame.height);
```

I commenti precedenti definiscono i controlli da implementare, non autorizzano
formule su input non verificati. Usare frame immutabile/non mutare bounds.
Offset = metà dello spazio residuo per asse; width/height restituiti sono le misure
dello stage CSS, necessarie a F2.3 per contenere i target. Nessun import d3 in questo modulo.
- [ ] **Step 4 — GREEN.** Suite mirata e test CSS/PhotoAtlas esistenti invariati.
- [ ] **Step 5 — Checkpoint.** Commit `feat: define local atlas projection contract`.

### Task 2 — Input verificati e acquisizione esplicita

**Files:** Create `scripts/maps/fetch-source.js`, `scripts/maps/source-provenance.js`,
`scripts/maps/source-provenance.test.js`, `scripts/maps/data/ne_10m_land.geojson.gz`,
`scripts/maps/data/ne_10m_coastline.geojson.gz`, `scripts/maps/data/source.json`,
`docs/design/geography/source.md`; Modify `package.json`, `package-lock.json`.
**Interfaces:** `verifySource(bytes,expectedSha256) → void` lancia su mismatch;
`readVerifiedGeoJson(file,sha256) → Promise<FeatureCollection>` decomprime e verifica
hash del GeoJSON originale prima del parse. `source.json` descrive entrambi gli
input con file, dataset, upstreamUrl, revision, sha256, licenseUrl, acquiredAt.
`acquiredAt` riguarda il download registrato, non viene aggiornato nelle build.

- [ ] **Step 1 — RED.** Fixture byte locali: hash esatto accettato, byte cambiato,
gzip troncato, JSON invalido, non FeatureCollection e coordinate non finite rifiutati.

```js
const bytes = Buffer.from('{"type":"FeatureCollection","features":[]}');
const hash = createHash('sha256').update(bytes).digest('hex');
expect(() => verifySource(bytes, hash)).not.toThrow();
expect(() => verifySource(Buffer.concat([bytes,Buffer.from('x')]),hash)).toThrow();
```

- [ ] **Step 2 — Verificare RED.**
`npx vitest run scripts/maps/source-provenance.test.js`.
- [ ] **Step 3 — Implementare.** Acquisire i due GeoJSON da
`nvkelso/natural-earth-vector/geojson/` con fetch esplicito: risolvere una revisione
commit immutabile, poi usare URL raw con quel SHA per entrambi i file. Controllare
HTTP ok, massimo 50 MiB decompressi per input e JSON prima di scrivere. Non usare
master come URL permanente in provenance; non inventare hash/versione. Gzip locale
con Node zlib, nomi fissi, nessun download durante import o prebuild. Il comando
non sovrascrive input già presenti senza `--replace` esplicito e preserva entrambi
gli input precedenti se uno dei nuovi fallisce. Testare con rete mockata, non rete live.

```json
{ "atlas:source": "node scripts/maps/fetch-source.js" }
```

Installare solo `npm install --save-dev --save-exact d3-geo@3.1.1` dopo conferma
T02; lockfile da npm, non editato a mano. Documentare licenza, due revisioni dataset,
limiti di generalizzazione e verifica visiva prevista in F2.2. Nessun global source
copiato in `public/`; nessun import dai componenti verso `scripts/maps/data`.
- [ ] **Step 4 — GREEN.** Test projection/provenance, `npm test`, `npm run build`,
`git diff --check`. Ispezionare output dist: niente input GeoJSON o d3-geo nel bundle.
Fonte non disponibile/inadeguata o licenza incerta → STOP con evidenza.
- [ ] **Step 5 — Report/commit.** `build: vendor verified atlas geography sources`.
Registrare revisione/hash reali, versione d3 installata e test; coordinatore verifica
provenienza e contratto prima di F2.2. I budget non sono ancora certificati.
