# R4 — Contenuti reali e metadati pubblici — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pubblicare almeno due progetti Software autentici, completare il contenuto About e verificare album, asset e metadati delle pagine pubbliche senza inserire dati inventati.

**Architecture:** M5 resta l'unica fonte editoriale Software (`content/projects/<slug>.md`) e genera i JSON; M6/F3 genera indice e dettagli statici; M7 usa lo stesso indice per la home. R4 aggiunge prima un controllo locale degli asset che può essere sviluppato con fixture isolate. La pubblicazione dei contenuti, l'origine canonica e la verifica degli album attendono input espliciti di Davide; i relativi task non vanno marcati completati con fixture.

**Tech Stack:** Node.js `>=22.12.0`, JavaScript ESM, Markdown, Sharp già installato, Vite 8 multipagina, React 19, Vitest 4, Worker/R2 esistenti.

**Spec:** `docs/roadmaps/2026-10-01-sito-personale-design-system-qualita-release.md` (R4 e criteri comuni); `docs/software-content.md`; piani M5, M6 e M7 in `docs/superpowers/plans/`.

## Global Constraints

- Base di partenza: worktree `/private/tmp/photoportfolio-m3-YOnwQjJ7`, branch `codex/personal-r3-software`, HEAD `b86bbd2`; ricontrollare HEAD e stato prima dell'esecuzione. Non toccare il checkout `staging` o `PhotoPortfolioTemplate`.
- `content/projects/` contiene soltanto `.gitkeep` alla stesura del piano. Le fixture sintetiche restano nei test o in directory temporanee; mai in contenuto, `public/projects/` o `dist` consegnato.
- Un progetto è pubblicabile solo dopo selezione, verifica dei fatti e approvazione di testo, URL e immagini da Davide. Non ricavare claim dai README, dagli screenshot, da GitHub o da precedenti discussioni senza conferma.
- M5 richiede `title`, `slug`, `summary`, `status`, `featured`, `order`, `cover`, `technologies` e Markdown non vuoto. Cover locale `/projects/<slug>/<filename>`; `productUrl` → `storeUrl` → `caseStudyUrl` è la priorità CTA; `repositoryUrl` è secondario.
- Le rotte esistenti restano `/`, `/software`, `/software/<slug>`, `/fotografia`, `/about`, `/<album-slug>`. Non cambiare `/fotografia` in `/photography`: la decisione è aperta nella roadmap. Nessuna pagina Contacts separata.
- Non cambiare Worker, R2, dashboard, form, segreti o infrastruttura per redigere contenuti. Una rotta `/sitemap.xml` è in scope R4 solo dopo la decisione sull'origine canonica e la verifica dei dati album; deve avere test e review dedicati.
- `config/site.config.js` è seed iniziale, mentre l'identità live è gestita in R2 dal dashboard. Non presumere che una modifica al seed aggiorni il sito già migrato.
- Nessun push, merge o deploy implicito. R0 live, M4 staging, R5 QA trasversale e R6 release restano gate distinti. Le 4–6 ore della roadmap R4 escludono la redazione dei case study (3–6 ore per progetto se testi e screenshot non sono pronti).

## File map

| File | Responsabilità R4 |
| --- | --- |
| `custom/software/project-assets.js`, `.test.js` | Verificare che cover e immagini locali del corpo esistano in `public/` e non escano dalla directory pubblica. |
| `scripts/build-projects.js` e test | Eseguire il controllo degli asset prima di sostituire gli artefatti JSON M5. |
| `content/projects/<slug>.md` | Un file per ciascun progetto approvato; nessun file viene creato prima dell'input editoriale. |
| `public/projects/<slug>/` | Cover e screenshot approvati, ottimizzati e referenziati dai Markdown; non usare il bucket privato messaggi. |
| `config/texts.config.js`, `about.html`, `src/pages/about.js`, test esistenti | Solo contenuto About approvato e, se serve, markup semantico minimo per presentarlo. |
| `index.html`, `about.html`, `custom/pages/fotografia.html`, `custom/pages/software*.html`, `src/utils/injectSiteMeta.js`, `src/utils/customPages.js`, `vite.config.js`, test pertinenti | Metadati e URL assoluti delle pagine pubbliche dopo la scelta dell'origine canonica. |
| `src/worker/sitemap.js`, `.test.js`, `src/worker.js`, `src/worker.test.js` | Sitemap delle rotte pubbliche statiche, dei progetti generati e degli album live, se approvata la relativa origine. |
| `docs/qa/2026-10-04-personal-r4-content.md` | Evidenze: fonti/approvazioni senza dati sensibili, dimensioni asset, rotte, metadati, album e gate pendenti. |

