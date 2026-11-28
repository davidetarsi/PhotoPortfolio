# F1.2 — Carta senza cornice — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax. Un solo Luna 6; review Codex prima del piano successivo. Non creare altri agenti.

**Goal:** rendere la carta edge-to-edge conservando cartiglio, stampe e spazio leggibile per la bussola.
**Architecture:** CSS fotografico isolato, layout in flusso, artwork decorativo assoluto. Min-height viewport senza altezza fissa; il pannello resta inline solo fino a F1.3.
**Tech Stack:** React, CSS, SVG, Vitest; nessuna dipendenza nuova.
**Spec:** [Fase 1](../specs/2026-10-05-photography-immersive-phase-1-design.md), sezioni 2, 3, 6, 8.

## Global Constraints

- F1.1 revisionata e verde; lavorare nello stesso worktree isolato.
- Cartiglio conservato; no redesign Software/About/album, no API/config/rotte/dipendenze o operazioni remote.
- Mappa illustrativa Adriatico/Marche; nessuna georeferenziazione, profondità o coordinate dichiarate reali.
- Controlli almeno 44×44 CSS px; testo intero, focus visibile, reduced-motion.

## Review Focus

1. Portrait stretto: nessuna stampa o bussola fuori viewport.
2. Landscape ≤520px: scroll disponibile e CTA raggiungibili.
3. Bio/titoli lunghi: nessun occultamento o shrink artificiale.
4. Hero configurato: non renderizzato qui, valore e usi esterni conservati.
5. CSS della nav: nessuno spazio fantasma o effetto globale sulle altre pagine.

### Task 1: Layout fotografico immersivo

**Files:** Modify `custom/photography/photo-atlas.css`, `custom/photography/PhotoAtlas.jsx`, `custom/photography/AtlasArtwork.jsx` solo se necessario; test `PhotoAtlas.test.jsx`, `photo-atlas.css.test.js`, `page-shell.test.js`.
**Interfaces:** mantenere props PhotoAtlas, CompassMenu e PersonalDialog di F1.1; nessun nuovo contratto dati. La shell fotografica resta senza page-main/nav superiore.

- [ ] **Step 1 — RED.** Aggiornare il test che richiede hero: il sito configurato mantiene heroUrl, ma nell'atlante l'immagine di apertura è assente. Conservare invece copertine delle serie e, temporaneamente, quella della scheda inline. Esempio nel test reale:

```jsx
const el = await render({ site: { ...site, heroUrl: '/hero.webp' } });
expect(el.querySelector('.photo-atlas__opening-photo')).toBeNull();
expect(el.querySelector('h1').textContent).toBe('Davide Tarsi');
expect(el.querySelectorAll('.photo-atlas__routes .photo-atlas__select')).toHaveLength(2);
```

Non aggiungere nuovi test basati soltanto su stringhe CSS. I guard storici possono
essere aggiornati se contraddicono il design; geometria e overflow saranno provati
da browser F1.5. Annotare l'aspettativa visuale nel report prima del CSS.

- [ ] **Step 2 — Verificare RED.** `npx vitest run custom/photography/PhotoAtlas.test.jsx custom/photography/photo-atlas.css.test.js custom/photography/page-shell.test.js`.
- [ ] **Step 3 — Implementare layout.** Rimuovere OpeningPhoto dal rendering senza modificare site/config. Outer width 100%, margin/padding esterni 0; chart border/box-shadow esterni rimossi. Conservare padding interno adattivo con env safe-area-inset.

```css
.photo-atlas { width: 100%; margin: 0; padding: 0; }
.photo-atlas__chart {
  min-height: 100vh;
  min-height: 100svh;
  min-height: 100dvh;
  border: 0;
  box-shadow: none;
}
```

Questa base va completata con spazi interni/token e grid in flusso. Non usare
height:100dvh o overflow:hidden sui contenuti. Cartiglio resta paper; stampe max-width
compatibile con 320px; bussola in zona riservata senza coprire testi. Tenere soglie
44rem/64rem e fallback landscape corto salvo prova concreta che richieda un cambio,
da documentare. Footer normale dopo la carta. No numeri nautici inventati.

- [ ] **Step 4 — GREEN.** Test mirati, `npm test`, `npm run build`, `git diff --check`; mantenere reduced-motion e focus. Documentare breakpoint effettivi e limiti delle verifiche ancora da eseguire in browser.
- [ ] **Step 5 — Checkpoint/report.** Commit `feat: make photography atlas edge to edge`, report RED/GREEN e diff; non implementare bottom sheet in questo piano.
