# Projects Draft Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Il metodo esecutivo già concordato nella sessione prevale sulla raccomandazione generica.

**Goal:** `npm run projects:preview` mostra localmente i due case study e le cover placeholder di `docs/drafts/software-projects/`, senza inserire alcuna bozza negli artefatti pubblicabili.

**Architecture:** Un launcher Node avvia Vite in modalità serve e aggiunge un plugin esclusivo della preview. Il plugin serve un catalogo immutabile di JSON e SVG in memoria sulle URL già consumate dalle pagine Software; il generatore M5, il config Vite normale e i contenuti pubblicati restano indipendenti. Le bozze editoriali restano senza front matter M5; un manifest locale alla loro directory fornisce i soli metadati provvisori necessari a usare i componenti esistenti.

**Tech Stack:** Node.js >=22.12.0, JavaScript ESM, Vite 8, React 19, Vitest 4, gray-matter, marked e sanitize-html già presenti. Nessuna dipendenza nuova.

**Spec:** Direzione approvata da Davide nella sessione del 2026-10-04: comando `projects:preview`, sorgenti in `docs/drafts/`, preview isolata, `content:build` e build normali escludono le bozze, nessun push/deploy. Contesto: `docs/superpowers/plans/2026-10-04-personal-r4-real-content.md`, avanzamento Task 1/2; contratto M5/M6 in `docs/software-content.md`.

## Global Constraints

- Base ispezionata: `/private/tmp/photoportfolio-m3-YOnwQjJ7`, branch `codex/personal-r3-software`, HEAD `b86bbd2c86fa7be745f75e261d853978d9b8d344`. Prima di implementare ricontrollare Git; preservare le modifiche Task 1 R4 e le bozze presenti.
- `content/projects/` contiene solo `.gitkeep`. Il generatore legge esclusivamente quella directory; valida tutti gli asset prima di scrivere atomicamente `public/generated/software/`.
- Le due bozze attuali non hanno front matter e contengono le sezioni «Dati provvisori», «Problema», «Soluzione», «Risultato». Devono essere visualizzate integralmente, incluse le incertezze; non riscrivere il contenuto per farlo sembrare approvato.
- Non creare bozza, cover, manifest o cache sotto `content/projects/`, `public/` o `dist/`. Niente flag ambiente che facciano leggere le bozze al build normale. Non cambiare schema M5 o `status` dei contenuti pubblicati.
- Nessun push, deploy, merge, download di screenshot, chiamata GitHub, modifica Worker/R2/secret o promozione editoriale. Ruolo, stato reale, risultati, store/demo e cover definitive restano decisioni R4 pendenti.
- Bind esclusivo a `127.0.0.1`, porta 4175, `strictPort: true`, nessun auto-open, nessun fallback a `0.0.0.0`. Nessun argomento per build/deploy nel launcher.
- Non committare le modifiche Task 1 appartenenti ad altri task. Per questo sottopiano il commit è facoltativo e solo locale; effettuare staging esclusivamente dei file elencati qui dopo verifica.

## Stato reale e motivazione

`package.json` esegue M5 tramite `predev` e `prebuild`; `projects:preview` è un nuovo script autonomo e non deve invocare questi lifecycle. `vite.config.js` usa React, fallback delle rotte pulite, tema custom e input multipagina. `custom/pages.config.js` dichiara `/software` e `/software/:slug`; `readProjectPageEntries()` legge l'indice normale soltanto quando F3 genera le pagine di build. In dev, `createDevRouteFallback()` riscrive le URL alle due shell HTML esistenti. Non occorre aggiungere rotte pubbliche o toccare il registro F3.

`fetchProjectIndex()` usa `/generated/software/projects-index.json`; `fetchProjectDetail()` usa `/generated/software/projects/<slug>.json`. L'overlay serve esattamente quelle URL nel solo processo dedicato, più le due cover. Gli altri JSON del namespace software ricevono 404 JSON e non devono ricadere su dati pubblicati o HTML fallback. Il resto del sito conserva il comportamento dev esistente, inclusi i fallback locali delle API dati.

