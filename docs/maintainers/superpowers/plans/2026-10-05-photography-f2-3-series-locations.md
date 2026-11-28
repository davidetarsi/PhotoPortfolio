# F2.3 — Coordinate opzionali, serie e collisioni — Implementation Plan

> **SUPERATO — NON ESEGUIRE (2026-10-07).** Davide ha scelto posizioni degli album
> puramente visive, senza legame geografico. Conservato soltanto come storico:
> coordinate, sidecar geografico, pin e gruppi sotto descritti non sono più requisiti.
> Il piano attivo è [F2.3 composizione editoriale](2026-10-07-photography-f2-3-editorial-composition.md).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans per l'implementatore; superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un Luna 6 per tutto il piano, poi review Codex. Non creare altri agenti.

**Goal:** collegare serie e carta senza inventare luoghi o nascondere album.
**Architecture:** sidecar personale per slug, join puro dopo albumsToCards,
layout puro dei target e layer HTML nello stesso viewport dell'SVG. Stato overlay
unico esistente ampliato per elenco di gruppo; nessun nuovo provider/API globale.
**Tech Stack:** React, JavaScript ESM, CSS, Vitest, ResizeObserver.
**Spec:** [Fase 2](../specs/2026-10-05-photography-geography-phase-2-design.md), §§5–8.
**Stato:** NON ESEGUIRE prima di F2.2 APPROVED, G03 e G08 confermate.

## Global Constraints

- Sidecar pubblico opzionale, inizialmente vuoto; nessuna coordinata reale dedotta.
- `precision:'representative'`, WGS84 `[longitude,latitude]`, label ≤120 caratteri.
- API/seed/manifest/dashboard non cambiano; custom importa src soltanto via API pubblica.
- Tutti gli album restano nell'elenco originale, con CTA `/${slug}` e Next invariati.
- Target 44×44 CSS px, gap 8px e focus margin 4px; no collisione con controlli.
- Gruppi non dichiarati luoghi esatti; costa e punti non spostati per estetica.
- Nessun storage/history/router/deploy o nuova dipendenza runtime.

## Review Focus

1. Album senza punto, multi-località o fuori area: resta apribile, senza pin finto.
2. Slug duplicati/orfani e dati invalidi: no scelta arbitraria o album fantasma.
3. Punti identici/vicini e bordo: ogni serie raggiungibile, target non sovrapposti.
4. Resize/font/album aggiornato: layout ricalcolato, sheet/focus conservati validi.
5. Fixture geografica non diventa una coordinata pubblicata nel sidecar reale.

### Task 1 — Sidecar e join puro

**Files:** Create `custom/data/photography-locations.config.js`,
`custom/photography/geo/series-locations.js`, `series-locations.test.js`,
`scripts/maps/check-locations.js`, `scripts/maps/check-locations.test.js`;
Modify `custom/photography/entry.jsx`, `entry.test.jsx`, `package.json`,
`docs/design/geography/authoring.md` (Create).
**Interfaces:** export `photographyLocations=[]`;
`resolveAtlasLocations(cards,locations,frame) → {located,unlocated,issues}` come spec §5.
`PhotoAtlas` riceve nuova prop opzionale `locations=[]`, non card API mutate.
`npm run atlas:locations:check` valida sidecar con seed, rifiuta record invalidi/
duplicati e segnala orfani (il seed non dimostra il catalogo R2 live).

- [ ] **Step 1 — RED.** Usare fixture sintetiche, immutabili, non seed reale:

```js
const cards = [{slug:'qa-one',title:'Uno'}, {slug:'qa-two',title:'Due'}];
const locations = [{slug:'qa-one',position:[13,43],label:'Area QA',precision:'representative'}];
const frame = createAtlasFrame([12,42,15,45]);
const result = resolveAtlasLocations(cards,locations,frame);
expect(result.located.map(x=>x.card.slug)).toEqual(['qa-one']);
expect(result.unlocated).toEqual([{card:cards[1],reason:'missing'}]);
expect(result.located[0].anchor).toEqual(projectPosition([13,43],frame));
expect(cards[0]).not.toHaveProperty('position');
```

Coprire coord finite/range,
lat/lon scambiate (fuori bounds), null/stringa/NaN, label vuota/lunga, precision diversa,
duplicati entrambi invalidati, orfano non montato, fuori area classificato outside,
input non array gestito senza perdere cards. Record non valido produce issue e
unlocated invalid; nessun contenuto geo corrotto diventa errore albums.
Entry mantiene cleanup/slow/errore; mock sidecar con due slug QA prova il passaggio.
- [ ] **Step 2 — Verificare RED.**
`npx vitest run custom/photography/geo/series-locations.test.js custom/photography/entry.test.jsx scripts/maps/check-locations.test.js`.
- [ ] **Step 3 — Implementare.** Map dei record geografici validati, duplicati
invalidati prima del join, iterazione cards in ordine originale. Entry importa
solo sidecar locale; PhotoAtlas fa il join in funzione dei cards correnti/frame.
Config pubblica resta `[]`; niente arricchimento EXIF o modifiche al provider.

```jsx
// Stessa prop anche al primo render; non attendere geodata dalla rete.
root.render(<PhotoAtlas site={siteConfig} cards={[]} loading locations={photographyLocations} />);
// Anche il render finale e quello d'errore ricevono locations.
```

