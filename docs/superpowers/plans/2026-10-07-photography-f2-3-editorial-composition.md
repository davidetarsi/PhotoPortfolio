# F2.3 — Composizione visiva degli album — Implementation Plan

> **DA ALLINEARE — NON ESEGUIRE (2026-10-07).** G04 richiede apertura diretta
> della galleria e G08 primo viewport mappa con elenco completo inline sotto.
> Il corpo conserva fallback in flusso dentro carta e scheda breve F1: non sono
> più contratti validi. Riscrivere composizione, fallback, elenco e test secondo
> la [spec aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md)
> prima dell'approvazione esecutiva; demo esclusivamente locali.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans per l'implementatore; superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un Luna 6 per piano, poi review Codex. Non creare altri agenti.

**Goal:** disporre le stampe sulla carta per ordine visivo, senza localizzare gli album.
**Architecture:** layout puro in rettangoli CSS, config compositiva centralizzata,
misure ResizeObserver e fallback in flusso. Base geografica e layout album sono
responsabilità separate; overlay/elenco completo F1 vengono riutilizzati.
**Tech Stack:** React/CSS, JavaScript ESM, Vitest; nessuna nuova dipendenza.
**Spec:** [Fase 2 aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md), §§5–8.
**Stato:** G03/G08 CONFERMATE 2026-10-07; corpo da riallineare G04/G08.
NON ESEGUIRE prima di F2.2 APPROVED e approvazione del piano aggiornato.
Sostituisce integralmente il vecchio piano locations.

## Global Constraints

- Nessuna latitudine/longitudine, EXIF, luogo o filtro territoriale per gli album.
- Carta reale Adriatico/Marche; stampe editoriali, non pin GPS o punti rappresentativi.
- G08 confermata: massimo tre stampe nel primo viewport; tutte le serie nell'elenco
  inline sotto. Vecchie task flow/elenco modale da sostituire, non implementare.
- Ordine/slug/cover/CTA `/${slug}` e Next dell'API restano invariati.
- Gap8px, focus margin4px, azioni almeno44×44 CSS px, niente overflow orizzontale.
- No modifica src/API/seed/manifest/dashboard, storage, history, router o deploy.

## Review Focus

1. Album generici/viaggi non esclusi per assenza di coordinate o luogo fuori carta.
2. Stage piccolo, slot collidenti o cover/titoli lunghi: fallback leggibile, no perdita.
3. Resize/font: layout adattivo, nessuna scala che rimpicciolisca testo/target.
4. Album rimosso/rinominato o nuova cover: selezione/focus e fallback F1 conservati.
5. Semantica geografica reinserita per errore: vietati location label e pin GPS.

### Task 1 — Config compositiva e layout puro

**Files:** Create `custom/data/photography-layout.config.js`,
`custom/photography/composition/album-layout.js`, `album-layout.test.js`.
**Interfaces:** `albumComposition={maxVisible:3,slots:[{x:0.22,y:0.35},{x:0.72,y:0.22},{x:0.62,y:0.72}],gap:8,focusMargin:4}`;
`layoutAlbumPrints(cards,{width,height},printRects,composition) → {placed,flow,hidden}`
come spec §5. printRects array `{slug,width,height}` da misure effettive CSS.
Config invalida/misura mancante → candidati in flow, non eccezione della pagina.

- [ ] **Step 1 — RED.** Fixture di album senza campo geografico, misura sufficiente:

```js
const cards = Array.from({length:8},(_,i)=>({slug:`qa-${i+1}`,title:`Serie ${i+1}`}));
const sizes = cards.map(c=>({slug:c.slug,width:160,height:200}));
const config = {maxVisible:3,slots:[{x:.2,y:.4},{x:.7,y:.3},{x:.6,y:.8}],gap:8,focusMargin:4};
const result = layoutAlbumPrints(cards,{width:1200,height:900},sizes,config);
expect(result.placed.map(p=>p.slug)).toEqual(['qa-1','qa-2','qa-3']);
expect(result.flow).toEqual([]);
expect(result.hidden).toEqual(['qa-4','qa-5','qa-6','qa-7','qa-8']);
expect(cards[0]).not.toHaveProperty('position');
```