La distinzione è a livello di processo: `npm run dev` mostra il catalogo pubblicato; `npm run projects:preview` mostra solo il catalogo bozze su `/software`. Non fondere i due cataloghi. L'intero server preview riceve `X-Robots-Tag: noindex, nofollow` e `Cache-Control: no-store`; un banner leggibile marca la preview. Il componente dettaglio oggi rimuove il meta robots su successo: il veto indicizzazione deve quindi essere un header HTTP, non affidarsi al solo meta.

## File map

| File | Responsabilità |
| --- | --- |
| Create `docs/drafts/software-projects/preview.json` | Manifest esplicito delle due bozze e delle rispettive cover; non valido come contenuto M5. |
| Create `custom/software/project-draft-preview.js` | Caricare manifest e bozze, compilare Markdown sanitizzato, leggere cover confinandole alla directory bozze, costruire mappa HTTP in memoria. |
| Create `custom/software/project-draft-preview.test.js` | Catalogo, metadati provvisori, sanitizzazione, asset/path/symlink, preservazione dati originali. |
| Create `scripts/projects-preview-server.js` | Plugin dev, header/banner e creazione server Vite riusabile dai test. |
| Create `scripts/projects-preview-server.test.js` | Middleware, configurazione server, lifecycle/errori, modalità build rifiutata. |
| Create `scripts/preview-projects.js` | CLI limitata a bootstrap, URL, errori e chiusura SIGINT/SIGTERM. |
| Create `scripts/projects-preview.integration.test.js` | Test di non leakage ed eventuale test HTTP con opt-in per il bind. |
| Modify `package.json` | Aggiungere soltanto `projects:preview: node scripts/preview-projects.js`. |
| Modify `docs/software-content.md` | Comando locale, URL, limiti, separazione da pubblicazione e riavvio dopo modifiche. |

Nessuna modifica richiesta a `vite.config.js`, `.gitignore`, componenti JSX, shell HTML, schema, builder M5, `custom/pages.config.js` o fonti pubblicabili. `.gitignore` ignora già `public/generated/software/` e `dist`; la preview non produce file, quindi non richiede ulteriori ignore.

## Review Focus

1. Il processo preview è ancora aperto durante una build normale: artefatti di produzione restano privi di bozze (Task 3).
2. Manifest/asset mancante o path traversal/symlink esterno: avvio fallisce prima di listen, nominando il file, senza mutazioni (Task 1).
3. Richiesta sconosciuta nel namespace JSON o cover: 404 reale, nessun HTML fallback né progetto pubblicato (Task 2).
4. Deep link e reload di entrambe le schede: dati e cover della bozza corretta, banner e header sempre presenti (Task 2/3).
5. Porta occupata, bind negato o interruzione: errore leggibile/exit nonzero oppure chiusura pulita, nessun tentativo di esporre il server in rete (Task 2).

---

### Task 1: Catalogo bozze sanitizzato in memoria

**Files:** Create `docs/drafts/software-projects/preview.json`, `custom/software/project-draft-preview.js`, `custom/software/project-draft-preview.test.js`.

**Interfaces:** `loadDraftPreview({ draftDir }) => Promise<{ projects, resources }>`; `projects` è l'array compatibile con `SoftwareIndex`/`SoftwareProject`; `resources` è `Map<string, { contentType: string, body: Buffer|string }>` con sole URL allowlist. Nessun write. Riutilizzare `compileMarkdown`, `toProjectIndex` e `validateProjectMeta` da moduli esistenti. Un adattatore aggiunge `status: 'active'`, `featured: false`, `order` solo per validazione in memoria: `active` è convenzione tecnica della fixture preview, non dichiarazione editoriale sul prodotto; non salvarlo nel manifest o nelle bozze.