Documentare esempio sintetico completo, coordinate pubbliche, uso di luogo
rappresentativo, rename/delete orfani e differenza seed/catalogo live.
`atlas:locations:check` entra in prebuild; nessun test che pubblica coord di demo.
- [ ] **Step 4 — GREEN.** Test mirati, atlas:locations:check, build; invarianti API
testati da `src/api/index.test.js`, non modifica di src per propagare nuovi campi.
- [ ] **Step 5 — Checkpoint.** `feat: resolve optional personal photography locations`.

### Task 2 — Punti/gruppi/stampe e selezione sullo stesso frame

**Files:** Create `custom/photography/geo/marker-layout.js`, `marker-layout.test.js`,
`AtlasMarkers.jsx`, `AtlasMarkers.test.jsx`; Modify `PhotoAtlas.jsx`,
`PhotoAtlas.test.jsx`, `AlbumPrint.jsx`, `SeriesList.jsx`, `photo-atlas.css`,
`photo-atlas.css.test.js`, `docs/design/r3/preview.jsx`, relativi test.
**Interfaces:** `layoutAtlasMarkers(located,viewport,sizes) → {markers,prints,overflow}`.
`sizes={target:44,gap:8,focusMargin:4,printRects:[{slug,width,height}]}`;
marker `{id,slugs,anchor:{x,y},screen:{x,y}}`, slugs in ordine originale.
print `{slug,rect:{left,top,width,height},anchor:{x,y}}`; overflow array slug.
`AtlasMarkers({layout,cards,onSelect,onGroup})` usa HTML per azioni e SVG decorativo
per linee. Overlay series-list opzionale `{slugs,title,returnFocusTo}` filtra solo
il gruppo; senza slugs conserva elenco completo. Nessuna seconda modale.

- [ ] **Step 1 — RED puro.** Prove indipendenti delle posizioni CSS:

```js
const viewport = fitAtlasViewport({width:390,height:600},frame);
const layout = layoutAtlasMarkers(located,viewport,{target:44,gap:8,focusMargin:4,printRects:[]});
expect(layout.markers[0].screen.x).toBeCloseTo(viewport.offsetX+located[0].anchor.x*viewport.scale);
// Due anchor identici: un gruppo, non due button sovrapposti.
expect(layoutAtlasMarkers(samePoint,viewport,sizes).markers[0].slugs).toEqual(['qa-one','qa-two']);
```

Definire frame/located/samePoint/sizes nel test. Coprire catena di collisioni A–B–C,
group-to-group dopo merge, viewport zero, 30 punti, confini, prints più grandi dello
stage, font che aumenta il titolo. Controllare proprietà: nessuna coppia target
interseca, tutti gli slug input sono coperti da marker oppure overflow, ancore
immutate, stessa risposta per stessi input. Gruppo usa primo punto/ordine originale.

- [ ] **Step 2 — RED React.** Album geografico apre sheet; gruppo apre lista
filtrata → ultimo album → chiusura focus; Tutte le serie mostra anche outside/
missing/invalid. Nessun punto all'ingresso con sidecar vuoto; zona non geografica
con stampe di massimo tre album conserva F1. Testare rimozione/cambio dello slug
selezionato e cambio cover, menu/loading sempre presenti. DOM di test con ResizeObserver
fornisce misure reali simulate; non dichiarare precisione browser da jsdom.
- [ ] **Step 3 — Verificare RED.**
`npx vitest run custom/photography/geo custom/photography/PhotoAtlas.test.jsx`.
- [ ] **Step 4 — Implementare.** Scala/offset da AtlasStage; button almeno 44px
centrati sull'ancora, nome accessibile con titolo/label e precision rappresentativa.
Raggruppare a punto di collisione tramite componenti connesse e ricontrollo dei
target risultanti, fino a nessuna collisione. Punto non contenibile non clamped:
overflow e nota «Altre serie nell'elenco», accesso alla lista sempre visibile.
Massimo tre stampe su marker singoli in ordine, provare offset discreti a destra/
sinistra/sopra/sotto con gap8; collisione/bordo → nessuna stampa, pin conservato.
Misurare rettangoli con ResizeObserver (cleanup); nessuna foto enorme assoluta
prima delle misure. Non duplicare azioni invisibili ma tabbabili.

```jsx
function openGroup(slugs, event) {
  setOverlay({type:'series-list',slugs,title:'Serie in questa area',returnFocusTo:event.currentTarget});
}
// Filtrare sulle cards correnti, non memorizzare copie stale dei record.
```

Elenco gruppo include «Tutte le serie» e le stesse AlbumPrint/CTA. Next continua
attraverso tutte le serie disponibili, non solo gruppo/localizzate. Indicare nella
sheet label + «Posizione rappresentativa» solo se il record è valido. Note pubbliche
non espongono raw invalidi. Cambi layout non riaprono/chiudono automaticamente l'album.
- [ ] **Step 5 — GREEN/browser/checkpoint.** Test mirati, npm test/build/diff check;
browser 390/1440/844×390 con fixture isolate mostra gruppi/cover, apertura e focus.
Commit `feat: place photography series on the geographic atlas`; Codex verifica
join, assenza coordinate di demo e invarianti copertura/collisioni prima di F2.4.
