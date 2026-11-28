# A2 — Responsive e accessibilità locale — Implementation Plan

> **For agentic workers:** un solo Luna 6 implementa le correzioni riproducibili, poi review del coordinatore. Non creare altri subagent.

**Goal:** chiudere i problemi tecnici responsive/a11y dei percorsi locali senza cambiare il concept approvato.
**Architecture:** estendere la matrice A1, correggere i componenti e token proprietari del problema, verificare nel browser reale e registrare separatamente i controlli manuali non eseguiti.
**Tech Stack:** React + CSS/SVG, JavaScript, Vitest, harness Playwright/axe A1.
**Spec:** `docs/superpowers/specs/2026-10-05-autonomous-local-preparation-design.md`, regole visive in `docs/design/r1/visual-spec.md`.

## Global Constraints

- A0 verificata; A1 necessaria per il gate browser completo. Conservare identità/palette, composizioni e route attuali. Nessuna nuova dipendenza applicativa o artwork/font finale.
- Pagine: home Software, atlante, indice/dettaglio, nav; controllare About/galleria senza riscriverli o convertirli a React.
- Viewport: 320×740, 390×844, 768×1024, 1024×768, 1440×900, 900×900 e landscape 844×390.
- Scenari: zero, uno, quattro, otto record; testo lungo; cover mancante; errore e caricamento rallentato. Fixture soltanto nel harness/test.
- Target principali 44×44 CSS px; focus visibile, ordine logico; testo normale 4.5:1, grande 3:1. Nessuna informazione solo cromatica.
- Zoom reale non equivale a viewport stretta. VoiceOver/telefono reali e live restano UNVERIFIED se non eseguiti.

## Review Focus

1. Otto titoli lunghi a 320px: nessun overflow globale o CTA nascosta.
2. API lente/fallite: stato leggibile e percorsi locali disponibili, senza dati stale.
3. Tab/Enter/Space: selezione/nav funzionano con focus distinguibile e senza trapping.
4. Reduced motion: trasformazioni/transizioni decorative disabilitate effettivamente nel browser.
5. Cover rotta e landscape basso: fallback leggibile, layout naturale, azioni raggiungibili.

### Task 1: Matrice, correzioni e prove

**Files:** extend `scripts/qa/browser-fixtures.js`, `public-pages-browser.js` e test; modify solo dove emerge un problema `custom/design-system/*.css`, `custom/navigation/*`, `custom/landing/*`, `custom/photography/*`, `custom/software/*` e test esistenti; create `docs/qa/2026-10-05-a2-responsive-accessibility.md`. Correzioni About/galleria solo nei file pertinenti, registrando perché il fix è necessario.

**Interfaces:** il report A1 aggiunge controlli di layout/focus/target/motion per scenario; il CLI `npm run qa:browser -- --matrix --strict-a11y` deve verificare la matrice completa e fallire su problemi tecnici non risolti. Default smoke A1 rimane disponibile.

- [ ] Leggere il report A1 e riprodurre ogni finding prima di modificarne il componente. Se la baseline non presenta un bug, non inventare refactor per riempire il piano.
- [ ] Generare fixture con metadata validi e slug distinti; far fallire deliberatamente immagini/API solo nel browser di QA. Coprire home/atlante/indice e almeno un dettaglio lungo; About e galleria nella smoke e controlli tastiera.
- [ ] Agganciare assert reali di layout e accessibilità, ad esempio:

```js
const overflow = await page.evaluate(() =>
  document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
if (overflow) failures.push({kind: 'horizontal-overflow', route, viewport, scenario});
await page.keyboard.press('Tab');
const focused = await page.evaluate(() => document.activeElement?.tagName);
if (!['A', 'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT'].includes(focused)) {
  failures.push({kind: 'keyboard-focus', route, viewport, scenario});
}
```

- [ ] Per ogni bug funzionale aggiungere un test che protegga il comportamento se esprimibile in DOM/Vitest. Per correzioni puramente CSS usare la regressione browser, evitando assertion che copiano letteralmente la dichiarazione CSS.
- [ ] Applicare il fix minimo nel componente/token giusto; verificare anche l'altra identità per i controlli condivisi. Niente riduzioni del testo, overflow nascosto indiscriminato o disattivazione dei controlli axe per far passare la matrice.
- [ ] Emulare `reducedMotion:'reduce'` e verificare computed style delle decorazioni; esercitare selezione via tastiera e misurare i target principali. Registrare l'eventuale controllo zoom reale se disponibile; non dichiararlo completato da `deviceScaleFactor`.
- [ ] Eseguire test dei moduli cambiati, smoke, matrice strict e build se cambiati entry/CSS/import. Salvare screenshot delle correzioni e report `PASS/FAIL/UNVERIFIED`, self-review e commit locale.

**Acceptance:** smoke e matrice browser senza problemi tecnici serious/critical o overflow non necessario; controlli principali operabili e leggibili; tutti i fix revisionabili e i limiti manuali dichiarati. L'accettazione estetica resta C1.