## Review Focus

1. Markdown valido con cover o immagine inesistente: build fallisce nominando file e path, senza sostituire il JSON precedente (Task 1).
2. Path locale con `..`, escape codificato o symlink fuori da `public/`: build lo rifiuta, invece di includere file esterni (Task 1).
3. Progetto senza URL primario o senza repository: dettaglio interno resta raggiungibile e non compare una CTA esterna fittizia (Task 2).
4. Slug reali, titolo con Unicode/virgolette e più progetti: home/indice/dettagli, title, description e social preview puntano alla scheda corretta (Task 2 e 4).
5. Manifest album assente o non valido durante la richiesta della sitemap: non pubblicare una sitemap apparentemente completa con album omessi; risposta non cacheabile e gate SEO aperto (Task 4).

---

### Task 1: Guardia locale degli asset Software — eseguibile ora

**Files:** Create `custom/software/project-assets.js`, `custom/software/project-assets.test.js`; modify `scripts/build-projects.js`; create `scripts/build-projects.test.js` se non esiste un test CLI equivalente. Non modificare `content/projects/` o `public/projects/`.

**Interfaces:** `assertProjectAssets(projects, publicDir = 'public') -> Promise<void>` consuma gli oggetti validati restituiti da `loadProjects()`. Per ogni progetto controlla `cover` e gli `img[src]` presenti in `bodyHtml` sanitizzato; accetta solo path site-relative, risolve il file dentro `publicDir`, verifica file regolare e `realpath` ancora dentro `publicDir`. Il chiamante invoca la funzione **prima** di `writeProjectArtifacts()`.

- [x] **Step 1 — test RED:** in `project-assets.test.js`, creare fixture in `mkdtemp()` con `public/projects/alpha/cover.webp` e `screen.webp`; verificare successo, cover mancante, immagine nel corpo mancante, traversal semplice/codificato e symlink esterno. Gli errori devono citare `alpha` e il path problematico. La fixture Markdown/HTML è solo in memoria; pulire la directory temporanea nel test.
- [x] **Step 2 — test CLI RED:** predisporre un progetto valido in directory temporanea e un output JSON preesistente; con immagine del corpo mancante l'esecuzione termina non-zero e il JSON precedente resta identico. Usare processo isolato con directory temporanea, senza scrivere sotto `content/projects/` reale.
- [x] **Step 3 — eseguire:** `npx vitest run custom/software/project-assets.test.js scripts/build-projects.test.js`; verificato RED prima dell'implementazione e GREEN dopo.
- [x] **Step 4 — implementare:** ricavare `img[src]` dal `bodyHtml` con `jsdom` già installato; decodificare e rifiutare segmenti `.`/`..`, backslash, query, fragment e scheme; usare `path.resolve` e `realpath` per il confine `publicDir`. Rifiutare file mancanti o directory. In `scripts/build-projects.js` eseguire `loadProjects` → `assertProjectAssets` → `writeProjectArtifacts`; la sanitizzazione M5 non è cambiata.
- [x] **Step 5 — GREEN:** test mirati 9/9, `npm run content:build` (0 progetti reali), suite `npm test` (102 file, 825 passati, 1 saltato), `npm run build` e `git diff --check` completati. `/software` è presente; non sono generati dettagli per slug, né fixture/demo in `content/projects/`. Commit non creato.

