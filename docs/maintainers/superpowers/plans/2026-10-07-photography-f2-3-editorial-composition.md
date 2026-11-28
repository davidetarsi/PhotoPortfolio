# F2.3 — Primo viewport immersivo e catalogo album inline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans per l'implementatore, superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un solo Luna 6 per l'intero piano, poi review Codex; nessun agente aggiuntivo.

**Goal:** mostrare la carta nel primo viewport e tutti gli album scorrendo sotto, senza galleria già aperta.
**Architecture:** configurazione compositiva centralizzata, layout puro di rettangoli CSS con aree riservate, misure effettive e catalogo inline. In questo checkpoint le stampe sono link diretti alla pagina album; F2.4 aggiunge l'intercettazione overlay senza scheda breve.
**Tech Stack:** React/CSS, ESM, Vitest, ResizeObserver; nessuna dipendenza aggiuntiva.
**Spec:** [Fase 2 aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md), §§4–8.
**Stato:** IMPLEMENTATO / review Codex APPROVED 2026-10-07, checkpoint `443d0d9`. Suite completa1003 pass/3 skip e build; regressioni ripetute da Codex13/13. Chrome verifica focus/hash, Cmd-click nativo e quattro viewport. QA complessiva e gate manuali restano F2.5. Sostituisce il vecchio piano geografico F2.3, che resta storico.

## Global Constraints

- Primo viewport desktop/mobile: carta edge-to-edge, cartiglio/bussola, massimo tre stampe; nessuna preview aperta.
- Scroll naturale verso elenco completo nella pagina; nessuna lista solo modale, scroll annidato o snap obbligatorio.
- Se non entra una stampa, toglierla dalla carta: rimane nell'elenco sotto. Non crescere la carta per inserire stampe.
- A zoom 200%/reflow prevale leggibilità: comandi non tagliati; se necessario sezione più alta.
- G03: zero coordinate/EXIF/località per album; ordine/slugs/cards dall'API esistente.
- Gap8px, focus margin4px, azioni almeno44×44 CSS px; niente overflow orizzontale.
- No modifica manifest/seed/R2/dashboard/Worker/rotte, né pubblicazione di album demo.

## Review Focus

1. Stage piccolo o titolo lungo: meno stampe visibili, nessun album perso.
2. Cartiglio/bussola coperti da stampa o focus/rotazione: rettangoli riservati e margini verificati.
3. Cover/font tardivi: ricalcolo stabile, nessuna stampa invisibile ma ancora focusabile.
4. Liste 0/1/3/8/30, error/slow: mappa e menu sempre disponibili, stato catalogo unico.
5. Link album/tutte le serie: tastiera e apertura nuova scheda funzionano, nessuna falsa modale annunciata.

### Task 1 — Contratto compositivo puro

**Files:** Create `custom/data/photography-layout.config.js`, `custom/photography/composition/album-layout.js`, `album-layout.test.js`.
**Interfaces:**
- `albumComposition={maxVisible:3,slots:[{x:.22,y:.35},{x:.72,y:.22},{x:.62,y:.72}],gap:8,focusMargin:4}`.
- `layoutAlbumPrints(cards,stageSize,printRects,composition,{reservedRects=[]}={}) → {placed,unplaced}`.
- stageSize `{width,height}`; printRects `{slug,width,height}[]`; reservedRects `{left,top,width,height}[]`.
- placed `{slug,rect:{left,top,width,height}}[]`; unplaced slug[] contiene tutti gli album non sulla carta, nell'ordine originale.
- Primi maxVisible candidati, mai rimpiazzati con album successivi per affollamento; config invalid/stage zero/misura assente → nessuna posizione invalida, tutti gli esclusi restano unplaced.
- maxVisible intero0–3; nessuna mutazione. Unplaced non è un secondo renderer flow: l'unico elenco riceve tutti i cards.

- [ ] **RED:** test autonomo del layout.

```js
import { expect, it } from 'vitest';
import { layoutAlbumPrints } from './album-layout.js';
it('partiziona senza allungare la carta e senza perdere album', () => {
  const cards = Array.from({length:8},(_,i)=>({slug:`qa-${i+1}`,title:`Album ${i+1}`}));
  const sizes = cards.map(c=>({slug:c.slug,width:160,height:180}));
  const cfg = {maxVisible:3,slots:[{x:.2,y:.4},{x:.7,y:.3},{x:.6,y:.8}],gap:8,focusMargin:4};
  const out = layoutAlbumPrints(cards,{width:1200,height:900},sizes,cfg);
  expect(out.placed.map(p=>p.slug)).toEqual(['qa-1','qa-2','qa-3']);
  expect(out.unplaced).toEqual(['qa-4','qa-5','qa-6','qa-7','qa-8']);
  const small = layoutAlbumPrints(cards,{width:100,height:80},sizes,cfg);
  expect(small.placed).toEqual([]);
  expect(small.unplaced).toHaveLength(8);
});
```

Aggiungere collisioni tra slot e reservedRects, reservedRect invalida → nessuna
stampa sulla carta, focus margin, missing-size, NaN/slot fuori0–1, edge, cap3 e
determinismo. Input congelati Object.freeze non mutati.
- [ ] **Verificare RED:** `npx vitest run custom/photography/composition/album-layout.test.js`.
- [ ] **Implementare:** usare slot come centro del rettangolo; provare offset discreti deterministici `[0,0],[24,0],[-24,0],[0,24],[0,-24]`. Ampliare ogni rect del focusMargin, richiedere contenimento nello stage/gap rispetto a placed e reserved; nessun fit → unplaced. Dimensioni includono rotazione/ombra riservata: oppure rimuovere rotazione dalle stampe su carta, non fingere che rect non ruotato ne copra l'ingombro.

