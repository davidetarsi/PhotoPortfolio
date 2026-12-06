# Carta nautica segnata e anteprima di condivisione — piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/fotografia` si legge subito come una carta nautica segnata con gli album, e il link condiviso mostra un'anteprima 1200×630 fatta dalla stessa carta.

**Architecture:** Il disegno resta nei componenti di `custom/photography/`: ritagli e cartiglio con uno strappo deterministico, un livello SVG sopra la carta per rotta, linee della rosa e simboli, profondità generate con la geometria. L'anteprima è una pagina interna resa da Playwright con un comando, salvata in `public/og/` con la firma dei suoi ingressi; `og:check` in `prebuild` ferma la build se è vecchia. `og:image` delle pagine singole arriva da una piccola estensione del template.

**Tech Stack:** React 19, Vite, Vitest + Testing Library (jsdom), Playwright (solo per generare e per il collaudo), d3-contour già usato da `atlas:build`.

**Spec:** `docs/maintainers/superpowers/specs/2026-12-06-carta-nautica-design.md`

## Global Constraints

- PR del sito su `staging`; PR del template su `main` di PhotoPortfolioTemplate (workspace `/srv/claude/workspaces/PhotoPortfolioTemplate`). Mai commit su `main`.
- CSP: `font-src 'self'`, `style-src 'self'`: nessuna risorsa esterna a runtime, il font a mano va impacchettato con `@fontsource`.
- Niente legenda, niente bordo graduato a scacchi; la carta notturna blu non si usa.
- Rotazioni dei ritagli entro ±3°; strappo del cartiglio con ampiezza circa 0,4 di quella degli album.
- Anteprima: JPEG 1200×630, sotto i 300 KB, nessun album/link/menu/quota di profondità; rotta da (565, 455), controlli (745, 440) e (605, 50), a (895, 34), un punto rosso a ogni estremo.
- Accessibilità di oggi invariata: menu `button` "Menu", album link con le etichette di oggi, decori `aria-hidden`; nessuna animazione nuova con `prefers-reduced-motion: reduce`.
- Telefono a 360 px e zoom 200% senza tagli né sovrapposizioni.
- Ogni commit solo se `npm run ci:build` passa (`if npm run ci:build; then git commit …; fi`).

## Review Focus

1. Ritagli ruotati sul telefono (360 px): nastro, ombra e titolo non devono uscire dal palco né essere tagliati dallo strappo → test CSS in Task 3, controllo visivo in Task 9.
2. Album con titolo lunghissimo o senza descrizione: il titolo a mano va a capo dentro il foglio → test in Task 3.
3. Zero, uno o cinque album in evidenza: niente rotta / solo il cerchio / catena 1→5 → test in Task 5.
4. Font caricati in ritardo: la rotta segue l'impaginazione aggiornata (si ricalcola da `placedRects`) → test in Task 5.
5. Anteprima vecchia: cambiare carta, nome o bio senza `og:build` deve fermare la build con il messaggio giusto → test in Task 7.

---

### Task 1: Template — `image` sulle pagine singole

Nel workspace del template, ramo `feat/immagine-pagine` da `origin/main`.

**Files:**
- Modify: `src/build/customPages.js` (validateCustomPages), `src/build/customPagesPlugin.js` (ramo `single`)
- Test: `src/build/customPages.test.js`, `src/build/customPagesPlugin.test.js`
- Docs: `docs/pages.md`, `docs/upgrading.md`

**Interfaces:**
- Produces: una pagina singola può avere `image: string` (percorso che inizia con `/` o URL `https:`); l'oggetto normalizzato ha `image` (o `undefined`). Il plugin chiama `injectPublicPageSeo(source, { origin, path, image: page.image })` solo se `page.image !== undefined`.

- [ ] **Step 1: test che falliscono**

```js
it('keeps the image of a single page', () => {
  const [page] = validateCustomPages([{ path: '/archivio', html: 'custom/pages/a.html', image: '/og/a.jpg' }], { fileExists: () => true });
  expect(page.image).toBe('/og/a.jpg');
});
it('rejects an image that is not a non-empty string', () => {
  expect(() => validateCustomPages([{ path: '/a', html: 'custom/pages/a.html', image: 3 }], { fileExists: () => true }))
    .toThrow(/"\/a": image must be a site path or an https URL/);
});
it('rejects an image on a collection', () => {
  expect(() => validateCustomPages([{ path: '/p/:slug', html: 'custom/pages/p.html', entries: [], image: '/x.jpg' }], { fileExists: () => true }))
    .toThrow(/only single pages take image/);
});
// customPagesPlugin.test.js
it('writes the absolute og:image of a single page', async () => {
  // page { kind:'single', path:'/archivio', html:'custom/pages/a.html', outFile:'archivio.html', image:'/og/a.jpg' }
  // bundle with <meta property="og:image" content="old.jpg"> in head, publicSiteOrigin 'https://example.com'
  expect(emitted).toContain('<meta property="og:image" content="https://example.com/og/a.jpg">');
  expect(emitted.match(/og:image/g)).toHaveLength(1);
});
```

