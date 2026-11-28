# F1.4 — Tutte le serie e stati robusti — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax. Un Luna 6, poi review Codex. Non creare altri agenti.

**Goal:** rendere tutte le serie raggiungibili senza lista permanentemente aperta sotto la carta e conservare navigazione/identità in ogni stato dei dati.
**Architecture:** aggiungere series-list allo stato overlay di PhotoAtlas; usare la stessa primitiva dialogo per menu, elenco e scheda. Le prime tre stampe restano sulla carta; lista completa ordinata con tutti i record.
**Tech Stack:** React, CSS, Vitest; nessuna dipendenza nuova.
**Spec:** [Fase 1](../specs/2026-10-05-photography-immersive-phase-1-design.md), sezioni 4–8.

## Global Constraints

- F1.1–F1.3 approvate, stesso worktree isolato.
- Tutte le serie conservano URL reali, ordine originale e copertine/fallback.
- Menu/series-list/album mutuamente esclusivi; no storage/history/query o GIS.
- Cartiglio e menu anche con dati pending, vuoti, in errore; target 44×44 CSS px.
- No cambi esterni a design fotografico/QA, rotte/config/infra/deps o operazioni remote.

## Review Focus

1. Otto serie: cinque non visibili sulla mappa devono essere raggiungibili.
2. Elenco → album: opener smontato, chiusura torna alla bussola.
3. Menu → elenco: nessuna doppia modale o focus nel fondo.
4. Loading/errore: non mostrare contenuti stale né bloccare il menu.
5. Titoli lunghi e cover fallite: lista e scheda conservano le azioni.

### Task 1: Elenco completo e matrice stati

**Files:** Modify `custom/photography/PhotoAtlas.jsx`, `photo-atlas.css`, `PhotoAtlas.test.jsx`, `entry.test.jsx`; Create `custom/photography/SeriesList.jsx` se la lista appesantisce PhotoAtlas. Usare AlbumPrint e PersonalDialog esistenti.
**Interfaces:** aggiungere `{ type:'series-list', returnFocusTo }` allo stato unico.
`SeriesList({ cards, onSelect })`, se estratta, produce stampa/link di tutti gli album
in ordine. La bussola è il fallback quando il punto di apertura non esiste più.

- [ ] **Step 1 — RED.** Fixture indipendenti zero/una/tre/quattro/otto serie. Testare
tre stampe sulla carta, otto nell'elenco, selezione dell'ultima e CTA corretta:

```jsx
const eight = Array.from({ length: 8 }, (_, i) => ({
  slug: `series-${i + 1}`, title: `Serie ${i + 1}`, description: '', coverUrl: null,
}));
const el = await render({ cards: eight });
expect(el.querySelectorAll('.photo-atlas__routes .photo-atlas__select')).toHaveLength(3);
await act(async () => el.querySelector('[data-all-series]').click());
expect(document.querySelectorAll('[data-series-list] .photo-atlas__select')).toHaveLength(8);
await act(async () => document.querySelectorAll('[data-series-list] .photo-atlas__select')[7].click());
expect(document.querySelectorAll('dialog')).toHaveLength(1);
expect(document.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/series-8');
```

Aggiungere lo stesso percorso dal menu e chiusura con ritorno focus alla bussola.
Coprire loading/error/zero, rerender dati rimosso, titoli lunghi, cover assenti,
cover fallita e nuovo URL. Controllare che nessuna selezione appaia dopo un refresh.

- [ ] **Step 2 — Verificare RED.** `npx vitest run custom/photography/PhotoAtlas.test.jsx custom/photography/entry.test.jsx`.
- [ ] **Step 3 — Implementare.** Aggiungere pulsante Tutte le serie sulla carta e nel
menu, che sostituisce l'overlay con series-list. Nessuna lista di album permanente
fuori carta dopo la modifica. Lista in una colonna su mobile, espandibile senza
tagliare titoli; fotografie restano massimo tre sulla carta.

```jsx
function openSeries(event) {
  setOverlay({ type: 'series-list', returnFocusTo: event.currentTarget });
}
// Il rendering di una variante sola esclude stacking di dialoghi.
```

Quando menu/elenco sono sostituiti dalla scheda, riutilizzare la stessa istanza
modale o cleanup ben ordinato; onClose non può riportare uno stato precedente.
I pulsanti da elenco spariscono: fallbackFocusRef è la bussola e viene testato.
Loading/errore/zero nella carta e nel dialogo elenco sono coerenti; Tutte le serie
può restare attivo mostrando lo stato esplicito. Riprova è azione reale su
`/fotografia`; nessuna catch trasforma errori in album vuoti di successo.

- [ ] **Step 4 — GREEN.** Test mirati, `npm test`, `npm run build`, `git diff --check`; mantenere i test delle altre aree e i deep link degli album.
- [ ] **Step 5 — Checkpoint/report.** Commit `feat: expose all photography series through atlas overlays`; report completo della matrice, RED/GREEN e focus fallback. Non dichiarare accettazione visiva prima di F1.5.
