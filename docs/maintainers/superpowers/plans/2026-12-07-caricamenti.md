# Caricamenti puliti Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pagine personali con lo sfondo giusto dal primo istante, carta che compare in un colpo (primo tempo) e foto che entrano in dissolvenza solo quando sono arrivate tutte (secondo tempo).

**Architecture:** Lo sfondo iniziale sta in `custom/design-system/themes.css`, linkato nella head di ogni pagina (blocca il primo disegno) e scelto con `:has()` sul contenitore della pagina. Il primo tempo è un hook `useFirstReveal` in PhotoAtlas che aspetta i segnali di "pronto" con un tetto da `performance.now()`. Il secondo tempo è un'opzione `reveal` di `FallbackImage`; il visore è nel template (`src/components/Lightbox.js`).

**Tech Stack:** React 19, Vite, Vitest + jsdom, CSS; template vanilla JS.

**Spec:** `docs/maintainers/superpowers/specs/2026-12-07-caricamenti-design.md`

## Global Constraints

- Tetto del primo tempo: 1000 ms da `performance.now()`.
- Dissolvenza del primo tempo circa 250 ms; delle foto circa 300 ms.
- Con `prefers-reduced-motion: reduce` nessuna dissolvenza.
- Niente stile inline nell'HTML (CSP); niente skeleton shimmer fuori dalla vista album.
- Nessun cambio di disposizione di album, carta, testi.
- Una foto già in cache compare subito, senza dissolvenza.
- Errori e dati mancanti: la pagina compare subito con lo stato di oggi.

## Review Focus

- Pagina aperta direttamente su un album (`/sport`): l'album si apre e non resta invisibile dietro la carta nascosta. Test in Task 2.
- Dati in errore o carta non disponibile: la pagina compare subito, senza aspettare il tetto. Test in Task 2.
- Copertina che fallisce: si vede il riquadro "copertina mancante", non un foglio vuoto per sempre. Test in Task 3.
- Visore: passando veloce da una foto all'altra, il `load` di una foto vecchia non mostra quella nuova a metà. Test in Task 4.
- Ritorno dalla cache avanti/indietro: la carta già mostrata non torna invisibile. Coperto dal fatto che il reveal non torna indietro (Task 2).

---

### Task 1: Sfondo giusto dal primo istante

**Files:**
- Modify: `custom/design-system/themes.css`
- Test: `custom/design-system/themes.test.js` (crea se manca; altrimenti aggiungi al test CSS esistente del design system)

**Interfaces:**
- Produces: nessuna API; solo CSS.

- [ ] **Step 1: test che fallisce**

```js
it('paints the page ground of its theme before the page script runs', () => {
  const css = readFileSync(new URL('./themes.css', import.meta.url), 'utf8');
  expect(css).toMatch(/html:has\(#photography-root, #contact-root\)[^{]*\{[^}]*background(-color)?:\s*#f4f0e5/);
  expect(css).toMatch(/html:has\(#software-root\)[^{]*\{[^}]*background(-color)?:\s*#111c24/);
});
```

- [ ] **Step 2:** `npx vitest run custom/design-system` → FAIL.
- [ ] **Step 3:** in `themes.css` due regole per `html:has(#photography-root, #contact-root)` e `html:has(#software-root)`, che colorano `html` e `body` con i valori di `--personal-bg` dei due temi (`#f4f0e5`, `#111c24`) scritti in chiaro: i token vivono sotto `[data-personal-theme]`, che prima di React non c'è. Un commento dice di tenerli allineati.
- [ ] **Step 4:** test → PASS.
- [ ] **Step 5:** commit `fix(caricamenti): sfondo della pagina dal primo istante`.

### Task 2: Primo tempo, la carta compare in un colpo

**Files:**
- Create: `custom/photography/useFirstReveal.js`, `custom/photography/useFirstReveal.test.js`
- Modify: `custom/photography/PhotoAtlas.jsx`, `custom/photography/photo-atlas.css`
- Test: `custom/photography/PhotoAtlas.test.jsx`

**Interfaces:**
- Produces: `useFirstReveal(ready: boolean, { capMs = 1000, now = () => performance.now() } = {}): boolean`. Diventa true quando `ready` è true o quando `now() >= capMs`; una volta true resta true.
- Produces: `.photo-atlas` ha `data-revealed` quando è visibile.

- [ ] **Step 1: test del hook** (fake timers, `now` iniettato):
  - `ready` false e `now` 200 → false; dopo 800 ms di timer → true.
  - `ready` true al primo render → true subito.
  - `now` già 1500 → true subito anche con `ready` false.
  - Passato a true, rerender con `ready` false → resta true.