- [x] **Step 1 — RED:** creare fixture temporanea con manifest, due Markdown privi di YAML e cover SVG; scrivere i test qui sotto. Tutte le fixture sono create con fs nei test e cancellate in afterEach.

```js
const catalog = await loadDraftPreview({ draftDir });
expect(catalog.projects.map(p => p.slug)).toEqual(['packlog', 'photo-portfolio-template']);
expect(catalog.projects[0].bodyHtml).toContain('Da scrivere');
expect(catalog.projects[0]).not.toHaveProperty('productUrl');
expect(catalog.projects[0]).not.toHaveProperty('role');
expect(catalog.resources.get('/projects/packlog/packlog-draft-cover.svg').contentType)
  .toBe('image/svg+xml');
expect(JSON.parse(catalog.resources.get('/generated/software/projects-index.json').body))
  .toHaveLength(2);
expect(catalog.projects[0].bodyHtml).not.toMatch(/<script|onerror=|javascript:/i);
```

Aggiungere casi separati per manifest non-array, slug duplicato, slug riservato/`../`, proprietà inattesa, Markdown vuoto, file mancante, asset directory, source/cover symlink esterno e cover `%2e%2e`/backslash. Ogni errore deve nominare slug e file; fotografare l'albero `draftDir` prima/dopo per provare che il loader non scrive.

- [x] **Step 2 — eseguire RED:** `npx vitest run custom/software/project-draft-preview.test.js`; atteso errore import del modulo nuovo.
- [x] **Step 3 — implementare manifest e loader:** utilizzare questi valori espliciti, senza inferire metadata dai bullet del Markdown.

```json
[
  {
    "title": "PackLog",
    "slug": "packlog",
    "summary": "App mobile multipiattaforma per organizzare gli oggetti tra più abitazioni e preparare i viaggi con inventario e checklist.",
    "technologies": ["Flutter", "Dart", "Riverpod", "Drift", "SQLite", "GoRouter", "Freezed", "Geoapify"],
    "repositoryUrl": "https://github.com/davidetarsi/PackLog",
    "coverFile": "packlog-draft-cover.svg"
  },
  {
    "title": "Photo Portfolio Template",
    "slug": "photo-portfolio-template",
    "summary": "Template open source per un portfolio fotografico aggiornabile dalla dashboard: album e foto si gestiscono senza intervenire sul codice a ogni modifica.",
    "technologies": ["JavaScript", "Vite", "Cloudflare Workers", "Cloudflare R2", "Terraform"],
    "repositoryUrl": "https://github.com/davidetarsi/PhotoPortfolioTemplate",
    "coverFile": "photo-portfolio-template-draft-cover.svg"
  }
]
```

Il loader ammette solo le chiavi mostrate; deriva source `${slug}.md`, cover `/projects/${slug}/${coverFile}` e order dalla posizione. Verificare slug con schema M5 prima di leggere source. Ammettere coverFile basename con estensione `.svg`, senza `%`, slash/backslash, `..`, NUL, query/fragment. Per source e cover: `realpath(draftDir)`, `realpath(candidate)`, verifica `path.relative` confinata, `stat().isFile()`, quindi lettura. Non aggiungere resolver generici o fallback a `public/`.

```js
const { coverFile, ...metadata } = entry;
const project = {
  ...validateProjectMeta({ ...metadata, status: 'active', featured: false,
    order: index, cover: `/projects/${entry.slug}/${coverFile}` }, `${entry.slug}.md`),
  bodyHtml: compileMarkdown(markdown),
};
resources.set(project.cover, { contentType: 'image/svg+xml', body: svgBuffer });
resources.set(`/generated/software/projects/${project.slug}.json`, {
  contentType: 'application/json', body: JSON.stringify(project),
});
// Dopo aver caricato tutti i progetti:
resources.set('/generated/software/projects-index.json', {
  contentType: 'application/json', body: JSON.stringify(toProjectIndex(projects)),
});
```

