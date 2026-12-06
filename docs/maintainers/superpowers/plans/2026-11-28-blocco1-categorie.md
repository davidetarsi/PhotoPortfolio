# Blocco 1 — Categorie di album e album in evidenza: piano di lavoro

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Obiettivo:** categorie di album gestite dalla dashboard e album in evidenza nel template. Nel sito: post-it sulla carta, filtri del catalogo e reindirizzamento degli indirizzi vecchi.

**Architettura:** le categorie vivono in `albums.json` accanto agli album (`categories`, `album.category`, `album.featured`). Seguono la stessa bozza, gli stessi controlli e la stessa pubblicazione. Il template aggiunge dati, controlli, dashboard (spenta di default) e API pubblica; le sue pagine non cambiano. Il sito accende le categorie e dà loro un aspetto.

**Stack:** JavaScript ESM, React 19 + TanStack Query + react-router (dashboard), Cloudflare Worker, Vitest + Testing Library, ESLint, Stylelint, Prettier.

**Progetto:** `docs/maintainers/superpowers/specs/2026-11-28-blocco1-categorie-design.md` (va letto insieme a questo piano).

## Vincoli generali

- **Repository e rami.** Template: `/srv/claude/workspaces/PhotoPortfolioTemplate`, ramo `feat/album-categories` da `origin/main`. Sito: `/srv/claude/workspaces/photoportfolio`, ramo `feat/blocco1-categorie` (contiene già il progetto e questo piano), aggiornato da `origin/staging`. Le PR del sito vanno verso `staging`.
- **Regole git.** Mai `git push --force`, mai cancellare rami remoti, mai commit su `main`. Le PR le apre Davide da link precompilati.
- **Formato dei dati.** `categories: [{ slug, title, marker }]`, con `marker` intero da 1 a 8, unico. Per ogni album `category: string | null` (facoltativo) e `featured: boolean` (facoltativo).
- **Limiti.** Al massimo **8** categorie e **5** album in evidenza.
- **Compatibilità.** Un `albums.json` senza i campi nuovi resta valido.
- **Slug delle categorie.** Si calcola dal titolo con `slugifyTitle` alla creazione e non cambia se la categoria viene rinominata.
- **Accensione.** Chiave `categories: true` in `config/admin.config.js`. Assente o `false` nel template, `true` nel sito.
- **Testi.** Tutte le etichette nuove della dashboard vanno in `config/texts.config.js` e in `config/texts.it.js`, con le stesse chiavi. I test devono passare sia col preset inglese sia con quello italiano (`echo "export { texts } from './texts.it.js';" > config/texts.config.js` e `language: 'it'`, poi ripristinare).
- **Stile del sito.** I colori stanno solo nei file di token (Stylelint lo verifica). Le etichette del sito vanno in `custom/texts.it.js`.
- **Indirizzo del filtro:** `/fotografia?categoria=<slug>`. *Tutte* è `/fotografia`.
- **Carta.** Mostra gli album con `featured: true` nell'ordine degli album, al massimo 5. Se nessun album è in evidenza, mostra i primi 3. Ogni post-it ha contrassegno e nome della categoria.
- **Indirizzi vecchi:** `sport → sport`, `viaggi → viaggi`, `eventi → eventi`. Valgono solo quando lo slug non è più un album.
- **Verifica finale di ogni repo:** `npm test`, `npm run lint`, `npx prettier --check .`, build. Nel template la build si fa con `ALLOW_PLACEHOLDER_CSP=1 npm run build`; nel sito si usa `npm run ci:build`.

## Punti da controllare in revisione

1. **Ogni salvataggio degli album conserva le categorie.** Riordino, creazione, eliminazione, modifica di titolo o copertina, e la sovrapposizione dei valori non ancora salvati dopo un nuovo caricamento. Test nel Task 3.
2. **La pubblicazione scrive `categories` nel `albums.json` pubblico.** Oggi scrive `{ albums: effective.albums }`. Test nel Task 2.
3. **Chiudere un album aperto da un catalogo filtrato riporta a `/fotografia?categoria=…`,** con il focus sulla stampa di partenza; Indietro e Avanti attraversano album e filtro. Test nel Task 11.
4. **Eliminare una categoria con album in evidenza** lascia quegli album in evidenza e senza categoria, in un solo salvataggio. Test nel Task 3.
5. **`?categoria=` con un valore sconosciuto o vuoto, o di una categoria senza album pubblicati,** mostra *Tutte* senza errori. Test nel Task 11.