```js
const left = slot.x*stageSize.width - size.width/2;
const top = slot.y*stageSize.height - size.height/2;
// Il test di contenimento usa left/top/width/height, margine e aree riservate.
const unplaced = cards.filter(c=>!placed.some(p=>p.slug===c.slug)).map(c=>c.slug);
```

- [ ] **GREEN/checkpoint:** suite layout; commit `feat: define editorial album placement without chart overflow`.

### Task 2 — Carta un viewport, elenco e link canonici

**Files:** Create `custom/photography/composition/AlbumComposition.jsx`, `AlbumComposition.test.jsx`; Modify `custom/photography/PhotoAtlas.jsx`, `AlbumPrint.jsx`, `SeriesList.jsx`, `photo-atlas.css`, `PhotoAtlas.test.jsx`, `photo-atlas.css.test.js`, `entry.test.jsx` e `page-shell.test.js`.
**Interfaces:** `AlbumComposition({cards,stageSize,reservedRects,onSelect,selectedSlug,onPlacementChange})` misura prime tre stampe e monta solo placed; onPlacementChange(placedRects) notifica solo cambiamenti effettivi, evitando loop di render. PhotoAtlas passa reservedRects+placedRects a labelExclusions di AtlasStage.
`AlbumPrint({card,selected=false,onSelect,dialogId})` diventa un solo link canonico `/${card.slug}` con cover/titolo/CTA, senza button+link duplicato.
`SeriesList({cards,loading,albumsError,onSelect})` section `id="photo-albums"`, titolo h2 focusabile e lista completa. `PhotoAtlas` rimuove overlay series-list e album breve; conserva solo menu. Nessun history album in F2.3.

- [ ] **RED:** test stato iniziale senza dialogo, carta max3, elenco8 tutti in ordine; stage piccolo nessuna stampa ma catalogo8. No coords/location. Link reali verificati senza chiamare la navigazione jsdom:

```jsx
expect(el.querySelector('dialog[open]')).toBeNull();
const catalog = el.querySelector('#photo-albums');
expect(catalog).not.toBeNull();
expect(catalog.querySelectorAll('a[href^="/qa-"]').length).toBe(8);
expect(el.querySelector('[data-all-series]').getAttribute('href')).toBe('#photo-albums');
expect(el.querySelector('[data-all-series]').hasAttribute('aria-haspopup')).toBe(false);
```

Usare fixture/render helpers esistenti, mock ResizeObserver per stage/aree/print.
Test 0/loading/error un unico stato nel catalogo, menu usabile prima dati; rimossi AlbumSheet e le sue CTA intermedie soltanto dal flusso PhotoAtlas.
- [ ] **Verificare RED:** `npx vitest run custom/photography`.
- [ ] **Implementare shell:** chart grid con cartiglio/comandi in flusso e artwork/stampe sullo stage assoluto misurato. Area centrale elastica, box-sizing border-box; min-height viewport con fallback e safe-area, nessuna stampa contribuisce all'altezza.

```css
.photo-atlas__chart {
  box-sizing: border-box;
  display: grid;
  grid-template-rows: auto minmax(0,1fr) auto;
  min-block-size: 100vh;
  min-block-size: 100svh;
  min-block-size: 100dvh;
}
.photo-atlas__chart-stage { position: absolute; inset: 0; }
.photo-atlas__catalog { min-width: 0; }
```

Rimuovere margin/padding globali della shell che creino barra nera o un bordo esterno sopra la carta; non cambiare altre pagine. Cartiglio/comandi restano sopra stage, le loro bounding rect diventano reservedRects. Header/footer non anteposti o incollati dentro il primo viewport. A reflow il grid in flusso può crescere per identità/comandi, mai per stampe.
Misure probe invisibili, inert/aria-hidden, senza ID duplicati o tab target; no display:none che produca misure0. Observer per stage/UI/probe e font; cover con proporzioni riservate. Rimuovere probe dal DOM accessibile e cleanup completo.
- [ ] **Implementare catalogo:** section sotto chart, heading visibile, lista senza altezza interna limitata. Riusare palette/token/tipografia carta, non introdurre un secondo design system. «Tutte le serie» e richiamo scroll sono link `#photo-albums`; reduced-motion senza scroll animato. Dal menu chiudere dialogo prima del focus/scroll finale al heading (dopo cleanup di PersonalDialog), non far annullare lo scroll dal ripristino della modale.
- [ ] **Implementare link:** stampa/catalogo anchor unici, senza aria-haspopup finché F2.4 non li intercetta. In questo checkpoint click apre la pagina album esistente, non AlbumSheet breve; modifier/new-tab nativi. Selected/dialogId solo quando esiste un overlay valido. Non creare rotte/slug nuovi per demo.
- [ ] **GREEN/browser:** test fotografia, build, diff check; viewport390×844,1440×900,844×390 e320×568, first chart height vs viewport, scroll catalogo e focus menu→catalogo; nessun overflow orizzontale o controllo tagliato. Zoom reale 200% separato/non falsificato con solo viewport.
- [ ] **Commit/report:** `feat: show full viewport atlas and inline album catalogue`; registrare eventuale eccezione reflow e link standalone temporanei. Codex approva prima di F2.4; preview demo completa e album overlay consegnati in F2.4/F2.5.
