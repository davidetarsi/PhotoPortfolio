# Pagina Software Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the public `/software` page, fed by the projects of the dashboard, with its own menu and the
animated passage from the photography page.

**Architecture:** the template's Worker learns that a collection can have pages (head, 404, sitemap).
In the site, the logic of the menu, of the overlay history and of the filter leaves the photography
folder and is shared; the software page is a React page like the chart. The passage is a canvas layer
on the photography page, loaded when the menu opens: it covers the chart, then the browser changes page.

**Tech stack:** React 19, Vite 8, Cloudflare Workers + R2, Vitest, Playwright (Chromium, WebKit).

**Spec:** `docs/design/pagina-software.md`. **Visual reference:** `docs/design/pagina-software/prova.html`
(the approved mock without its photos; open it in a browser).

## Global constraints

- `/fotografia` and the albums must not change look or behaviour, except the Software entry and the passage.
- `custom/` imports the template only through `/src/api/index.js` and `/src/dashboard/extension.js`.
- Public CSP is `style-src 'self'`: no `style="…"` or `<style>` in HTML or SVG markup. React `style` props
  and `element.style` are fine.
- Project texts are always text, never HTML. Interface copy lives in `custom/texts.it.js`.
- Commits by `VPS Agent`, with the attribution lines; never on `main`, never a forced push.
- Nothing of this branch goes to `staging` before part 1 is on `main`.
- `prefers-reduced-motion: reduce`: everything appears already built, no passage.
- Touch targets at least 44 px; pills only for things that can be pressed.
- At most 3 featured projects; titles up to 40 characters (`LIMITS` in `custom/software/data/collection.js`).

## Review focus

- The menu entry is pressed before the data of the other page has arrived: plain page change, no half passage.
- "Back" to a chart left covered (back/forward cache): the chart shows at once, usable.
- Preview: opening and closing a project keeps `?preview=1`, so the reload after a save still reads the draft.
- A published document that breaks today's rules, or R2 failing: `/software` and `/software/x` answer 200 as built.
- A 40-character title, or one long word, on the 150 px chip of a phone: it stays inside the chip.

## File map

| Where | Files |
| --- | --- |
| Template | `src/worker/collection-pages.js` (new); `collections.js`, `create-worker.js`, `sitemap.js`, `page-meta.js`, `src/providers/data.js`, `src/api/index.js`, docs |
| Shared by the two pages | `custom/navigation/SiteMenu.jsx`, `overlay/overlay-history.js`, `overlay/useOverlayNavigation.js`, `useAddressFilter.js`, `passage/` |
| Software page | `custom/software/entry.jsx`, `SoftwarePage.jsx`, `ProjectList.jsx`, `ProjectOverlay.jsx`, `software-page.css`, `data/public.js`, `data/pages.js`, `board/` |

---

## Part A — the passage, tried on its own

### Task 1: isolated test of the passage (throwaway)

**Files:** scratchpad only, folder `passage-spike/`. Nothing is committed except the results, in the spec.

- [x] **Step 1:** two bare pages served by a small local server: page 1 shows a screenshot of the chart, page 2
      the board. On page 1 one canvas covers the chart (drawing below), then `location.assign(page 2)`.
      The background is pre-rendered once on an offscreen canvas; each tile is a `drawImage` of its region.
- [x] **Step 2:** use the times of the mock: trace start `0.08 + a·1.35 s`, `a = 0.85·d`; length
      `b·1.35 s`, `b = clamp(0.2, L/R·1.1, 0.42)`; tile at `0.22 + d·1.15 s` for `0.07 s`; chip at
      `0.35 + d·1.15 s`; `d` = distance from the menu button / farthest corner `R`. Traces cool down in
      `0.45 s`, starting `0.15 s` after they are drawn. The whole passage lasts 2.2 s.