**Review Sol 6:** APPROVE per il Task 1. La review indipendente non ha trovato problemi concreti: traversal, escape codificati e symlink esterni vengono rifiutati; il CLI esegue la validazione prima di sostituire gli artefatti. La review non chiude i task R4 che dipendono da contenuti reali e verifica visiva.

### Task 2: Due progetti approvati e asset — bloccato da Davide

**Precondizione:** Davide ha autorizzato questi due README pubblici come fonte per una bozza locale: `davidetarsi/PhotoPortfolioTemplate` e `davidetarsi/PackLog`. I contenuti possono verificare il flusso, ma non sono approvati per la pubblicazione. Ruolo, risultati, stato e ogni dettaglio non esplicito nel README restano marcati da confermare. Cover grafiche temporanee possono servire solo alla preview locale; screenshot/demo del README non diventano asset definitivi senza selezione e conferma esplicita. Se manca un URL prodotto/demo, registrare l'assenza; non sostituirlo con un link inventato.

**Avanzamento locale (2026-10-04):** preparate due bozze Markdown dai README pubblici e due SVG placeholder visibilmente marcati `BOZZA LOCALE` / `COVER DA SOSTITUIRE`, tutte conservate in `docs/drafts/software-projects/` fuori dalle directory lette dal generatore. La prima prova le aveva inserite per errore in `content/projects/` con `status: active` e quindi apparivano nel build; review indipendente ha rilevato il rischio e sono state spostate prima di concludere. La build corrente genera 0 progetti e non include le bozze; test suite e build sono passati. La preview visuale nel browser resta non verificata perché il sandbox ha negato l'apertura del server locale. Ruolo, stato funzionalità, risultato, CTA pubblica e cover definitive richiedono revisione/approvazione di Davide; Task 2 resta aperto. Nel README PackLog sono presenti GIF dimostrative, ma non è stato individuato un link a una demo interattiva o a uno store.

**Files:** Create `content/projects/<slug-approvato>.md` e `public/projects/<slug-approvato>/` per ciascun progetto; modify `docs/qa/2026-10-04-personal-r4-content.md`. Gli slug finali sono derivati dal titolo approvato e devono corrispondere ai filename.

**Interfaces:** schema e ordine M5 in `docs/software-content.md`; output `/generated/software/projects-index.json` e `/generated/software/projects/<slug>.json`; rotte F3 `/software/<slug>`; home M7 legge `featured: true`.

- [ ] **Step 1 — scheda editoriale:** registrare nel QA, per ogni affermazione destinata al sito, la fonte fornita da Davide e l'esito dell'approvazione; segnare esplicitamente campi assenti invece di stimarli. Concordare `status`, `featured` e `order`; almeno due `featured: true` se la home deve mostrare i due percorsi.
- [ ] **Step 2 — asset:** collocare solo file autorizzati in `public/projects/<slug>/`, produrre WebP delle cover/screenshot raster con Sharp già presente, confrontare leggibilità di testo UI e resa a dimensione d'uso, registrare pixel e byte prima/dopo. Non convertire SVG o alterare screenshot in modo che rappresentino funzioni inesistenti; alt descrittivo non vuoto per immagini informative nel Markdown.
- [ ] **Step 3 — contenuto:** creare un Markdown per progetto con `Problema`, `Ruolo e scelte`, `Risultato` basati sui fatti approvati; compilare i campi dello schema con date ISO/HTTPS solo se documentate. Nessuna metrica, cliente, logotipo o screenshot desunti da un repo privato senza via libera.
- [ ] **Step 4 — build:** `npm run content:build && npm run build`; controllare che l'indice abbia esattamente gli slug approvati, che i dettagli JSON e HTML esistano e che `dist/projects/<slug>/` contenga gli asset referenziati. `npm test` e `git diff --check` devono passare.
- [ ] **Step 5 — percorso reale:** nel browser locale aprire `/` → chip di ciascuno dei due progetti → `/software/<slug>` → CTA primaria approvata, se presente; controllare anche `/software`, reload/deep link, cover caricata (`naturalWidth > 0`), screenshot, link secondari, mobile 320/390 px e tastiera. Se una CTA esterna manca, il percorso interno si prova ma il requisito CTA prodotto/demo resta aperto e visibile nel QA.
- [ ] **Step 6 — review editoriale:** mostrare le due pagine e le anteprime a Davide; registrare approvazione/correzioni prima di considerarle pubblicabili. Il consenso a usare i README come bozze non è approvazione editoriale.

