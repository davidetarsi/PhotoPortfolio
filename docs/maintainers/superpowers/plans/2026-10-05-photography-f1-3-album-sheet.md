# F1.3 — Scheda aperta al click — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax. Un Luna 6, poi review Codex. Non creare altri agenti.

**Goal:** eliminare la selezione iniziale e aprire una scheda modale dal basso soltanto scegliendo una serie.
**Architecture:** PhotoAtlas possiede un solo stato overlay; la variante album contiene slug e apertura originale. Riusa PersonalDialog; il contenuto editoriale può essere estratto in AlbumSheet per mantenere PhotoAtlas leggibile.
**Tech Stack:** React, dialog nativo, CSS, Vitest; nessuna dipendenza nuova.
**Spec:** [Fase 1](../specs/2026-10-05-photography-immersive-phase-1-design.md), sezioni 5, 7, 8.

## Global Constraints

- F1.1 e F1.2 approvate; stesso worktree.
- Nessun album selezionato all'arrivo, nessuna history/query/persistenza.
- Link album `/${slug}` reali; menu e scheda mai contemporanei.
- Target almeno 44×44 CSS px, focus/scroll ripristinati, niente drag obbligatorio.
- No redesign altre aree, infra, rotte, dati pubblici, dipendenze, push/deploy.

## Review Focus

1. Slug nullo/invalidato: non ripiegare sul primo album.
2. Next: cambia scheda senza spostare focus o riaprire dialog.
3. Serie rimossa: chiusura e focus su elemento valido.
4. Cover cambiata dopo errore: tentativo resettato.
5. Dialogo dal basso: contenuto scrollabile in landscape, pulsante Chiudi visibile.

### Task 1: Stato unico e bottom sheet degli album

**Files:** Modify `custom/photography/PhotoAtlas.jsx`, `AlbumPrint.jsx`, `photo-atlas.css`, `PhotoAtlas.test.jsx`, `entry.test.jsx`; Create `custom/photography/AlbumSheet.jsx` se necessario. Modificare `custom/ui/PersonalDialog.jsx`/test solo per reali problemi della nuova integrazione.
**Interfaces:** `overlay = null | { type:'menu', returnFocusTo } | { type:'album', slug, returnFocusTo }`; CompassMenu/PersonalDialog F1.1 invariati. `AlbumSheet({ card, index, count, onNext })` renderizza contenuto editoriale, non possiede apertura/selezione; solo se estratto.

- [ ] **Step 1 — RED.** Aggiornare tutti i test PhotoAtlas che assumevano la prima selezione: prima controllare assenza della scheda, poi cliccare esplicitamente la stampa prima di provare cover/fallback/Next. Non eliminare coverage delle immagini. Aggiungere chiusura e rerender:

```jsx
const { el, root } = await renderWithRoot();
expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
await act(async () => el.querySelector('.photo-atlas__select').click());
expect(document.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/sport');
await act(async () => document.querySelector('[data-dialog-close]').click());
expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
await act(async () => root.render(<PhotoAtlas site={site} cards={cards} albumsError={null} />));
expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
```

Testare anche apertura menu dopo chiusura album, zero/una serie, Next wrap senza
cambio focus, e rimozione della serie selezionata dal nuovo array. Le query del
dialogo sono su document perché il portal non appartiene al container React.

- [ ] **Step 2 — Verificare RED.** `npx vitest run custom/photography/PhotoAtlas.test.jsx custom/photography/entry.test.jsx custom/ui/PersonalDialog.test.jsx`.
- [ ] **Step 3 — Implementare.** Eliminare selectedSlug iniziale e fallback alla
prima card. Derivare selectedCard solo da overlay.type album e slug presente.
AlbumPrint passa l'evento a onSelect, permettendo cattura event.currentTarget.
Quando il dialogo non esiste, omettere aria-controls oppure assicurare target
persistente; evitare riferimenti a ID smontati. Il button è un'apertura di dialogo,
non un checkbox; aria-haspopup dialog e aria-expanded sono preferibili a pressed
per la variante fotografica, senza cambiare SelectionButton di altre aree.

```jsx
const selectedCard = overlay?.type === 'album'
  ? cards?.find(card => card.slug === overlay.slug) ?? null
  : null;
function openAlbum(card, event) {
  setOverlay({ type: 'album', slug: card.slug, returnFocusTo: event.currentTarget });
}
```

Mantenere il dialogo montato durante Next, con titolo aggiornato e callback stabile;
chiusura setOverlay(null). Rimozione dello slug porta a null con cleanup del dialogo.
Recuperare la logica di errore immagine già presente, o renderizzare contenuto keyed
per slug/URL: errore asset non blocca CTA. Sheet larghezza 100% entro viewport, fondo
finestra, max-height con vh/dvh fallback, overflow-y auto e chiusura persistente.
Renderizzare un solo dialogo, non due istanze nascoste. Footer non diventa la scheda.

- [ ] **Step 4 — GREEN/regressione.** Test mirati, `npm test`, `npm run build`, `git diff --check`. Il quarto album rimane raggiungibile con la lista inline storica fino a F1.4, ma apre già la stessa scheda.
- [ ] **Step 5 — Checkpoint/report.** Commit `feat: open photography album sheet on demand`; report con focus/scroll e limiti browser ancora aperti. Fermarsi prima di F1.4.