- [x] **Step 3:** measure on Chromium and WebKit, 390×750 at scale 2 and 1280×800; on Chromium also with the
      CPU slowed 4×. Record frames, worst frame, and a video across the page change.
      Pass: at 4× at least 45 frames per second on average and no frame over 100 ms; no frame of a different
      background colour between the two pages.
- [x] **Step 4:** if the change of page flashes, try in this order: `blocking="render"` on the module script of
      page 2; then a cross-document view transition with no animation. Keep the first that passes in both engines.
- [x] **Step 5:** write the numbers and the chosen way in the spec, commit
      `docs: esito della prova del passaggio`. **If it does not pass, stop and show Davide.**

---

## Part B — template (repo `PhotoPortfolioTemplate`, branch `feat/collection-pages`, PR to `main`)

### Task 2: a collection can have pages

**Files:** create `src/worker/collection-pages.js` + test; modify `collections.js`, `create-worker.js`,
`sitemap.js`, `page-meta.js` and their tests; `docs/dashboard-extensions.md`, `docs/upgrading.md`.

**Produces:**

- optional collection fields `pageFile: string` (`'/recipes.html'`), `pagePaths: string[]`
  (`['/recipes', '/recipes/:slug']`), `pages(doc) → [{ path, title, description, photo: {slug, name} | null }]`;
- `serveCollectionPage(env, url, pathname, collections) → Promise<Response | null>`, null when no collection
  owns the path;
- `collectionPagePaths(bucket, collections) → Promise<string[]>`, never rejects.

- [ ] **Step 1: failing tests** in `collection-pages.test.js`, on a made-up `recipes` collection:

```js
it('fills title, description, image and address of a page from the published document');
// /recipes/bread → 200, <title>Bread — Site</title>, description, og:url and canonical
// https://example.com/recipes/bread, og:image https://photos.test/_collections/recipes/bread/a.webp,
// Cache-Control: no-cache, no ETag
it('keeps the built image when the page has no photo');
it('uses the bio when the description is empty');
it('answers 404 with the page for an address the document does not have'); // /recipes/none
it('reads nothing published as the empty document'); // /recipes → 200, /recipes/bread → 404
it.each(['bucket error', 'broken JSON', 'document refused by validate'])(
  'serves the page as built, 200, on %s');
it('serves the preview as built, noindex, without reading the bucket'); // ?preview=1
it('answers null for paths no collection owns'); // /recipes/a/b, /other
it('serves a trailing slash like the address without it');
```

  In `collections.test.js`: start-up error when only some of the three fields are there, when `pageFile` is not
  `/name.html`, when a `pagePaths` entry is not `/name` or `/name/:slug`. In `sitemap.test.js`: the pages of a
  collection are listed once, sorted with the others; with an unreadable document the sitemap still answers 200.
- [ ] **Step 2:** `npx vitest run src/worker` → the new tests fail.
- [ ] **Step 3: implement.** In `dispatch`, after `TEMPLATE_ROUTES.pages` and before `servePageWithLiveHead`.
      `rewriteHead` leaves the tag as built when `meta.image` is `undefined` (an empty string still removes it).
      Canonical follows the rule of the albums (`PUBLIC_SITE_ORIGIN`). `handleSitemapRequest(request, env, { collections = [] } = {})`.
      Only paths matching `pagePaths` are accepted from `pages(doc)`.
- [ ] **Step 4:** `npm run lint && npm test` → all green, existing tests untouched.
- [ ] **Step 5: docs and commit.** Three rows in the "A collection" table, the note that the path goes in
      `run_worker_first`, one entry in `docs/upgrading.md`. Commit `feat(worker): a collection can have its own pages`.

### Task 3: public pages read a collection

**Files:** modify `src/providers/data.js`, `src/api/index.js`, `data.test.js`, `data.preview.test.js`,
`docs/dashboard-extensions.md`.

**Produces, from `/src/api/index.js`:**