### Task 3: About basato su dati approvati — bloccato da Davide

**Precondizione:** Davide approva una bio breve per i metadati e il testo About, compresi identità professionale, link pubblici e formulazione dei contatti. La privacy/informativa del form resta un gate separato R0/R6; non inserire una dichiarazione legale improvvisata.

**Files:** Modify `config/texts.config.js`, `about.html`, `src/pages/about.js`, `src/pages/about.test.js` solo nella misura richiesta dal testo approvato; modify `config/site.config.js` solo per il seed/metadati build approvati e registrare che il documento R2 live richiede aggiornamento separato. Update QA record.

**Interfaces:** mantenere `#about-heading`, `#about-body`, `#about-form`, `startPage('about')` e `mountChrome`; `/about` continua a ospitare il form. Se basta un paragrafo, usare il contratto attuale `texts.about.body`; sezioni ulteriori richiedono markup semantico esplicito e test per ordine heading/form.

- [ ] **Step 1 — confronto:** leggere il testo approvato accanto a `texts.about.body`, `siteConfig.bio` e al valore live documentato di `site.json` senza esporre dati privati; identificare discrepanze, non sovrascrivere il live con `migrate`.
- [ ] **Step 2 — test RED:** verificare che `/about` mostri integralmente il testo approvato, heading ordinati, link approvati con `https:`, e form ancora montato; se cambia il seed bio, verificare title/description delle shell buildate. Evitare assertion su copy non ancora approvato.
- [ ] **Step 3 — implementazione e GREEN:** modificare solo i file necessari, eseguire `npx vitest run src/pages/about.test.js src/utils/injectSiteMeta.test.js`, `npm run build` e controllo browser `/about` a 320/390/1440 px. Aggiornamento R2 live e privacy rimangono nel gate di staging/release autorizzato.

### Task 4: URL, canonical, sitemap e anteprime — origine canonica necessaria

**Precondizione:** Davide conferma l'origine pubblica canonica HTTPS e decide se conservare `/fotografia` o migrare con redirect; questo piano assume la rotta attuale finché la decisione non cambia. Sono necessari gli slug Software approvati e il manifest album reale per chiudere la verifica. Non usare un hostname di preview come canonical di produzione.

**Files:** Modify `index.html`, `about.html`, `custom/pages/fotografia.html`, `custom/pages/software.html`, `custom/pages/software-project.html`, `src/utils/injectSiteMeta.js`, `src/utils/customPages.js`, `vite.config.js` e test collegati; create `src/worker/sitemap.js`, `src/worker/sitemap.test.js`; modify `src/worker.js`, `src/worker.test.js`; update QA record. Esporre l'origine approvata come `PUBLIC_SITE_ORIGIN` in build e come variabile Worker omonima nella configurazione di deploy R6; rifiutare un valore non HTTPS, con path/query/fragment o hostname di preview. Non hardcodare il dominio nei componenti.

**Interfaces:** `GET /sitemap.xml` restituisce XML con `/`, `/about`, `/software`, `/fotografia`, ogni `/software/<slug>` nell'indice generato e gli album pubblici validi del manifest R2. Origine del `<loc>` è quella canonica approvata. Nessun URL admin/API/generated/preview. Canonical e `og:url` del dettaglio Software sono assoluti e coincidono col sitemap; `og:image` delle cover è un URL HTTPS assoluto accessibile ai crawler.