Gli SVG sono quelli locali già ispezionati, usati come `<img>`; non importare SVG remote, non inserire SVG inline nel body. Restituzione catalogo solo dopo validazione completa; errore su ogni entry invalida. Nessun watch: alla modifica delle bozze riavviare il comando.

- [x] **Step 4 — GREEN:** rieseguire il test e `npx vitest run custom/software/project-content.test.js custom/software/project-schema.test.js custom/software/project-assets.test.js`. Esito finale: 4 file, 88 test passati. Nessun cambiamento ai moduli M5 richiesto.
- [x] **Step 5 — checkpoint:** `git diff --check` superato; nessun commit creato.

### Task 2: Server preview dedicato, senza output su disco

**Files:** Create `scripts/projects-preview-server.js`, `.test.js`, `scripts/preview-projects.js`; modify `package.json`.

**Interfaces:** `createDraftPreviewPlugin(catalog)` restituisce plugin Vite; `createProjectsPreviewServer({ root, createServerImpl = createServer })` carica catalogo, crea il server, ma NON esegue listen; restituisce ViteDevServer. La CLI esegue listen, stampa URL, gestisce segnali e chiusura. Importare Vite nel modulo server; non caricare la CLI nei test.

- [x] **Step 1 — RED:** testare middleware con request/response Connect simulati e configurazione con createServerImpl mock, senza socket.

```js
expect(options.server).toMatchObject({ host: '127.0.0.1', port: 4175,
  strictPort: true, open: false, fs: { strict: true } });
expect(options).toMatchObject({ root, configFile: path.join(root, 'vite.config.js') });
expect(options.plugins[0].apply).toBe('serve');
expect(options.plugins[0].enforce).toBe('pre');
expect(response.getHeader('X-Robots-Tag')).toBe('noindex, nofollow');
expect(response.getHeader('Cache-Control')).toBe('no-store');
expect(response.statusCode).toBe(404); // /generated/software/projects/unknown.json
expect(next).not.toHaveBeenCalled();
```

Esercitare index e entrambi i dettagli/cover con query string, HEAD (header e nessun body), metodo POST (405 sulle risorse preview), path con segmenti aggiuntivi, cover sconosciuta sotto ciascun namespace bozza, JSON non catalogato, URL malformata; testare un asset normale che chiama `next`. Verificare `apply: 'serve'` e assenza di `generateBundle`/scrittura file, e trasformazione HTML con banner esterno a `#software-root` e meta robots. Mock CLI lifecycle tramite funzione esportata `runProjectsPreview({ createServer, log, registerSignal })`, definita nel modulo server, non nella CLI; listen rifiutato chiude server e rilancia errore, segnali ripetuti chiudono una sola volta.

- [x] **Step 2 — RED:** `npx vitest run scripts/projects-preview-server.test.js`; atteso import mancante.
- [x] **Step 3 — implementare plugin/launcher:** plugin inline passato solo da questo comando, mai importato da vite.config.js. `configureServer` installa middleware anticipato; `enforce: 'pre'` deve posizionarlo prima del fallback normale. Header per tutte le risposte del server. Exact map per risorse; unknown `/generated/software/` o `/projects/packlog/` o `/projects/photo-portfolio-template/` produce 404 JSON, nessuna lettura dal filesystem da URL. `apply: 'serve'` esclude il plugin dai build; il launcher usa soltanto `createServer` e non esporta una API di build.

```js
const catalog = await loadDraftPreview({ draftDir: path.join(root, 'docs/drafts/software-projects') });
return createServerImpl({
  root, configFile: path.join(root, 'vite.config.js'),
  plugins: [createDraftPreviewPlugin(catalog)],
  server: { host: '127.0.0.1', port: 4175, strictPort: true,
    open: false, fs: { strict: true } },
});
```