- `fetchCollection(name, validate) → Promise<{ok: true, data} | {ok: false, error}>`; errors as `fetchSite`;
- `collectionPhotoUrl(r2PublicUrl, collection, slug, name) → string`;
- `isPreview() → boolean`.

- [ ] **Step 1: failing tests.** Published: reads `/api/data/collections/recipes`; 404 → `NOT_FOUND`; refused by
      `validate` → `MALFORMED`; photo `https://photos.test/_collections/recipes/bread/a.webp`. Preview: reads
      `/api/admin/draft/collections/recipes`; photo
      `<origin>/api/admin/preview/photo/collections/recipes/bread/a.webp`.
- [ ] **Step 2:** `npx vitest run src/providers src/api` → fail. **Step 3:** implement. **Step 4:** full suite, lint,
      `ALLOW_PLACEHOLDER_CSP=1 npm run build` → green.
- [ ] **Step 5:** commit `feat(api): public pages can read a collection`, push, send Davide the PR link. After the
      merge: `git merge upstream/main` on `feat/pagina-software`, full suite, entry in `docs/upstream-sync-log.md`.

---

## Part C — site (branch `feat/pagina-software`)

### Task 4: photographs of the photography page before touching it

- [ ] **Step 1:** with `scripts/photography-preview-server.js` and 5 albums, capture chart, open menu, open album
      and catalogue at 390×844, 768×1024, 1440×900, in Chromium, animations finished. Keep them in the scratchpad
      with the script `compare.js`, which compares pixels and prints the share that differs.
- [ ] **Step 2:** run it twice on the same code → 0 differences. Otherwise make the capture stable first.

### Task 5: the menu logic, shared

**Files:** create `custom/navigation/SiteMenu.jsx` + test, `custom/navigation/motion.js`; modify `PhotoAtlas.jsx`, `menu/paper-fold.js`.

**Produces:**
`<SiteMenu id title theme onClose buttonRef closeMs className linksClassName onOpened decoration onNavigate />`;
`onOpened(dialog) → cleanup` runs before paint; `decoration` is a node behind the entries, `aria-hidden`;
`onNavigate(item, event)` runs on a plain click and may `preventDefault()`. `menuMotion()` moves to `motion.js`
and is re-exported by `paper-fold.js`.

- [ ] **Step 1: failing tests** `SiteMenu.test.jsx`: entries and current page from `navigationItems`; a disabled entry
      is text; Esc, × and backdrop set `data-closing` and call `onClose` after `closeMs`; without motion at once;
      focus returns to the button; `onNavigate` is not called with Ctrl, Cmd or the middle button; the cleanup of
      `onOpened` runs on unmount.
- [ ] **Step 2:** fail. **Step 3:** move the logic of `AtlasMenu` as it is; `PhotoAtlas` passes the fold as `onOpened`.
- [ ] **Step 4:** `npx vitest run custom` with `PhotoAtlas.test.jsx` and `paper-fold.test.js` **unchanged** → green;
      `compare.js` → 0 differences.
- [ ] **Step 5:** commit `refactor: la logica del menu serve a due pagine`.

### Task 6: overlay history and filter, shared

**Files:** create `custom/navigation/overlay/overlay-history.js`, `overlay/useOverlayNavigation.js`,
`custom/navigation/useAddressFilter.js` + tests; `album-history.js`, `useAlbumNavigation.js`,
`useCategoryFilter.js` become thin wrappers with the same exports.

**Produces:**

- `createOverlayHistory({ window, allowedSlugs, onChange, stateKey, home, pathFor, parseSlug })` → `{ open, replace, resume, close, destroy, reconcile }`;
- `useOverlayNavigation({ slugs, initialSlug, loading, onOpen, focusFallback, stateKey, home, pathFor, parseSlug })` → `{ selectedSlug, openFromEvent, close, returnFocusTo }`;
- `useAddressFilter({ page, param, stateKey, categories, items, categoryOf })` → `{ active, visibleCategories, filteredItems, hrefFor, select }`.

