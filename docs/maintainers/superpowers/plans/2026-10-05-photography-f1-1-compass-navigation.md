# F1.1 — Navigazione nella bussola — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax. Davide autorizza questa coda sequenziale: un Luna 6 implementa questo piano, Codex revisiona prima del successivo. Non creare altri agenti.

**Goal:** sostituire la barra superiore solo in Fotografia con un menu accessibile nella bussola, disponibile dal primo render.
**Architecture:** React possiede il menu fotografico; le destinazioni sono condivise con la nav vanilla. Una primitiva basata su dialog nativo fornisce la base dei successivi overlay; la selezione dell'album rimane temporaneamente quella precedente fino a F1.3.
**Tech Stack:** React, Vite, CSS, SVG, Vitest/jsdom; nessuna dipendenza nuova.
**Spec:** [Fase 1](../specs/2026-10-05-photography-immersive-phase-1-design.md), sezioni 2, 4, 7, 8.

## Global Constraints

- Solo worktree `personal-autonomous-prep/PhotoPortfolio`; non modificare checkout principale, upstream o servizi remoti.
- Cartiglio conservato; Software resta `/`; destinazioni `/software`, `/fotografia`, `/about`; contatti in About.
- Nessun cambiamento a API, Worker, storage, config editoriale, CSP, rotte o dipendenze.
- Navigazione invariata fuori Fotografia; target principali almeno 44×44 CSS px, focus visibile e movimento ridotto.
- Nessun push, merge o deploy. Il coordinatore conserva checkpoint solo verdi.

## Review Focus

1. API pendenti: menu e identità devono già esistere.
2. Eccezione nel boot: fallback con menu, non una pagina senza uscite.
3. Unmount/bfcache: root e handle liberati solo quando si lascia davvero la pagina.
4. Rerender con menu aperto: non rifare showModal o perdere focus/scroll.
5. Altre pagine: stessa navigazione e stesso highlighting dopo l'estrazione dei link.

### Task 1: Menu fotografico e primitiva dialogo

**Files:**
- Create: `custom/navigation/personal-links.js`, `custom/photography/CompassMenu.jsx`, `custom/ui/PersonalDialog.jsx`, `custom/ui/personal-dialog.css`, `custom/ui/PersonalDialog.test.jsx`.
- Modify: `custom/navigation/nav-slot.js`, `custom/photography/PhotoAtlas.jsx`, `custom/photography/entry.jsx`, `custom/pages/fotografia.html`, `custom/photography/photo-atlas.css`.
- Test: `custom/navigation/nav-slot.test.js`, `custom/photography/PhotoAtlas.test.jsx`, `custom/photography/entry.test.jsx`, `custom/photography/page-shell.test.js`.

**Interfaces:**
- `personalLinks`: array di `{ label, href, matches(path) }`, stessa semantica corrente.
- `normalizedPath(pathname)` esportata dal modulo dei link; `/` resta home del brand.
- `PersonalDialog({ id, title, onClose, returnFocusTo, fallbackFocusRef, children })`: dialogo montato solo quando aperto, tema fotografico. `returnFocusTo` è un elemento DOM oppure null; fallback è ref della bussola.
- `CompassMenu({ buttonRef, expanded, onOpen })`: pulsante reale con testo «Menu» e SVG decorativo; contenuto dei link può restare nel proprietario `PhotoAtlas`.
- `PhotoAtlas` riceve anche `loading=false`; `cards=null` indica errore solo quando loading è falso. Mantiene le props esistenti.
- Stato locale overlay preparato come `null | { type: 'menu' }`; F1.3/F1.4 aggiungono varianti senza un secondo proprietario.

- [ ] **Step 1 — RED: test dei comportamenti prima delle modifiche.** Nel test dell'entry lascia pending fetchSite e osserva un pulsante Menu e il nome senza risolvere la promise; il finally risolve e attende il boot. Aggiungi rigetto della fetch e controlla che Menu resti. Aggiorna la verifica del chrome a solo footer e un solo cleanup. In PhotoAtlas prova apertura/chiusura e destinazioni reali:

```jsx
const el = await render();
await act(async () => el.querySelector('[data-compass-menu]').click());
const dialog = document.querySelector('dialog');
expect(dialog).not.toBeNull();
expect([...dialog.querySelectorAll('nav a')].map(a => a.getAttribute('href')))
  .toEqual(['/software', '/fotografia', '/about']);
expect(dialog.querySelector('a[href="/fotografia"]').getAttribute('aria-current')).toBe('page');
```

Nel test della primitiva copri cancel/Escape, pulsante, click fuori/dentro il box,
rerender senza riapertura e ripristino degli stili alla chiusura/unmount. jsdom
richiede una caratterizzazione test-only di showModal/close; non fingere di aver
certificato il focus trap nativo, che sarà verificato nel browser in F1.5.

- [ ] **Step 2 — Verificare RED.** Eseguire `npx vitest run custom/photography/PhotoAtlas.test.jsx custom/photography/entry.test.jsx custom/ui/PersonalDialog.test.jsx`. Registrare errori di comportamento attesi; assenza del nuovo modulo è solo un primo segnale, non tutta la prova TDD.

- [ ] **Step 3 — Implementazione minima.** Estrarre i link mantenendo ordine/matches,
usare il modulo anche nella nav esistente. Montare PhotoAtlas già al primo render
con siteConfig, loading e cards vuoti; dopo boot aggiornare lo stesso root. Il boot
monta soltanto footer, anche in errore quando possibile; pagehide mantiene i guard
esistenti. Togliere header fotografico e classe page-main che riserva la barra.
Conservare h1 e aggiungere link del nome verso `/`, senza modificarne il testo.

Primitiva: `<dialog>` in portal al body con classe personal-theme e
`data-personal-theme="photography"`, showModal all'apertura, titolo associato e
pulsante Chiudi. cancel chiama onClose. Backdrop rilevato dalle coordinate rispetto
al bounding box, così click su padding/contenuto non chiude. Salvare e ripristinare
overflow/padding esistenti di body; compensare scrollbar prima del lock. Cleanup
chiude dialog e restituisce focus solo all'elemento ancora connesso o al fallback.
Non includere callback instabili tra dipendenze che riaprano il dialogo al rerender.

```jsx
const [overlay, setOverlay] = useState(null);
const compassRef = useRef(null);
// L'elemento di apertura si cattura dall'evento, non dopo il portal.
function openMenu(event) {
  setOverlay({ type: 'menu', returnFocusTo: event.currentTarget });
}
```

Il pulsante mantiene aria-expanded; aria-controls solo se l'ID target esiste, oppure
target persistente correttamente nascosto. Niente dangling IDREF su dialogi smontati.
La voce Tutte le serie arriverà in F1.4: non introdurre un comando inerte adesso.

- [ ] **Step 4 — GREEN e regressione.** Eseguire test mirati, `npm test`, `npm run build`, `git diff --check`. Preservare i test preesistenti del pannello ancora inline in questo checkpoint. Nessuna classe fotografica deve rimuovere nav su altre pagine.
- [ ] **Step 5 — Checkpoint e report.** Commit scoped `feat: add photography compass navigation`; report nel percorso consegnato dal coordinatore con RED/GREEN, file, risultati, limiti jsdom e concern. Fermarsi qui: F1.2 è affidata a un nuovo implementatore.