Il banner statico è: `Bozza locale — contenuti e cover da approvare. Questa preview non pubblica i progetti.` Inserirlo con `transformIndexHtml` order post nei soli HTML Software, con markup `<aside aria-label="Stato della preview">`, margine/padding semplici e stile inline confinato al plugin. Non interferire con nav/footer o contenitore React; mantenere tema/fonts reali. HTTP robots copre anche meta rimosso da React. Non creare canonical di produzione da localhost; rimuovere eventuale canonical nella sola trasformazione preview della shell dettaglio. Template PAGE_* oggi non è risolto dai metadati build in dev: usare `injectPageMeta(html, { PAGE_TITLE: project.title, PAGE_DESCRIPTION: project.summary, PAGE_IMAGE: project.cover, PAGE_URL: '/software/' + project.slug, PAGE_SLUG: project.slug })`, importato da `src/utils/injectPageMeta.js`; identificare progetto dal path originale `context.originalUrl`. Per slug ignoto passare PAGE_TITLE `Preview progetto`, PAGE_DESCRIPTION/IMAGE vuoti, PAGE_URL/SLUG vuoti e rimuovere canonical. Testare esattamente il deep link originale dopo riscrittura fallback, prima di affermare che i metadati sono corretti.

La CLI risolve root rispetto a `import.meta.url`, rifiuta argomenti extra con errore leggibile, usa `runProjectsPreview`, stampa le tre URL `/software`, `/software/packlog`, `/software/photo-portfolio-template`. SIGINT/SIGTERM chiudono Vite una sola volta; errori `EPERM`/`EACCES` indicano bind locale negato, `EADDRINUSE` indica porta occupata; exitCode 1. Nessun cambio host o elevazione automatica.

- [x] **Step 4 — GREEN:** test Task 1/2 e `git diff --check`; aggiungere a package scripts `"projects:preview": "node scripts/preview-projects.js"`. Test del comando via npm: argomenti errati sono respinti prima del bind e non viene invocato il prebuild; build normale senza bozze verificata nel Task 3.
- [x] **Step 5 — checkpoint:** `git diff --check` superato; nessun commit e nessuno staging eseguiti.

### Task 3: Non leakage, percorso HTTP e documentazione

**Files:** Create `scripts/projects-preview.integration.test.js`; modify `docs/software-content.md`.

**Interfaces:** usa loader/plugin/server Task 1/2; invoca il builder M5 esistente via execFileSync, Vite build reale via API con root/config attuali ma `build.outDir` temporaneo esterno, oppure CLI con `--outDir` temporaneo e `--emptyOutDir`. Non aggiungere dipendenze o flag draft a Vite normale.

- [x] **Step 1 — RED:** fixture root isolata per CLI M5 con content vuoto, public vuoto e copia delle bozze in docs/drafts. Dopo caricamento catalogo preview, invocare lo script M5 dal repository con cwd fixture; controllare index `[]`, nessun dettaglio e sentinel invariato.

```js
const catalog = await loadDraftPreview({ draftDir: fixtureDraftDir });
expect(catalog.projects).toHaveLength(2);
execFileSync(process.execPath, [path.join(repoRoot, 'scripts/build-projects.js')], { cwd: fixtureRoot });
expect(JSON.parse(await readFile(path.join(fixtureRoot,
  'public/generated/software/projects-index.json'), 'utf8'))).toEqual([]);
expect(await readdir(path.join(fixtureRoot, 'public/generated/software/projects'))).toEqual([]);
```

La verifica build reale deve usare output temporaneo e confrontare file/byte, non soltanto package scripts: nessun `software/packlog/index.html`, `software/photo-portfolio-template/index.html`, JSON dei due slug o file `*-draft-cover.svg`; indice normale `[]` con sorgenti vuote. Cercare recursivamente anche negli asset JS/HTML/JSON le stringhe distintive `bozza non pubblicabile`, `BOZZA LOCALE`, `COVER DA SOSTITUIRE`, URL GitHub dei due manifest e slug bozza nei dati. Non vietare il termine generico preview, presente anche in infrastruttura normale.