---

## Parte 1 — Template

### Task 1: Regole dei dati

**File:**
- Modifica: `src/shared/content-rules.js` (`validateAlbumsShape`, intorno alla riga 144)
- Test: `src/shared/content-rules.test.js`

**Interfacce:**
- Produce: `export const MAX_FEATURED_ALBUMS = 5`, `export const CATEGORY_MARKERS = 8`. `validateAlbumsShape(data)` accetta e controlla `data.categories`, `album.category` e `album.featured`. Gli errori sono in inglese, come quelli esistenti.

- [ ] **Step 1: test che falliscono** in `describe('validateAlbumsShape — categories')`:
  - `accepts albums.json without categories` → `{ albums: [album] }` è `ok`.
  - `accepts categories, a category per album and featured flags` → `ok`.
  - `rejects a duplicate or invalid category slug` → errore che contiene `category`.
  - `rejects an empty category title`.
  - `rejects a marker outside 1–8 or used twice`.
  - `rejects more than 8 categories`.
  - `rejects an album whose category does not exist` → errore che contiene lo slug dell'album.
  - `rejects a non-boolean featured`.
  - `rejects more than 5 featured albums`; con esattamente 5 è `ok`.
  - `accepts category: null`.
- [ ] **Step 2:** `npx vitest run src/shared/content-rules.test.js` → i test nuovi FALLISCONO.
- [ ] **Step 3:** implementazione in `validateAlbumsShape`. Se `categories` è presente deve essere un array. Per ogni categoria: `SLUG_RE`, slug unico, titolo stringa non vuota di massimo 60 caratteri, `marker` intero tra 1 e `CATEGORY_MARKERS`, non ripetuto. Poi i controlli sugli album e il conteggio di `featured`.
- [ ] **Step 4:** lo stesso comando → PASSA.
- [ ] **Step 5:** commit `feat(albums): categories and featured albums in albums.json`.

### Task 2: Worker — bozza, pubblicazione e riepilogo

**File:**
- Modifica: `src/worker/draft-store.js` (`loadStates`, riga 99), `src/worker/draft-routes.js` (`GET /api/admin/draft`, riga 135), `src/worker/publish.js` (riga 155), `src/worker/draft-diff.js`, `src/dashboard/features/publish/PublishBar.jsx` (`describeChange`), `config/texts.config.js`, `config/texts.it.js`
- Test: `src/worker/draft-store.test.js`, `src/worker/draft-routes.test.js`, `src/worker/publish.test.js`, `src/worker/draft-diff.test.js`, `src/dashboard/features/publish/PublishBar.test.jsx`

**Interfacce:**
- Consuma: Task 1.
- Produce:
  - `loadStates(env)` restituisce `published.categories` e `effective.categories` (`[]` quando mancano).
  - `GET /api/admin/draft` risponde con `{ site, albums, categories, albumSummaries, hasDraft }`.
  - `diffDraft` aggiunge le modifiche `{ type: 'category-added' | 'category-removed' | 'category-renamed', slug }` e `{ type: 'categories-reordered' }`.
  - Testi nuovi: `admin.publish.changeCategoryAdded`, `changeCategoryRemoved` e `changeCategoryRenamed`, con il segnaposto `{category}`, più `changeCategoriesReordered`.

- [ ] **Step 1: test che falliscono.**
  - `publish.test.js`, `keeps the categories in the published albums.json`: dopo la pubblicazione, `albums.json` pubblico contiene la stessa `categories` della bozza.
  - `draft-routes.test.js`, `GET /api/admin/draft returns the categories`: con bozza e senza bozza (in quel caso valgono quelle pubblicate).
  - `draft-diff.test.js`: un caso per ciascun tipo nuovo. Una categoria rinominata produce solo `category-renamed`. Il riordino senza altre modifiche produce solo `categories-reordered`.
  - `PublishBar.test.jsx`, `describes category changes`: `describeChange({ type: 'category-added', slug: 'sport' })` è uguale a `formatText(t.changeCategoryAdded, { category: 'sport' })`.