- [ ] **Step 2:** `npx vitest run src/build/customPages.test.js src/build/customPagesPlugin.test.js` → FAIL sulle quattro.
- [ ] **Step 3:** implementa; messaggi esatti come nei test. Una stringa vuota o di soli spazi è rifiutata.
- [ ] **Step 4:** stesso comando → PASS; poi `ALLOW_PLACEHOLDER_CSP=1 npm run build` e `npm test`.
- [ ] **Step 5:** docs: in `docs/pages.md` un esempio `{ path: '/archive', html: 'custom/pages/archive.html', image: '/og/archive.jpg' }` e la riga "Senza PUBLIC_SITE_ORIGIN resta il percorso relativo"; in `docs/upgrading.md` una voce "Immagine di condivisione delle pagine singole". Commit, push, link PR verso `main`.

### Task 2: Strappo, inclinazione e font a mano

**Files:**
- Create: `custom/photography/paper/torn.js`, `custom/photography/paper/torn.test.js`
- Modify: `package.json` (dipendenza `@fontsource/caveat` 500 e 700), la configurazione font del sito dove sono già Fraunces/Sora/IBM Plex Mono, `custom/design-system/tokens.css` (`--personal-font-hand`)

**Interfaces:**
- Produces: `seedOf(text: string): number` (intero positivo, stabile); `tornOutline(seed: number, amp = 1): string` (`polygon(...)` sui quattro lati, tutte le coordinate tra 0% e 100%, rientranza massima `2.6% * amp`); `tiltOf(seed: number): number` (gradi in [-3, 3], due decimali).

- [ ] **Step 1: test**

```js
it('gives the same outline for the same seed and a different one for another', () => {
  expect(tornOutline(seedOf('sport'))).toBe(tornOutline(seedOf('sport')));
  expect(tornOutline(seedOf('sport'))).not.toBe(tornOutline(seedOf('around-the-world')));
});
it('keeps every point inside the box, closer to the edge with a smaller amplitude', () => {
  const points = s => [...s.matchAll(/([\d.]+)% ([\d.]+)%/g)].map(m => [+m[1], +m[2]]);
  const inset = s => Math.max(...points(s).map(([x, y]) => Math.min(x, y, 100 - x, 100 - y)));
  for (const p of points(tornOutline(7))) p.forEach(v => expect(v).toBeGreaterThanOrEqual(0) && expect(v).toBeLessThanOrEqual(100));
  expect(inset(tornOutline(7))).toBeLessThanOrEqual(2.6);
  expect(inset(tornOutline(7, 0.4))).toBeLessThanOrEqual(1.04);
});
it('tilts between -3 and 3 degrees', () => {
  for (const slug of ['a', 'sport', 'around-the-world', 'x'.repeat(80)]) expect(Math.abs(tiltOf(seedOf(slug)))).toBeLessThanOrEqual(3);
});
it('seeds with a positive integer, also for the empty string', () => {
  expect(Number.isInteger(seedOf(''))).toBe(true);
  expect(seedOf('')).toBeGreaterThan(0);
});
```

- [ ] **Step 2:** `npx vitest run custom/photography/paper/torn.test.js` → FAIL (modulo mancante).
- [ ] **Step 3:** implementa con lo stesso generatore di `menu/paper-fold.js` (Park–Miller); il lato superiore e inferiore 22 punti, i laterali 26. Aggiungi il font e il token.
- [ ] **Step 4:** test → PASS. Commit.

### Task 3: Album come ritagli col nastro

**Files:**
- Modify: `custom/photography/AlbumPrint.jsx`, `custom/photography/photo-atlas.css`
- Test: `custom/photography/AlbumPrint.test.jsx`, `custom/photography/photo-atlas.css.test.js`