- [x] **Step 2 — prova iniziale:** il test di non leakage produzione passa già sullo stato senza bozze nelle sorgenti M5; usato come baseline senza regressioni artificiali.
- [x] **Step 3 — test HTTP opt-in:** il test socket resta dietro `RUN_PROJECTS_PREVIEW_HTTP=1` e non è eseguito perché il bind nel sandbox era stato negato; è SKIPPED, non PASS browser. Il test ora controlla esplicitamente `Cache-Control: no-store` e `X-Robots-Tag: noindex, nofollow` sulle shell `/software` e `/software/<slug>`. HTTP e QA visuale restano UNVERIFIED.
- [x] **Step 4 — documentazione:** aggiunta sezione in `docs/software-content.md` con comando/URL, riavvio, banner/placeholder, esclusione da build/deploy ed errori porta/sandbox. Task 2 R4 e QA visuale restano aperti.
- [x] **Step 5 — verifica offline:** test mirati 43 passati/1 skipped; `npm run content:build` genera 0 progetti; suite `npm test` 105 file, 868 passati/2 skipped; `npm run build` completata. Scansione di `dist` conferma indice `[]`, nessuna route, cover o stringa delle bozze. `git diff --check` pulito. HTTP/browser non inclusi in questo PASS offline.
- [x] **Step 5a — correzione review Sol 6.1:** rilevato P2: Vite sostituiva l'header middleware `Cache-Control: no-store` con `no-cache` per HTML/static assets. Aggiunti gli stessi header a `server.headers` del solo server preview; test di configurazione aggiunto e verificato RED prima del fix, GREEN dopo. Test mirati: 43 passati/1 skipped; suite completa e build nuovamente verdi. Sol 6.1 ha confermato APPROVE e chiusura del finding.
- [ ] **Step 5b — HTTP e browser:** server autorizzato e aperto nel browser; viste `/software` e `/software/packlog` caricate a 1280×720 con banner, testi provvisori e placeholder visibili. Restano da verificare il test HTTP opt-in, i viewport 320/390/1440 px, indice → schede → ritorno, reload deep link, immagine caricata, tastiera e assenza di CTA demo/store inventata.
- [x] **Step 6 — consegna:** Sol 6.1 ha confermato APPROVE dopo la correzione; nessun commit/push/deploy automatico. HTTP/browser restano gate manuali distinti.

## Limite sandbox e criterio di completamento

Il precedente tentativo locale di server è stato negato dal sandbox (documentato nell'avanzamento R4). Non ripetere prove socket a più host/porte per aggirare il limite. Tutta la costruzione del catalogo, il middleware, il contratto server e la non inclusione nel build sono verificabili senza bind. Se il bind 127.0.0.1 è ancora negato, consegnare comando funzionante a livello di configurazione e test offline, marcando HTTP/rendering `UNVERIFIED`; Davide può avviare nel proprio terminale `npm run projects:preview` dal worktree, oppure il responsabile della sessione può utilizzare il normale percorso di autorizzazione del prodotto. Non chiedere permesso per sviluppare i file già autorizzati; una necessità di bind non giustifica cambiare l'esposizione del server.

Completato tecnicamente solo con test offline e build produzione verdi e assenza dimostrata di leakage. Completato visualmente soltanto dopo prova browser reale. L'approvazione di questa preview non chiude la pubblicazione R4: front matter finale, status reale, ruolo, risultati, CTA e cover restano da approvare separatamente.

**Stima:** 2–3 ore per adattatore/plugin/test di non leakage e documentazione; ulteriori 30–60 minuti per QA browser quando il bind è consentito. Stima basata sul riuso integrale delle due pagine/componenti e sulla necessità di testare middleware, lifecycle e produzione insieme; esclusa redazione editoriale o sostituzione cover.