- [ ] **Step 2:** `npx vitest run src/worker src/dashboard/features/publish` → FALLISCONO.
- [ ] **Step 3: implementazione.**
  - `loadStates` legge `categories` da entrambi i documenti.
  - La GET aggiunge `categories: (draftAlbums ?? pubAlbums)?.categories ?? []`.
  - La pubblicazione scrive `{ albums: effective.albums, categories: effective.categories }`.
  - `diffDraft` confronta le categorie per slug: le assenti prima sono aggiunte, le assenti dopo eliminate, un titolo diverso è una rinomina; l'ordine si confronta sugli slug rimasti.
  - `describeChange` riceve `{ type, slug, count }` e passa `category: slug` a `formatText`.
- [ ] **Step 4:** lo stesso comando → PASSA, anche col preset italiano.
- [ ] **Step 5:** commit `feat(worker): draft, publish and change list carry the categories`.

### Task 3: Dashboard — dati delle categorie

**File:**
- Crea: `src/dashboard/lib/categories.js`
- Modifica: `src/dashboard/api/drafts.jsx` (`overlayUnsaved` riga 33, `useAlbums` riga 145)
- Test: `src/dashboard/lib/categories.test.js`, `src/dashboard/api/drafts.test.jsx`

**Interfacce:**
- Consuma: Task 1 (`CATEGORY_MARKERS`, `MAX_FEATURED_ALBUMS`), Task 2 (`categories` nella GET).
- Produce:
  - `newCategory(title: string, marker: number, categories: Array) → {ok: true, category} | {ok: false, error: string}`. Errori: titolo vuoto o slug non valido → `t.titleInvalid`; slug già usato → `t.exists`. I testi stanno in `texts.admin.categories`.
  - `freeMarkers(categories) → number[]`: i contrassegni da 1 a 8 non usati, in ordine.
  - `removeCategory({ albums, categories }, slug) → { albums, categories }`: gli album di quella categoria passano a `category: null`, e `featured` non cambia.
  - `featuredCount(albums) → number`.
  - `useAlbums()` restituisce anche `categories` e `setCategories(next | fn, options)`. Ogni `queue.set('albums', …)` salva `{ albums, categories }`.
  - `overlayUnsaved` sovrappone anche `categories` a partire da `queue.valueOf('albums')`.
  - Le modifiche che toccano album e categorie insieme passano da un unico `setAlbumsAndCategories(fn: ({albums, categories}) => ({albums, categories}), options)`, esportato da `useAlbums()`.