Provare stage320px/misureoversize, zero/NaN, slot fuori0–1/NaN, slot tutti identici,
misura assente e titoli che alzano le card. Ogni candidato compare esattamente una
volta in placed o flow; hidden contiene solo quelli oltre maxVisible; card non mutate.
Placed deve stare nello stage con margine4, nessuna intersezione rettangoli gap8.
- [ ] **Step 2 — Verificare RED.**
`npx vitest run custom/photography/composition/album-layout.test.js`.
- [ ] **Step 3 — Implementare.** Slot centrato su `{width*x,height*y}`; provare
offset CSS discreti `[0,0],[32,0],[-32,0],[0,32],[0,-32]` per collocare il rettangolo
con margini/gap. Se nessuna posizione entra, aggiungere slug a flow. Non fare
proiezione geografica, clamping WGS84, random o cache per luogo. maxVisible positivo
intero, slot finite in0–1 e gap/margini nonnegativi; config invalida → primi tre in
flow e altri hidden. Parametro maxVisible approvato G08, non decisione dell'agente.
- [ ] **Step 4 — GREEN.** Test mirati e git diff --check.
- [ ] **Step 5 — Checkpoint.** `feat: define editorial album composition layout`.

### Task 2 — Stampe misurate e interazioni F1

**Files:** Create `custom/photography/composition/AlbumComposition.jsx`,
`AlbumComposition.test.jsx`; Modify `PhotoAtlas.jsx`, `PhotoAtlas.test.jsx`,
`photo-atlas.css`, `photo-atlas.css.test.js`, `entry.test.jsx`,
`docs/design/r3/preview.jsx`, relativi test; Create `docs/design/geography/authoring.md`.
**Interfaces:** `AlbumComposition({cards,stageSize,composition,onSelect})` usa
AlbumPrint, render placed/flow senza duplicati; `PhotoAtlas` prop opzionale
`composition=albumComposition`. Entry non carica dati di layout da rete.
AtlasStage fornisce solo `{width,height}` al layout album, non lon/lat o scale geo.

- [ ] **Step 1 — RED React.** Tutti gli album sono candidabili senza geodata.
Test3stampe su8serie, tutte8 nell'elenco, clickultima→CTA giusta, Next include tutti;
stato iniziale chiuso. Stage stretto → flow, titoli/cover fallback conservati, niente
copie nascoste tabbabili. Rerender rimuove album selezionato → focus valido, non
fallback sulla prima serie; resize non cambia da solo la selezione.

```jsx
const el = await render({cards:eight}); // Fixture eight senza coordinate.
expect(el.querySelector('[data-album-location]')).toBeNull();
expect(el.textContent).not.toContain('Posizione rappresentativa');
await act(async()=>el.querySelector('[data-all-series]').click());
expect(document.querySelectorAll('[data-series-list] .photo-atlas__select')).toHaveLength(8);
```

- [ ] **Step 2 — Verificare RED.**
`npx vitest run custom/photography/composition custom/photography/PhotoAtlas.test.jsx custom/photography/entry.test.jsx`.
- [ ] **Step 3 — Implementare.** Misurare card con ResizeObserver e ricalcolare al
cambio font/width/contents, cleanup su unmount. Prima della misura usare flusso
accessibile: no display:none per elementi da misurare né duplicati interattivi.
Stampe posizionate in stage quando leggibili; fallback flow nello stesso ambiente
editoriale della carta, lasciando crescere pagina. Ordine DOM segue i dati anche
se visivamente assolute; costa/artwork non dipendono dal layout delle card.
Nota visibile sobria: «Album disposti per composizione visiva, non per luogo di scatto».
Menu/elenco/sheet e comportamento scroll/focus F1 intatti. Nessun nuovo overlay di
gruppo geografico; non aggiungere luoghi a AlbumSheet. Documentare slot e numero
stampe come personalizzazione visiva, non catalogo delle località.
- [ ] **Step 4 — GREEN/browser.** Test mirati, npm test/build, diff check. Browser
390×844/1440×900/844×390 prova placed e fallback flow, cover rotta, testi lunghi,
tastiera/scroll/resize, tutte le serie; base rimane geografica ma album non lo sono.
- [ ] **Step 5 — Commit/report.** `feat: arrange photography albums editorially on the atlas`.
Codex verifica assenza di geodata album e copertura placed/flow/lista prima di F2.4.