**Interfaces:**
- Consumes: `seedOf`, `tornOutline`, `tiltOf` (Task 2).
- Produces: dentro `.photo-atlas__marker` un `.photo-atlas__paper` con `style.clipPath = tornOutline(seedOf(slug))` e `--print-tilt: <tiltOf>deg`, preceduto da `<span class="photo-atlas__tape" aria-hidden="true">`. La rotazione sta sul foglio, **mai** sul `.photo-atlas__marker`: i rettangoli misurati dalle sonde e quelli applicati in linea restano uguali. Le sonde hanno lo stesso markup.

- [ ] **Step 1: test**

```js
it('draws the print as a torn sheet held by tape, the same for the same album', () => {
  const a = render(<AlbumPrint card={card} />).container;
  const paper = a.querySelector('.photo-atlas__paper');
  expect(paper.style.clipPath).toMatch(/^polygon\(/);
  expect(a.querySelector('.photo-atlas__tape').getAttribute('aria-hidden')).toBe('true');
  const first = paper.style.clipPath; cleanup();
  expect(render(<AlbumPrint card={card} />).container.querySelector('.photo-atlas__paper').style.clipPath).toBe(first);
});
it('tilts the sheet, not the print the layout measures', () => {
  const { container } = render(<AlbumPrint card={card} style={{ left: '4px' }} />);
  expect(container.querySelector('.photo-atlas__marker').style.transform).toBe('');
  expect(container.querySelector('.photo-atlas__paper').style.getPropertyValue('--print-tilt')).toMatch(/deg$/);
});
it('keeps the link label and the cover of today', () => { /* aria-label e alt invariati rispetto ai test esistenti */ });
// photo-atlas.css.test.js
it('writes album titles by hand and lets long titles wrap inside the sheet', () => {
  expect(css).toMatch(/\.photo-atlas__album-title\s*\{[^}]*font[^}]*var\(--personal-font-hand\)/s);
  expect(css).toMatch(/\.photo-atlas__album-title\s*\{[^}]*overflow-wrap:\s*anywhere/s);
});
it('rotates the sheet and shades the print, so the torn edge keeps its shadow', () => {
  expect(css).toMatch(/\.photo-atlas__paper\s*\{[^}]*rotate:\s*var\(--print-tilt/s);
  expect(css).toMatch(/\.photo-atlas__marker\s*\{[^}]*filter:\s*drop-shadow\(/s);
});
it('keeps the paper still for whoever asked for less motion', () => { /* nessuna transition sul foglio dentro reduced-motion */ });
```

- [ ] **Step 2:** `npx vitest run custom/photography/AlbumPrint.test.jsx custom/photography/photo-atlas.css.test.js` → FAIL sui nuovi.
- [ ] **Step 3:** implementa. Il padding del foglio contiene lo strappo (rientranza max 2,6%): testo e foto mai sotto il bordo strappato. `box-shadow` del marker sostituita da `filter: drop-shadow` (il clip-path taglia le ombre). Aggiorna i test CSS che oggi cercano `border`/`box-shadow` sul marker, motivando nel commit.
- [ ] **Step 4:** stessi test → PASS, poi `npx vitest run custom/photography`. Commit.

### Task 4: Cartiglio di carta e rosa dei venti come menu

**Files:**
- Modify: `custom/photography/PhotoAtlas.jsx` (intestazione), `custom/photography/AtlasArtwork.jsx` (`CompassArtwork`), `custom/photography/photo-atlas.css`
- Test: `custom/photography/PhotoAtlas.test.jsx`, `custom/photography/photo-atlas.css.test.js`

**Interfaces:**
- Consumes: `tornOutline` (Task 2). Seme del cartiglio: costante `CARTOUCHE_SEED = 311`, ampiezza `0.4`.
- Produces: `.photo-atlas__chart-heading` con `style.clipPath = tornOutline(311, 0.4)` su un foglio interno (il nastro `::before` resta fuori dal clip); `CompassArtwork` con 8 punte (`.photo-atlas__compass-point` ×8), corona di 64 tacche, lettera N (`<text>` "N"). Pulsante invariato: `button[data-compass-menu]` con testo "Menu".

- [ ] **Step 1: test**