- [ ] **Step 1: test che falliscono.**
  - `categories.test.js`: `newCategory` (ok; vuoto; duplicato); `freeMarkers([{marker:1},{marker:3}])` uguale a `[2,4,5,6,7,8]`; `removeCategory` (gli album di `sport` hanno `category: null`, `featured` invariato, la categoria non c'è più); `featuredCount`.
  - `drafts.test.jsx`, `reordering albums keeps the categories in what is saved`: il corpo della PUT a `/api/admin/draft/albums` contiene le stesse `categories`.
  - `drafts.test.jsx`, `deleting a category and freeing its albums is one save`: una sola PUT, con `categories` senza la categoria e i suoi album a `category: null`.
  - `drafts.test.jsx`, `unsaved categories survive a refetch`.
- [ ] **Step 2:** `npx vitest run src/dashboard/lib/categories.test.js src/dashboard/api/drafts.test.jsx` → FALLISCONO.
- [ ] **Step 3:** implementazione come descritta nelle Interfacce. `setAlbums` resta e tiene le `categories` correnti.
- [ ] **Step 4:** lo stesso comando → PASSA. Poi `npx vitest run src/dashboard` → tutto verde.
- [ ] **Step 5:** commit `feat(dashboard): categories in the draft, saved with the albums`.

### Task 4: Dashboard — schermata Categorie e accensione

**File:**
- Crea: `src/dashboard/features/categories/CategoriesScreen.jsx`, `CategorySheet.jsx`, `CategoryMarker.jsx`, `categories.css`
- Modifica: `src/dashboard/App.jsx` (routes riga 20, sezioni riga ~100), `config/admin.config.js`, `src/dashboard/styles/tokens.css`, i due file di testi
- Test: `src/dashboard/features/categories/CategoriesScreen.test.jsx`, `src/dashboard/App.test.jsx`

**Interfacce:**
- Consuma: Task 3.
- Produce:
  - `categoriesEnabled(): boolean` in `src/dashboard/lib/categories.js`, uguale a `adminConfig.categories === true`.
  - La rotta `categories` e la voce di navigazione `t.common.navCategories` (icona: una delle esistenti in `ui/Icon.jsx`).
  - `<CategoryMarker marker={n} />`: un pallino del colore `--dash-marker-n`, decorativo (`aria-hidden`).
  - Token `--dash-marker-1` … `--dash-marker-8`, con contrasto verificato sullo sfondo dei pannelli.
  - Testi in `texts.admin.categories`: `sectionTitle`, `create`, `titleLabel`, `markerLabel`, `markerOption`, `rename`, `delete`, `deleteTitle`, `deleteBody` (`{n}` album restano senza categoria), `empty`, `full` (massimo 8), `titleInvalid`, `exists`, `moveEarlier`, `moveLater`, `albumCount`, `cancel`, `save`. In più `texts.admin.common.navCategories`.
  - `config/admin.config.js` del template: `categories: false`, con un commento che dice cosa accende.

- [ ] **Step 1: test che falliscono** in `CategoriesScreen.test.jsx`, con `vi.mock` di `config/admin.config.js` a `categories: true`:
  - `lists categories in order with marker and album count`.
  - `creates a category with a free marker`: il foglio offre solo i contrassegni liberi; la PUT contiene la nuova categoria.
  - `renames a category without changing its slug`.
  - `reorders with the arrows`.
  - `deletes after a confirmation that says how many albums are freed`: il testo della conferma è `formatText(t.deleteBody, { n: 2 })`.
  - `with 8 categories the create button is disabled and says why`.
  - In `App.test.jsx`, `hides the Categories section and route when categories are off`, con il mock a `false`.
- [ ] **Step 2:** `npx vitest run src/dashboard/features/categories src/dashboard/App.test.jsx` → FALLISCONO.
- [ ] **Step 3:** implementazione. Seguire `AlbumsScreen.jsx` e `NewAlbumSheet.jsx` per struttura, riordino, `Sheet` e `ConfirmDialog`. Gli stili usano solo i token della dashboard.
- [ ] **Step 4:** lo stesso comando → PASSA, anche col preset italiano. `npm run lint` → 0 errori.
- [ ] **Step 5:** commit `feat(dashboard): Categories screen, off unless config enables it`.

### Task 5: Dashboard — categoria ed evidenza nell'album

**File:**
- Modifica: `src/dashboard/features/album/AlbumDetails.jsx`, `src/dashboard/features/album/AlbumScreen.jsx` (`updateAlbum` riga 54), `src/dashboard/features/albums/AlbumCard.jsx`, i due file di testi
- Test: `src/dashboard/features/album/AlbumDetails.test.jsx`, `src/dashboard/features/album/AlbumScreen.test.jsx`, `src/dashboard/features/albums/AlbumsScreen.test.jsx`

**Interfacce:**
- Consuma: Task 3 (`featuredCount`, `categories`) e Task 4 (`categoriesEnabled`, `CategoryMarker`).
- Produce: testi `texts.admin.album.categoryLabel`, `categoryNone`, `featuredLabel`, `featuredHint`, `featuredFull` (`{n}` = 5) e `texts.admin.albums.featuredBadge`.

- [ ] **Step 1: test che falliscono.**
  - `AlbumScreen.test.jsx`, `sets the category or none`: la PUT ha `category: 'sport'`, poi `category: null`.
  - `AlbumScreen.test.jsx`, `turns featured on and off`.
  - `AlbumScreen.test.jsx`, `refuses a sixth featured album and says why`: con 5 già in evidenza, l'interruttore non cambia, compare `formatText(t.featuredFull, { n: 5 })` e non parte nessuna PUT.
  - `AlbumScreen.test.jsx`, `shows neither control when categories are off`.
  - `AlbumGrouping.test.jsx` (per la configurazione con le categorie accese, comune a tutto il file), `marks category and featured on each album card`.
- [ ] **Step 2:** `npx vitest run src/dashboard/features/album src/dashboard/features/albums` → FALLISCONO.
- [ ] **Step 3: implementazione.**
  - Il menu della categoria è un `<select>` nativo: *Nessuna* più le categorie in ordine.
  - L'interruttore è un checkbox con etichetta.
  - Il limite si controlla con `featuredCount` prima di chiamare `setAlbums`.
- [ ] **Step 4:** lo stesso comando → PASSA, anche col preset italiano.
- [ ] **Step 5:** commit `feat(dashboard): category and featured on each album`.

### Task 6: API pubblica, anteprima e documentazione

**File:**
- Modifica: `src/providers/data.js` (`fetchAlbums` riga 74), `src/pages/home-logic.js` (`albumsToCards` riga 60), `src/api/index.js`, `docs/slots.md`, `CUSTOMIZING.md`, `docs/upgrading.md`
- Test: `src/providers/data.test.js`, `src/providers/data.preview.test.js`, `src/pages/home-logic.test.js`, `src/api/index.test.js`

**Interfacce:**
- Produce:
  - `fetchAlbumCollection() → Promise<{ok: true, data: {albums, categories}} | {ok: false, error}>`, in produzione e in anteprima (bozza). `fetchAlbums()` diventa `fetchAlbumCollection()` con `data.albums` e non cambia per chi la usa già.
  - `albumsToCards(albums, r2PublicUrl)` aggiunge a ogni card `category: string | null` e `featured: boolean`.
  - `src/api/index.js` esporta `fetchAlbumCollection`, che va aggiunto anche all'elenco del test degli export.

- [ ] **Step 1: test che falliscono.**
  - `data.test.js`, `fetchAlbumCollection returns albums and categories`; e `[]` quando `albums.json` non ha categorie.
  - `data.preview.test.js`: la stessa cosa dalla bozza.
  - `home-logic.test.js`: le card hanno `category` e `featured` (`null` e `false` se mancano).
  - `index.test.js`: l'elenco degli export include `fetchAlbumCollection`.
- [ ] **Step 2:** `npx vitest run src/providers src/pages/home-logic.test.js src/api` → FALLISCONO.
- [ ] **Step 3:** implementazione. Poi la documentazione:
  - `docs/slots.md`: export, campi delle card, forma di `categories`;
  - `CUSTOMIZING.md`: come accendere le categorie in `admin.config.js`;
  - `docs/upgrading.md`: nota del 2026-11-29. I campi sono facoltativi, il vecchio `albums.json` resta valido, le pagine del template non mostrano le categorie.
- [ ] **Step 4:** lo stesso comando → PASSA.
- [ ] **Step 5:** commit `feat(api): album collection with categories for custom pages`.

### Task 7: Chiusura del template

- [ ] **Step 1:** `npm test`, poi col preset italiano e `language: 'it'` di nuovo `npm test` (ripristinando dopo). `npm run lint`, `npx prettier --check .`, `ALLOW_PLACEHOLDER_CSP=1 npm run build` → tutto verde.
- [ ] **Step 2:** prova nel browser della dashboard con `categories: true` (anteprima Vite, dati finti come in `qa-browser/dash-check.mjs`):
  - crea, rinomina, riordina ed elimina una categoria;
  - assegna una categoria a un album e mettilo in evidenza;
  - verifica il limite di 5 e il riepilogo "Cosa cambia pubblicando";
  - schermate a 390 e 1440 px.
- [ ] **Step 3:** `git push -u origin feat/album-categories`. Link precompilato per la PR verso `main` del template, da dare a Davide. **Fermarsi finché non è unita.**

## Parte 2 — Sito

### Task 8: Sincronizzazione e accensione

**File:**
- Modifica: `config/admin.config.js` del sito (`categories: true`)

- [ ] **Step 1:** su `feat/blocco1-categorie`, `git merge origin/staging`, poi merge di `main` del template (remote `upstream`, dopo `git fetch upstream`). I conflitti si risolvono come nel merge M del 28/11. Il preset italiano è già la base di `config/texts.config.js`, che quindi non va toccato.
- [ ] **Step 2:** `categories: true` in `config/admin.config.js`.
- [ ] **Step 3:** `npm run ci:build` → verde.
- [ ] **Step 4:** commit `Merge the template's album categories; categories on`.

### Task 9: Contrassegni della carta nautica

**File:**
- Crea: `custom/photography/CategoryMark.jsx`
- Modifica: `custom/design-system/tokens.css` (token `--personal-marker-1` … `--personal-marker-8`), `custom/photography/photo-atlas.css`
- Test: `custom/photography/CategoryMark.test.jsx`

**Interfacce:**
- Produce: `<CategoryMark marker={n} label={title} showLabel />`. È un simbolo SVG in linea, dal colore del token `n`, decorativo, più il nome della categoria in testo. Con `showLabel={false}` il nome resta solo per gli screen reader.

- [ ] **Step 1:** test `renders symbol n with its color token and the category name`, e `hides the name visually but keeps it for screen readers when showLabel is false`.
- [ ] **Step 2:** `npx vitest run custom/photography/CategoryMark.test.jsx` → FALLISCE.
- [ ] **Step 3:** 8 proposte di colore + simbolo nello stile della carta (boe, fari, segnali). Tutti i colori devono avere contrasto ≥ 3:1 sul fondo della carta e del catalogo (il test di `custom/design-system` ne mostra il calcolo).
- [ ] **Step 4:** test → PASSA. Una pagina di prova con gli 8 contrassegni sul fondo della carta e del catalogo, fotografata a 390 e 1440 px. **Mandarla a Davide e fermarsi finché non sceglie o corregge.**
- [ ] **Step 5:** dopo la sua approvazione, commit `feat(photo): nautical category marks`.

### Task 10: Carta con gli album in evidenza

**File:**
- Modifica: `custom/data/photography-layout.config.js`, `custom/photography/composition/AlbumComposition.jsx` (righe 27–28, `candidates`), `custom/photography/AlbumPrint.jsx`
- Test: `custom/photography/composition/AlbumComposition.test.jsx`, `custom/photography/composition/album-layout.test.js`

**Interfacce:**
- Consuma: Task 6 (card con `category` e `featured`) e Task 9 (`CategoryMark`).
- Produce: `chartCards(cards) → Array`, in `album-layout.js`. Sono le card in evidenza nell'ordine dato, al massimo `albumComposition.maxVisible`. Se nessuna è in evidenza, sono le prime 3. `AlbumPrint` riceve `category: {marker, title} | null`.

- [ ] **Step 1: test.**
  - `chartCards` con 0, 2 e 6 album in evidenza: rispettivamente le prime 3, quelle 2, le prime 5 in evidenza.
  - `AlbumComposition` mette sulla carta solo le card di `chartCards`.
  - Un post-it di un album con categoria mostra simbolo e nome; senza categoria non mostra il contrassegno.
- [ ] **Step 2:** → FALLISCONO.
- [ ] **Step 3: implementazione.**
  - `maxVisible: 5`; due posizioni nuove in `slots`, scelte nel browser a 390 e 1440 px.
  - Le posizioni non devono coprire le aree riservate: titolo, bussola, `Tutte le serie ↓`, fonti.
  - Le categorie arrivano a `PhotoAtlas` insieme alle card, da `fetchAlbumCollection` (si modifica anche `custom/photography/entry.jsx`).
- [ ] **Step 4:** test → PASSA. Schermate della carta con 0, 3 e 5 album in evidenza, a 390 e 1440 px.
- [ ] **Step 5:** commit `feat(photo): featured albums as post-its, with their category`.

### Task 11: Filtri del catalogo

**File:**
- Crea: `custom/photography/catalog/useCategoryFilter.js`, `custom/photography/catalog/CategoryFilters.jsx`
- Modifica: `custom/photography/SeriesList.jsx`, `custom/texts.it.js`, `custom/photography/photo-atlas.css`
- Test: `custom/photography/catalog/useCategoryFilter.test.jsx`, `custom/photography/SeriesList.test.jsx` (nuovo), `custom/photography/PhotoAtlas.test.jsx`

**Interfacce:**
- Produce: `useCategoryFilter(categories, cards) → { active: string | null, visibleCategories, filteredCards, hrefFor(slug | null), select(slug | null, event) }`.
  - `visibleCategories`: solo quelle con almeno un album.
  - `active`: lo slug valido dell'indirizzo, altrimenti `null`.
  - `select` aggiorna l'indirizzo con `pushState`, senza ricaricare, e lascia passare i clic con tasti modificatori.
  - `popstate` aggiorna il filtro.

- [ ] **Step 1: test.**
  - `reads ?categoria= on load`.
  - `unknown, empty or empty-category value means all` (punto 5 della revisione).
  - `select updates the URL without reload; Back restores the previous filter`.
  - `modified clicks stay native`.
  - Le categorie senza album non compaiono; gli album senza categoria si vedono solo in *Tutte*.
  - In `PhotoAtlas.test.jsx`, `closing an album opened from a filtered catalogue returns to the filtered URL and focuses its print` (punto 3 della revisione).
- [ ] **Step 2:** → FALLISCONO.
- [ ] **Step 3: implementazione.**
  - I filtri sono una `nav` con link: *Tutte* più le categorie, ognuna con `CategoryMark`; quello attivo ha `aria-current="true"`.
  - Le stampe del catalogo portano `CategoryMark` con `showLabel={false}`.
  - Testi nuovi in `custom/texts.it.js`: `photography.catalog.filtersLabel` e `allCategories` ("Tutte").
- [ ] **Step 4:** test → PASSA. Lint e Stylelint puliti.
- [ ] **Step 5:** commit `feat(photo): catalogue filters by category, each with its address`.

### Task 12: Indirizzi vecchi

**File:**
- Crea: `custom/data/legacy-album-redirects.js` (`export const legacyAlbumRedirects = Object.freeze({ sport: 'sport', viaggi: 'viaggi', eventi: 'eventi' })`)
- Modifica: `custom/photography/entry.jsx` (righe 10–13, `initialAlbumSlug`)
- Test: `custom/photography/entry.test.jsx`

**Interfacce:**
- Produce: `legacyRedirectTarget(slug, albums, categories) → string | null`. Restituisce `/fotografia?categoria=<x>` solo se `slug` non è un album, è nell'elenco e la categoria `x` esiste; altrimenti `null`.

- [ ] **Step 1: test.**
  - `/sport` con l'album `sport` ancora esistente apre l'album.
  - `/sport` senza l'album e con la categoria `sport` porta a `/fotografia?categoria=sport` con `replaceState`.
  - `/sport` senza album né categoria mostra lo stato "Album non trovato" di oggi.
- [ ] **Step 2:** → FALLISCONO.
- [ ] **Step 3:** implementazione in `entry.jsx` dopo il caricamento della collezione, prima del render con `initialAlbumSlug`.
- [ ] **Step 4:** → PASSA.
- [ ] **Step 5:** commit `feat(photo): old section addresses lead to the filtered catalogue`.

### Task 13: Chiusura del sito

- [ ] **Step 1:** `npm run ci:build`, `npm run lint` e `npx prettier --check .` → verdi.
- [ ] **Step 2:** prova nel browser con l'anteprima fotografica (`npm run photography:preview`), a 390 e 1440 px:
  - carta con 0, 3 e 5 album in evidenza;
  - filtri e loro indirizzo; Indietro e Avanti;
  - album aperto e chiuso da un filtro;
  - `/sport` nei tre casi del Task 12.

  Lanciare anche il controllo browser QA come il 28/11, sandbox spenta solo in locale. Gli unici errori ammessi sono i 9 già noti.
- [ ] **Step 3:** aggiornare la roadmap (`docs/roadmaps/2026-11-28-roadmap-fix-audit.md`) e la memoria `blocco1-categorie-album`.
- [ ] **Step 4:** `git push -u origin feat/blocco1-categorie`. Link precompilato per la PR verso `staging`, con le istruzioni di prova per Davide:
  - accendere e creare le categorie dalla dashboard di staging;
  - assegnarle agli album e mettere in evidenza 3–5 album;
  - pubblicare e guardare `/fotografia`.