- [ ] **Step 1 — test RED SEO:** con due progetti fixture e due album fixture verificare URL assoluti, XML escaped, ordine stabile, niente slug estranei/duplicati e niente URL di staging; manifest album o indice Software non valido deve dare errore non cacheabile invece di una sitemap incompleta. Verificare canonical/OG del dettaglio e cover assoluta; oggi `{{PAGE_URL}}` produce path relativo e `cover` è site-relative.
- [ ] **Step 2 — implementazione:** validare `PUBLIC_SITE_ORIGIN` una volta in `vite.config.js` per i metadati statici e in `sitemap.js` per la risposta Worker; comporre URL assoluti senza doppio slash e mantenere escaping F3. Leggere i progetti dalla copia buildata dell'indice via `env.ASSETS`, gli album da `_data/albums.json` usando la validazione esistente, deduplicare i path e serializzare XML con escaping; registrare soltanto `GET /sitemap.xml` prima del fallback album nel router Worker. Non aggiungere rotte Software al Worker.
- [ ] **Step 3 — GREEN:** `npx vitest run src/worker/sitemap.test.js src/worker.test.js custom/software/page-shells.test.js src/utils/customPages.test.js`, poi `npm test`, `npm run build`, `git diff --check`. Controllare in `dist` title, description, canonical e social meta dei due dettagli reali, `/software`, `/about` e `/fotografia` senza placeholder; aprire le cover via HTTP, non solo dal filesystem.
- [ ] **Step 4 — album e preview:** su ambiente autorizzato verificare almeno due album reali, cover/hero caricata, titolo/description/canonical del Worker, deep link e 404; confrontare `/sitemap.xml` con gli slug del manifest. Controllare le anteprime social con un fetch HTTP non autenticato del sorgente HTML e delle immagini: i crawler non eseguono React. Registrare esito per URL nel QA; se staging è protetto o privo di dati, segnare UNVERIFIED e lasciare aperto il gate.

### Task 5: Gate R4 e consegna

**Files:** Update `docs/qa/2026-10-04-personal-r4-content.md`; aggiornare README/roadmap solo dopo review e con stato locale/livello di verifica preciso.

- [ ] **Step 1:** rieseguire `npm run content:build`, `npm test`, `npm run build`, `git diff --check` sul commit candidato; annotare SHA, comandi, numeri reali e file generati.
- [ ] **Step 2:** verificare che `content/projects/` contenga solo i progetti approvati, `dist` nessun fixture/demo, cover e screenshot caricabili, due percorsi home→dettaglio verificati, CTA esterne reali dove presenti, About approvato, canonical/sitemap/social coerenti, album reali verificati.
- [ ] **Step 3:** classificare ogni voce `PASS`, `FAIL` o `UNVERIFIED` con evidenza e owner. R4 è chiuso solo se non rimangono `FAIL` o `UNVERIFIED` sui criteri R4; R5 e R6 restano aperti anche con R4 locale verde. Consegnare diff, QA e decisioni rimaste aperte senza push/deploy automatico.

## Input minimo e confini

**Domanda unica per Davide:** «Quali sono i primi due progetti reali che autorizzi a pubblicare? Per ciascuno, mandami fatti verificabili sul tuo ruolo e sul risultato, URL pubblici e cover/screenshot che posso usare (oppure indica esplicitamente cosa manca); conferma anche se posso pubblicare questi materiali.»

L'origine canonica, l'eventuale cambio `/fotografia` e il testo About possono essere decisi dopo la preparazione tecnica del Task 1, ma bloccano rispettivamente i Task 4 e 3. Non includere in R4 rebranding, redesign di About/galleria, migrazione del dominio foto, nuovi form, performance/a11y trasversale R5, staging/deploy R6 o modifiche ai bucket/secret R0.