- [ ] **Step 1: failing tests** for the shared parts with the software values (`stateKey: 'softwareProject'`,
      `home: '/software'`): open → `/software/packlog`; back closes; direct link then close → `/software`, no page
      load; filter `/software?categoria=app` is still there after opening and closing; in preview the address keeps
      `?preview=1` in all these steps.
- [ ] **Step 2:** fail. **Step 3:** implement by moving code. `pathFor` and `hrefFor` add `preview=1` when the page has it,
      for software only: the albums' addresses stay as they are.
- [ ] **Step 4:** album tests **unchanged** → green; `compare.js` → 0.
- [ ] **Step 5:** commit `refactor: cronologia e filtro servono anche ai progetti`.

### Task 7: the drawing of the board

**Files:** create `custom/software/board/generated/board-desktop.svg`, `board-phone.svg`, `traces.json`,
`custom/software/board/drawing.test.js`; modify `custom/design-system/themes.css`, `page-ground.css`.

**Produces:** the two SVG files hold everything except the fans of the chips (1280×800 and 390×750), with colours as
attributes. `traces.json`:
`{ desktop: { width, height, traces: [{ points: [[x, y]…], pad }], fans: { U1: [{ points }], … } }, phone: … }`;
the points of a fan are relative to the top left corner of its chip, so the fan follows the chip on any screen.

- [ ] **Step 1: failing test:** no `style`, `class`, `<style>`, `<script>`, `href` in the SVG files; 79 traces on
      computers and 21 on phones; fans for U1–U5 on computers (92 traces) and U1–U4 on phones (19); each fan starts
      within 10 px of its chip's edge.
- [ ] **Step 2:** extract them once from `prova.html` with a throwaway script; the files are then the source.
- [ ] **Step 3:** colours of the software theme: ground `#13283a`, surface `#0b1824`, text `#efe4c8`, muted `#c9bfa5`,
      accent and focus `#d6b25e`, border `#c9a85a`, text on accent `#13283a`; `page-ground.css` with the same ground.
      `design-system.test.js` stays green (4.5:1 contrast).
- [ ] **Step 4:** commit `feat(software): il disegno della scheda e i suoi colori`.

### Task 8: where the chips stand

**Files:** create `custom/software/board/layout.js` + test; `sheetFrame` in `custom/photography/geo/sheet.js` takes an
optional third argument `sheet = SHEET`.

**Produces:** `boardLayout(stage, { sheet, compact }) → { frame, chips: [{ ref, left, top, size, decorative }], title, menu }`,
in px; `chipTitleSize(title) → 'l' | 'm' | 's'` (up to 12, 20, 40 characters).

Values: computers, chips of 210 px × `clamp(0.8, min(w/1280, h/800), 1.4)` at `(0.11719, 0.5)`,
`(0.31172, 0.29125)`, `(0.5, 0.5875)`; U4 `(890, 214, 120×112)` and U5 `(1082, 460, 140×104)` on 1280×800.
Phones upright: a 390×750 sheet, chips of 150 at `(206, 150)`, `(30, 270)`, `(206, 390)`, U4 `(60, 560, 48×40)`.
Low screens and 200% zoom (`compactQuery` without the sheet): three chips of 132 px in one row under the title, no U4 or U5.
The stage is at least 360 px high.

- [ ] **Step 1: failing tests:** at 1280×800 and 390×750 the positions above; no chip touches another, the title or
      the menu, and all are inside the screen, at 320×568, 360×640, 390×844, 412×915, 430×932, 600×960, 768×1024,
      1024×768, 1280×800, 1440×900, 1920×1080, 3440×1440, 720×450, 640×400, 844×390; on phones everything scales together.
- [ ] **Step 2:** fail. **Step 3:** implement. **Step 4:** pass, `sheet.test.js` unchanged. **Step 5:** commit
      `feat(software): posizioni dei chip su ogni schermo`.