```js
it('draws the title block as a sheet of paper with a light tear, under its tape', () => { /* clip-path polygon sul foglio interno; occhiello, nome e bio di oggi presenti */ });
it('draws the menu as a full compass rose with eight points and the north', () => {
  const svg = render(<CompassArtwork />).container.querySelector('svg');
  expect(svg.querySelectorAll('.photo-atlas__compass-point')).toHaveLength(8);
  expect(svg.textContent).toContain('N');
  expect(svg.getAttribute('aria-hidden')).toBe('true');
});
it('keeps the menu a button named Menu', () => { /* getByRole('button', { name: 'Menu' }) */ });
// CSS: rosa più grande di oggi
it('draws the compass bigger than the old 4.25rem', () => {
  expect(css).toMatch(/\.photo-atlas__compass-artwork\s*\{[^}]*width:\s*clamp\(\s*5\.5rem,[^)]*,\s*8rem\)/s);
});
it('gives the title block no box border, the paper edge is the border', () => { /* niente border sulla .photo-atlas__chart-heading */ });
```

- [ ] **Step 2:** `npx vitest run custom/photography/PhotoAtlas.test.jsx custom/photography/photo-atlas.css.test.js` → FAIL.
- [ ] **Step 3:** implementa. La rosa usa i token di inchiostro della carta; dimensione sul telefono `clamp(5.5rem, …, 8rem)` senza coprire gli album (il rettangolo riservato `compass` cresce con lei).
- [ ] **Step 4:** PASS + `npx vitest run custom/photography`. Commit.

### Task 5: Rotta rossa e linee della rosa

**Files:**
- Create: `custom/photography/chart/route.js`, `custom/photography/chart/route.test.js`, `custom/photography/chart/ChartMarks.jsx`, `custom/photography/chart/ChartMarks.test.jsx`
- Modify: `custom/photography/geo/useReservedRects.js` (aggiunge `id`), `custom/photography/PhotoAtlas.jsx` (monta `ChartMarks`), `custom/photography/photo-atlas.css`