- [ ] **Step 2:** FAIL; **Step 3:** implementa (un `setTimeout` per il tempo che manca al tetto, ripulito all'unmount); **Step 4:** PASS.
- [ ] **Step 5: test di PhotoAtlas**:
  - `loading` true → `.photo-atlas` senza `data-revealed`.
  - Dati pronti, geometria fornita, carte con `coverWidth`/`coverHeight`, `document.fonts` assente → `data-revealed` presente.
  - `albumsError` impostato → `data-revealed` presente (niente attesa del tetto).
  - `geometry` non valida (errore) e dati pronti → `data-revealed` presente.
  - Rotta album iniziale (`initialAlbumSlug`) → il dialogo dell'album è aperto e `.photo-atlas` ha `data-revealed` appena i dati sono pronti.
- [ ] **Step 6:** FAIL; **Step 7:** in PhotoAtlas, `ready` = `!loading` e (geometria o errore della geometria) e font pronti (`document.fonts?.ready`, senza `document.fonts` contano come pronti) e ogni carta disponibile ha la copertina con le misure o non ha copertina (con `albumsError` o `cards === null` le misure non contano). `data-revealed` va sul contenitore `.photo-atlas`.
- [ ] **Step 8: CSS:** `.photo-atlas:not([data-revealed]) { opacity: 0 }`, `transition: opacity 0.25s ease` su `.photo-atlas`; nessuna transizione con `prefers-reduced-motion: reduce`.
- [ ] **Step 9:** `npx vitest run custom/photography` → PASS; commit `feat(caricamenti): la carta compare in un colpo`.

### Task 3: Secondo tempo, copertine in dissolvenza

**Files:**
- Modify: `custom/ui/FallbackImage.jsx`, `custom/photography/AlbumPrint.jsx`, `custom/photography/photo-atlas.css`
- Test: `custom/ui/FallbackImage.test.jsx`

**Interfaces:**
- Produces: `FallbackImage` accetta `reveal?: boolean`. Con `reveal`, l'`img` ha `data-reveal="pending"` finché non è caricata e decodificata, poi `data-reveal="shown"`; se all'aggancio è già `complete` con `naturalWidth > 0`, va subito a `shown` con `data-reveal-instant`. Senza `reveal` il comportamento è quello di oggi.

- [ ] **Step 1: test che falliscono:**
  - `reveal`: `pending` all'inizio; dopo `load` e `decode()` risolto → `shown`.
  - `decode()` rifiutato → `shown` dopo il `load`.
  - immagine già completa all'aggancio (`complete` true, `naturalWidth` 10) → `shown` e `data-reveal-instant`.
  - errore di caricamento → si vede `fallback` (come oggi).
  - un nuovo `src` torna a `pending`.
  - un `onLoad` passato dal chiamante viene ancora chiamato.
- [ ] **Step 2:** FAIL; **Step 3:** implementa; **Step 4:** PASS.
- [ ] **Step 5:** `AlbumPrint` passa `reveal` alla copertina. CSS: `img[data-reveal='pending'] { opacity: 0 }`, transizione opacity 0.3s su `img[data-reveal]` salvo `[data-reveal-instant]` e movimento ridotto; il riquadro della copertina ha come fondo un tono della carta (`--personal-chart-paper-line` o simile dai token) mentre aspetta.
- [ ] **Step 6:** `npx vitest run custom` → PASS; commit `feat(caricamenti): copertine in dissolvenza a foto intera`.

### Task 4 (template): foto del visore in dissolvenza

**Repo:** PhotoPortfolioTemplate, ramo `feat/visore-dissolvenza` da `origin/main`.

**Files:**
- Modify: `src/components/Lightbox.js`, `src/styles/lightbox.css`, `docs/upgrading.md`
- Test: `src/components/Lightbox.test.js`

**Interfaces:**
- Produces: `.lightbox__img` ha `data-loading` dal momento in cui cambia `src` fino a `load` + `decode()` della stessa sorgente; niente `data-loading` se la foto è già completa subito dopo aver impostato `src`.

- [ ] **Step 1: test che falliscono:**
  - apertura → `data-loading` presente; `load` → assente.
  - passando alla foto successiva prima del `load` della prima, il `load` della prima non toglie `data-loading`.
  - `close()` toglie `data-loading`.
- [ ] **Step 2:** FAIL; **Step 3:** implementa (controlla che `imgEl.src` sia ancora quello atteso prima di togliere l'attributo); **Step 4:** PASS.
- [ ] **Step 5:** CSS: `.lightbox__img[data-loading] { opacity: 0 }`, transizione 0.3s, niente con movimento ridotto. Nota in `docs/upgrading.md`.
- [ ] **Step 6:** `npm run lint && npm test && ALLOW_PLACEHOLDER_CSP=1 npm run build` (con il `wrangler.json` locale spostato) → verde; commit, push, link PR.
- [ ] **Step 7 (sito):** merge di `upstream/feat/visore-dissolvenza` nel ramo del sito; `npx vitest run src/components` → PASS.

### Task 5: Collaudo

- [ ] Build e `wrangler dev --local`; filmstrip con rete "Fast 3G" a 1440×900 e 390×844 su `/fotografia`, `/contatti`, `/software`: nessun fotogramma scuro sulle pagine chiare, la carta compare in un colpo entro il tetto, nessuna copertina a metà.
- [ ] Rotta album diretta (`/sport` dalla seed) e movimento ridotto.
- [ ] `PUBLIC_SITE_ORIGIN=https://davidetarsi.com npm run ci:build` → verde. Push, link PR.