### Task 9: published projects, for the page

**Files:** create `custom/software/data/public.js` + test, `custom/software/data/pages.js` + test.

**Produces:**

- `loadSoftware() → { site, r2PublicUrl, projects: {ok: true, doc} | {ok: false, error} }`; `NOT_FOUND` counts as the empty document;
- `featuredProjects(doc)`, at most 3, in the order of the list; `kicker(project, categories) → 'App · Open source'`,
  "Open source" only with the GitHub link, `''` when there is neither;
- `languageColor(name) → string | null`: GitHub's colours for Dart, JavaScript, TypeScript, Python, Kotlin, Swift, HTML, CSS, Shell, Go;
- `projectPhotoUrl(r2PublicUrl, slug, name)`; `softwarePages(doc) → [{ path, title, description, photo }]`: `/software`
  with the tagline first, then one per project with its summary and first photo.

- [ ] Failing tests on 0, 1 and 4 projects, a project without category, photo or GitHub link, network error, preview →
      implement → green → commit `feat(software): i progetti pubblicati per la pagina`.

### Task 10: board and list

**Files:** create `custom/software/entry.jsx`, `SoftwarePage.jsx`, `ProjectList.jsx`, `software-page.css`,
`board/Board.jsx`, `board/Chip.jsx` + tests; modify `custom/pages/software.html` (new entry, no nav and no footer),
`custom/texts.it.js`; `scripts/photography-preview-server.js` also answers `/api/data/collections/software`
with a new `scripts/qa/software-fixtures.js` (`makeSoftwareFixture({ count, featured, longTitles })`).

**Produces:** `<Board doc site layout selectedSlug onSelect menuButton still />` (`still`: no links, no entrance: the
passage uses it); `<ProjectList projects categories status selectedSlug onSelect onRetry githubUrl />`.

Copy: eyebrow `Scheda · Carta n. 03`, scale `10 mm`, `Tutti i progetti ↓`, title `Tutti i progetti`, filter `Tutti`,
states `in arrivo` and `uso personale`, `Nessun progetto per ora`, `I progetti non sono disponibili ora.` with `Riprova`.

- [ ] **Step 1: failing tests:** 3 featured → 3 links to `/software/<slug>` named by title; 1 featured → 2 dashed chips,
      `aria-hidden`; no projects → dashed chips and the empty text; error → board and menu work, "Riprova" reads again
      without a page load; summary hidden on phones; filters only with two or more used categories; the whole row is one
      link; GitHub button only when the site has that link; `<b>` in a title is shown as text.
- [ ] **Step 2:** fail. **Step 3:** implement. The board shows in one go (`useFirstReveal`, `useFontsReady`), then the
      chips mount one after the other, once per load, order U1 to U3.
- [ ] **Step 4:** tests green; in the browser at the 15 sizes of Task 8, with 40-character titles and one 40-letter word:
      no text outside its chip (`scrollWidth <= clientWidth`, same for heights), no sideways scroll.
- [ ] **Step 5:** commit `feat(software): la scheda e l'elenco dei progetti`.

### Task 11: the menu built from the chip

**Files:** create `custom/software/board/BoardMenu.jsx`, `board-build.js`, `board-menu.css` + tests; modify `SoftwarePage.jsx`.

**Consumes:** `SiteMenu` with `theme="software"`. **Produces:** `BOARD_MENU_CLOSE_MS = 500`; `menuTraces({ width, height, tiles, origin })`,
traces for the sheet as measured, so longer names or more entries do not break the drawing.

- [ ] **Step 1: failing tests:** traces stay below the header (title and "Chiudi") and inside the sheet, at 320, 390 and
      640 px wide; they start on the side of the chip; entries, Esc, focus and `data-closing` as in Task 5; the entries
      are as wide as the sheet less its margins; reduced motion → no animation.
