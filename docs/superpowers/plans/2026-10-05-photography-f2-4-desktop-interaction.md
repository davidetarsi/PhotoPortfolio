# F2.4 — Confronto sheet e pannello laterale desktop — Implementation Plan

> **SUPERATO — NON ESEGUIRE (2026-10-07).** G04 approvata: album diretto sopra
> la mappa desktop/quasi fullscreen mobile, senza scheda breve obbligatoria;
> griglia attuale conservata. Questo vecchio confronto resta soltanto storico.
> Il nuovo piano va scritto dopo la revisione della [spec aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md#7-overlay-e-accessibilità);
> allineare anche F2.3/F2.5 prima dell'esecuzione. Nessun nuovo piano ancora scritto.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans per l'implementatore; superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un Luna 6, poi review Codex. Non creare altri agenti.

**Goal:** consentire una scelta visiva informata senza cambiare arbitrariamente il sito.
**Architecture:** stessa PhotoAtlas/AlbumSheet/PersonalDialog, variante di posizione
esplicita solo nel contesto preview, nessun motore diverso o duplicazione dei dati.
Sito locale conserva bottom sheet salvo nuova approvazione di Davide.
**Tech Stack:** React/CSS, Vitest, Playwright/axe esistenti.
**Spec:** [Fase 2](../specs/2026-10-05-photography-geography-phase-2-design.md), §§2/7–9.
**Stato:** NON ESEGUIRE prima di F2.3 APPROVED e conferma G04 sul metodo di confronto.

## Global Constraints

- Mobile e finestre brevi restano sheet; sidebar candidata solo ≥64rem e height>520px.
- Variante laterale MODALE: no interazioni sulla carta sotto overlay, niente semantica
  non-modale aggiunta come se fosse styling. Sfondo inert/focus/scroll F1 conservati.
- Nessuna pagina nuova pubblica/rotta/query/storage per scegliere la variante.
- Riusare token di superficie/spaziatura/focus e palette; no libreria sheet nuova.
- Nessun deploy, nuova posizione geografica o scelta estetica fatta da Luna/Codex.

## Review Focus

1. Varianti confrontate con dati/viewport diversi: confronto invalido.
2. Portal: token fotografici mancanti nella variante laterale.
3. Resize attraversa soglia: stessa modale/focus, contenuto e Chiudi raggiungibili.
4. Menu/lista ereditano per errore la sidebar album: devono rimanere come F1.
5. Variante di preview diventa default o flag persistente pubblico: vietato.

### Task 1 — Variante isolata e board di confronto

**Files:** Modify `PhotoAtlas.jsx`, `PhotoAtlas.test.jsx`, `photo-atlas.css`,
`photo-atlas.css.test.js`, `custom/ui/PersonalDialog.jsx`, `custom/ui/PersonalDialog.test.jsx`;
Create `docs/design/geography/interaction-preview.html`,
`interaction-preview.jsx`, `interaction-preview.test.jsx`, `interaction-preview.css`,
`docs/design/geography/interaction-review.md`.
**Interfaces:** `PhotoAtlas({...,albumPresentation='sheet'})`; valore `side`
applica `data-album-presentation` soltanto al dialogo di tipo album. Entry non passa
side. PersonalDialog accetta la prop opzionale `albumPresentation` e la espone
come data attribute; non propagarla dal contenuto con querySelector/effetti DOM.
Assente per menu/elenco, senza aggiungerla alle dipendenze dell'effetto modale.
Preview usa componenti reali, stessi cards/composition sintetici e controlli
«Scheda dal basso» / «Pannello laterale». Nessun hook prodotto su query/string storage.

- [ ] **Step 1 — RED.** Test default sheet, side solo per album, menu/lista non
side, cambio presentazione non rimonta PersonalDialog né perde selezione/focus.

```jsx
const {el,root} = await renderWithRoot({albumPresentation:'side'});
await openAlbum(el);
expect(document.querySelector('dialog')?.dataset.albumPresentation).toBe('side');
await act(async()=>document.querySelector('[data-dialog-close]').click());
await act(async()=>el.querySelector('[data-compass-menu]').click());
expect(document.querySelector('dialog')?.dataset.albumPresentation).not.toBe('side');
```

Usare helper esistenti nella suite e aggiungere caso di rerender props; preview
test conferma che cambia solo posizione, non dati/CTA. CSS test verifica regola
64rem+height521, fallback sheet e niente classi globali su dialoghi Software/About.
- [ ] **Step 2 — Verificare RED.**
`npx vitest run custom/photography/PhotoAtlas.test.jsx custom/photography/photo-atlas.css.test.js docs/design/geography/interaction-preview.test.jsx`.
- [ ] **Step 3 — Implementare.** Variante nel CSS della fotografia, esempio:

```css
@media (min-width:64rem) and (min-height:521px) {
  .personal-dialog#photo-atlas-overlay[data-album-presentation="side"] {
    width:min(34rem,48vw);
    max-height:100dvh;
    margin:0 0 0 auto;
  }
}
```

Header sticky/scroll restano, pannello interno una colonna in sidebar senza CTA
troncate; fallback svh/vh per altezza, safe-area. Non cambiare focus lock Javascript
per adattare il CSS. Board spiega che entrambe le varianti sono modali e permette
apertura/chiusura dello stesso album. Dati esplicitamente «sintetici di prova».
- [ ] **Step 4 — GREEN + confronto browser.** 1024×768/1440×900, poi 390×844 e
844×390 (sheet). Screenshot identici in contenuto, viewport, fonts e selezione.
Tab/Shift+Tab/Escape/backdrop, Next, focus ritorno e scroll verificati in entrambe;
resize sheet↔side durante apertura senza rimontaggio. Axe in ogni variante settled.
- [ ] **Step 5 — Report/commit.** `feat: preview photography album presentation variants`.
interaction-review include screenshot, pro/contro e raccomandazione, con due righe
distinte: review tecnica Codex e decisione visiva Davide. Se Davide non ha ancora
scelto, registrare «scelta finale aperta, prodotto mantiene sheet»: ciò non blocca
F2.5. Non inventare APPROVED estetico e non cambiare entry di nascosto.