**Interfaces:**
- Consumes: `placedRects` di `PhotoAtlas` (`{slug,left,top,width,height}` in coordinate del palco), `reservedRects` con `id` (`data-atlas-reserved`: `intro`, `compass`, `all-series`).
- Produces:
  - `routePoints(rects, stage: {width,height}): Array<{x,y}>` — centro del lato inferiore + 18 px, dentro il palco con 12 px di margine, nell'ordine di `rects`.
  - `routePath(points): string` — `''` con meno di 2 punti; tra `a` e `b`: `C a.x+(b.x-a.x)*0.4,a.y+H*0.12 b.x-(b.x-a.x)*0.4,b.y+H*0.12 b.x,b.y`.
  - `rhumbLines(center: {x,y}, stage, count = 32): Array<{x1,y1,x2,y2,major:boolean}>` — `major` ogni 4.
  - `<ChartMarks stageSize placedRects reservedRects />`: un `svg.photo-atlas__marks` `aria-hidden`, sotto album e cartiglio (z-index tra carta e album). Rotta tratteggiata `var(--personal-chart-pencil)` (#a2271b), cerchio a mano e numero (font a mano) per ogni punto; rombi dal centro del rettangolo `compass`.

- [ ] **Step 1: test**

```js
it('places one point under each print, inside the stage, in order', () => {
  expect(routePoints([{ left: 10, top: 10, width: 100, height: 120 }, { left: 300, top: 40, width: 100, height: 120 }], { width: 600, height: 400 }))
    .toEqual([{ x: 60, y: 148 }, { x: 350, y: 178 }]);
});
it('keeps a point inside the stage when the print touches the bottom', () => {
  expect(routePoints([{ left: 0, top: 300, width: 40, height: 100 }], { width: 600, height: 400 })[0]).toEqual({ x: 20, y: 388 });
});
it('draws no line for zero or one album', () => { expect(routePath([])).toBe(''); expect(routePath([{ x: 1, y: 1 }])).toBe(''); });
it('draws 32 rhumb lines, one major every four', () => {
  const lines = rhumbLines({ x: 0, y: 0 }, { width: 100, height: 100 });
  expect(lines).toHaveLength(32); expect(lines.filter(l => l.major)).toHaveLength(8);
});
// ChartMarks.test.jsx
it('chains five albums with numbered circles 1 to 5', () => { /* 5 rect → path con 4 "C", testi "1".."5" */ });
it('marks one album with a circle and no line', () => { /* nessun path della rotta, un cerchio */ });
it('draws nothing of the route with no albums, but keeps the rhumb lines', () => {});
it('follows the layout when the prints move', () => { /* rerender con rect diversi → d cambia */ });
// useReservedRects: espone id
it('names each reserved box with its data-atlas-reserved value', () => {});
```

- [ ] **Step 2:** `npx vitest run custom/photography/chart custom/photography/geo` → FAIL.
- [ ] **Step 3:** implementa e monta `ChartMarks` dentro `renderSeries` prima di `AlbumComposition`.
- [ ] **Step 4:** PASS + `npx vitest run custom/photography`. Commit.

### Task 6: Profondità in mare e simboli nautici

**Files:**
- Modify: `scripts/maps/build-bathymetry.js` (aggiunge `soundings`), `custom/photography/geo/schema.js` (`soundings` facoltativo), `custom/photography/geo/generated/atlas-geometry.json` (rigenerato con `npm run atlas:build`), `custom/photography/AtlasArtwork.jsx`, `custom/photography/photo-atlas.css`
- Create: `custom/data/chart-marks.config.js`
- Test: `scripts/maps/build-bathymetry.test.js`, `custom/photography/geo/schema` (test esistenti di `isAtlasGeometry`), `custom/photography/AtlasArtwork.test.jsx`

**Interfaces:**
- Produces:
  - `soundings: Array<{x,y,depth}>` nella geometria: vertici d'acqua valida presi a passo fisso `SOUNDING_STRIDE` su righe e colonne (righe dispari spostate di mezzo passo), `depth` intero arrotondato. Obiettivo 80–160 numeri nel riquadro; deve restare sotto `GEOMETRY_GZIP_LIMIT` (`npm run atlas:check` e il controllo del budget passano).
  - `chartMarks`: `[{ kind: 'lighthouse'|'anchorage'|'rock'|'wreck', at: [lon, lat], label?: string }]`, punti scelti sulla carta vera (costa marchigiana, isole croate) dentro la vista di default (`focus [13.9, 43.82]`, `zoom 2`). Faro: etichetta solo se la caratteristica reale è verificata, altrimenti nessuna.
  - In `AtlasArtwork`, nel livello geografico: `<g class="photo-atlas__soundings">` con `<text data-sounding>` (nascosti come le etichette di profondità quando toccano album o aree riservate) e `<g class="photo-atlas__marks">` con i simboli proiettati da `projectPosition`. Scala in miglia sotto il cartiglio, in `ChartMarks` (1 miglio = 1/60° di latitudine al centro della vista).

- [ ] **Step 1: test**

```js
it('writes rounded soundings on valid water only, on a fixed stride', () => { /* griglia piccola con terra e acqua: nessun sounding su terra, depth interi */ });
it('accepts a geometry without soundings and rejects malformed ones', () => {
  expect(isAtlasGeometry(withoutSoundings)).toBe(true);
  expect(isAtlasGeometry({ ...valid, soundings: [{ x: 1, y: 1, depth: -3 }] })).toBe(false);
});
it('draws soundings and marks, hidden from assistive tech', () => {});
it('hides a sounding that falls under a print', () => {});
it('keeps every chart mark inside the default view', () => { /* projectPosition + fitAtlasViewport 1440×900 */ });
```

- [ ] **Step 2:** test → FAIL. **Step 3:** implementa, poi `npm run atlas:build` e `npm run atlas:check`. **Step 4:** PASS + `npx vitest run custom/photography scripts/maps`. Commit (geometria rigenerata nello stesso commit).

### Task 7: Anteprima di condivisione statica

**Files:**
- Create: `custom/photography/og/share.html`, `custom/photography/og/share-entry.jsx`, `custom/photography/og/ShareCard.jsx`, `custom/photography/og/share-card.css`, `custom/photography/og/ShareCard.test.jsx`, `scripts/og/share-image.js`, `scripts/og/share-image.test.js`, `public/og/carta-nautica.jpg`, `public/og/carta-nautica.json`
- Modify: `package.json` (`og:build`, `og:check`; `prebuild` aggiunge `&& npm run og:check`)

**Interfaces:**
- Consumes: `AtlasArtwork`, `fitAtlasViewport` con `atlasMapViewConfig`, `tornOutline(311, 0.4)`, `CompassArtwork` o la stessa rosa in grande, `siteConfig.name`/`bio`, l'occhiello dei testi.
- Produces:
  - `<ShareCard geometry site />`: riquadro fisso 1200×630 con `data-share-ready` quando la geometria è disegnata e i font caricati. Cartiglio a `left: 6%`, `top: 30%`, inclinato −0.8°, con occhiello, nome, bio e `davidetarsi.com` in rosso; rosa centrata a (960, 353) raggio 227 con alone chiaro (opacità 0,35, raggio 265); rotta `M565,455 C745,440 605,50 895,34`, tratteggio 10/8, spessore 2,6, punti di raggio 4,5. Nessun `[data-depth-label]` visibile, nessun link.
  - `shareInputs(root): Promise<Record<string,string>>` → contenuti di geometria, file in `custom/photography/og/`, `AtlasArtwork.jsx`, `paper/torn.js`, e i valori `name`, `bio`, occhiello. `inputsHash(inputs): string` sha256 del JSON ordinato.
  - CLI: `node scripts/og/share-image.js` (avvia Vite in dev, apre `/custom/photography/og/share.html` con Playwright 1200×630, attende `[data-share-ready]`, salva JPEG qualità 82 e il JSON `{ inputsHash }`); `--check` confronta solo la firma, esce 1 con `Anteprima di condivisione non aggiornata: npm run og:build.` La pagina interna non è in `pages.config.js`: non finisce in `dist`.

- [ ] **Step 1: test**

```js
it('frames the chart with the title block, the big rose and the one-curve route', () => {
  const { container } = render(<ShareCard geometry={fixtureGeometry} site={{ name: 'Davide Tarsi', bio: 'Fotografo sportivo e di viaggio.' }} />);
  expect(container.querySelector('[data-share-route]').getAttribute('d')).toBe('M565,455 C745,440 605,50 895,34');
  expect(container.textContent).toContain('davidetarsi.com');
  expect(container.querySelectorAll('a')).toHaveLength(0);
  expect(container.querySelectorAll('[data-depth-label]:not([visibility="hidden"])')).toHaveLength(0);
});
it('changes the signature when the name, the bio or the chart change', () => {});
it('stops the check with the command to run when the image is stale', async () => {
  await expect(checkShareImage({ stored: { inputsHash: 'old' }, current: 'new' })).resolves.toEqual({ ok: false, message: 'Anteprima di condivisione non aggiornata: npm run og:build.' });
});
it('passes the check when the signature matches', () => {});
```

- [ ] **Step 2:** test → FAIL. **Step 3:** implementa; `PLAYWRIGHT_BROWSERS_PATH=/srv/claude/workspaces/qa-browser/ms-playwright npm run og:build` con `chromiumSandbox: false`. **Step 4:** PASS, `npm run og:check` → OK, il JPEG è 1200×630 e < 300 KB (`file` o `sharp().metadata()`). Guarda il JPEG e confrontalo con la versione 10 delle bozze. Commit.

### Task 8: `og:image` di fotografia e contatti

Dopo che Davide ha unito la PR del Task 1: unisci `main` del template nel ramo (come le sincronizzazioni precedenti, `sync/...` se conviene un ramo a parte).

**Files:**
- Modify: `custom/pages.config.js` (`image: '/og/carta-nautica.jpg'` su `/fotografia` e `/contatti`), `custom/pages/fotografia.html`, `custom/pages/contatti.html` (tolgono `og:image` con `{{SITE_IMAGE}}`)
- Test: `src/personal-config.test.js`

- [ ] **Step 1: test**

```js
it('shares fotografia and contatti with the chart preview that exists in public/og', () => {
  for (const path of ['/fotografia', '/contatti']) expect(pages.find(p => p.path === path).image).toBe('/og/carta-nautica.jpg');
  expect(existsSync('public/og/carta-nautica.jpg')).toBe(true);
});
```
e nella build con `PUBLIC_SITE_ORIGIN=https://davidetarsi.com`: `dist/fotografia.html` contiene `<meta property="og:image" content="https://davidetarsi.com/og/carta-nautica.jpg">`, una sola volta.

- [ ] **Step 2:** FAIL. **Step 3:** implementa. **Step 4:** PASS + `npm run ci:build`. Commit.

### Task 9: Collaudo visivo e consegna

- [ ] `npm run photography:preview` e Playwright (`chromiumSandbox: false`): schermate a 1440×900, 1024×768, 390×844, 360×740, zoom 200%, `prefers-reduced-motion: reduce`; con 0, 1, 2 e 5 album in evidenza (fixture). Controlla i punti del Review Focus.
- [ ] Manda a Davide le schermate (artifact delle bozze o file) e il link della PR verso `staging`. Script temporanei nel repo, cancellati prima del commit.
- [ ] Revisione finale del ramo come da executing-plans; ledger in `.superpowers/sdd/`.