- [ ] **Step 2:** fail. **Step 3:** implement with the look and times of `prova.html` (`.hwm`, `.mod`, `.mt`): ground tiles, traces,
      entries from 0.32 s every 0.09 s, names from 0.58 s, light of the current page last; opens in about 1 s, closes in 0.5 s.
- [ ] **Step 4:** green; screenshots of the open menu at 390×844 and 1280×800 next to the mock.
- [ ] **Step 5:** commit `feat(software): il menu che si costruisce dal chip`.

### Task 12: the page of a project

**Files:** create `custom/software/ProjectOverlay.jsx`, `project-overlay.css` + tests; modify `SoftwarePage.jsx`, `entry.jsx`.

**Consumes:** `useOverlayNavigation`, `PersonalDialog` (`theme="software"`), `projectPhotoUrl`.

- [ ] **Step 1: failing tests:** category, title, summary, language, technologies and links only when there; blocks in the
      order of the dashboard; line breaks of a text are kept; photo with `width`, `height`, `loading="lazy"`, and
      `alt` = caption or `Immagine di <titolo>`; no blocks → only the top; `/software/none` → "Progetto non trovato" with
      the link to the list; Esc, ×, backdrop and "back" close it and give the focus back; tab title `PackLog — Davide Tarsi`;
      external links with `rel="noopener noreferrer"`.
- [ ] **Step 2:** fail. **Step 3:** implement; opened from a direct link it waits for the data before "non trovato".
- [ ] **Step 4:** green. **Step 5:** commit `feat(software): la pagina del progetto sopra la scheda`.

### Task 13: addresses, shared links, preview

**Files:** modify `custom/software/data/collection.js` (`pageFile: '/software.html'`,
`pagePaths: ['/software', '/software/:slug']`, `pages: softwarePages`), `custom/pages.config.js` (without
`/software/:slug`, with the image), `wrangler.json` (`run_worker_first` + `/software`), `custom/dashboard.jsx`
(`previewPath: '/software'`), `scripts/og/share-image.js` (a list of two images); create `custom/software/og/`
and `public/og/scheda-software.jpg`; tests of each.

- [ ] **Step 1: failing tests:** the Worker of the site answers `/software/packlog` with its title and image, `/software/none`
      404; the sitemap has both project addresses; `og:check` fails when either picture is stale; the dashboard shows
      "Anteprima" in the Software part.
- [ ] **Step 2:** fail. **Step 3:** implement; `npm run og:build`; the chart's image must keep the same bytes.
- [ ] **Step 4:** `npm run qa:worker` → pass, with cases added for title, 404 and unreadable document.
- [ ] **Step 5:** commit `feat(software): titoli, immagini dei link, mappa del sito e anteprima`.

### Task 14: from photography to software

**Files:** create `custom/navigation/passage/timeline.js`, `draw.js`, `Passage.jsx`, `prepare.js`, `arrival.js` + tests;
modify `PhotoAtlas.jsx`, `custom/software/entry.jsx`.

**Produces:**

- `PASSAGE_MS = 2200`; `traceAt(trace, t) → { drawn, glow }`, `tileAt(tile, t) → alpha`, `chipAt(chip, t) → boolean`: pure, `t` in ms;
- `preparePassage() → Promise<{ doc, site, r2PublicUrl, background } | null>`, called when the menu opens; it also adds
  `<link rel="prefetch" href="/software">`;
- `leaveArrival(data)` and `takeArrival()`: `sessionStorage` key `software-arrival`, read once, ignored after 10 s,
  broken or refused by `validate`.

- [ ] **Step 1: failing tests:** at 0 nothing is drawn, at `PASSAGE_MS` every tile is full and every trace has the colour of
      the page; the front only moves forward; the nearest traces go first; `takeArrival` as above. In `PhotoAtlas`:
      nothing is loaded before the menu opens; not ready, reduced motion, preview, Ctrl/Cmd click or an open album → plain link;
      ready → layer `aria-hidden`, page `inert`, `location.assign('/software')` once; `pageshow` with `persisted` removes the
      layer; removed after 3 s in any case.
- [ ] **Step 2:** fail. **Step 3:** implement with the way chosen in Task 1. The layer shows `<Board still>` with the real
      projects; `/software` with an arrival renders at once from it, without entrance, then reads the data again.
- [ ] **Step 4:** in Chromium and WebKit, phone and computer: passage, "back", passage again, slow network, no `/api`;
      the numbers of Task 1 measured again on the real page; the last frame of the layer against the first of `/software`
      → less than 0.5% of pixels differ. `compare.js` on the photography page → 0.
- [ ] **Step 5:** commit `feat: il passaggio dalla carta alla scheda`.

### Task 15: remove what is no longer used, move the QA

**Delete:** `content/projects/`, `scripts/build-projects*`, `scripts/projects-preview*`, `scripts/preview-projects.js`,
`docs/software-content.md`, `custom/pages/software-project.html`, `custom/landing/` (except `home-redirect.test.js`,
moved to `custom/navigation/`), and in `custom/software/`: `SoftwareIndex*`, `SoftwareProject*`, `ProjectCover.jsx`,
`project-*`, `index-entry.jsx`, `chrome.js`, `software-pages.css`, `entry.test.js`, `page-shells.test.js` (rewritten for the
new shell). Then, only if nothing imports them: `EditorialPanel`, `SelectionButton`, `TechnologyList`, their tests, and the
unused texts. `docs/drafts/software-projects/` stays.

**Modify:** `custom/slots.js` (no landing), `package.json` (no `content:build`, `projects:preview`, `predev`; `prebuild`
keeps the checks), dependencies used only there (`gray-matter`, `js-yaml`, `marked`, `sanitize-html`, checked with `git grep`),
`config/qa/approved-skips.json`, `README.md`, `eslint.config.js` if it names them.

- [ ] **Step 1:** rename the loopback Vite server used by QA to `scripts/qa/site-preview-server.js`
      (`createSitePreviewServer({ root, port, extraPlugins })`), without the drafts; its tests about loopback, port and
      headers move with it.
- [ ] **Step 2:** move the checks to the new page: routes `/software` and `/software/packlog` in `public-pages-browser.js`;
      cases with 0, 1, 3 and 8 projects, long titles, missing photo, slow and failing API; journeys chart → menu → software →
      project → reload → back; visual, performance and SEO routes; `home-footer-smoke.js` keeps its name and checks the
      footer of `/fotografia`. `/` leaves the lists: the site sends it to `/fotografia`.
- [ ] **Step 3:** delete, then `git grep` for every removed name → no result outside `docs/`.
- [ ] **Step 4:** `npm run qa:all` → pass in both engines, axe without violations on board, menu and project.
- [ ] **Step 5:** commit in two: `test: le prove QA sulla pagina software nuova`, `chore: via il percorso Markdown e la vecchia home`.
      Tell Davide the list of deleted files.

### Task 16: light the entry, deliver

- [ ] **Step 1:** remove `disabled: true` in `personal-links.js`; tests of the menu updated. Commit
      `feat: la voce Software del menu diventa un link`.
- [ ] **Step 2:** `PUBLIC_SITE_ORIGIN=https://davidetarsi.com npm run ci:build` and `npm run ci:build` → green.
- [ ] **Step 3:** final review of the whole branch, one pass of fixes, each with its test.
- [ ] **Step 4:** send Davide the screenshots of board, menu, list, project on phone and computer, and the comparison
      of the photography page before and after.
- [ ] **Step 5:** check that part 1 is on `main`; then the PR link to `staging`. Davide tries it on a real phone,
      also the smoothness of the passage. Before `main`: the real projects entered and published in the online dashboard.

## Left out on purpose

- From software to photography the page simply changes, until Davide decides about the unrolling chart.
- Contact page in the style of the board, full-screen photos of a project, `/` on the software page.
