# M6 — Software pages implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** pubblicare un indice `/software` e una pagina statica `/software/<slug>` per ogni progetto Markdown valido, con metadati social, CTA utilizzabili e comportamento leggibile in assenza di contenuti o repository.

**Architecture:** M5 resta l'unica pipeline dei contenuti e genera JSON statici sanitizzati. M6 registra l'indice e la collezione tramite F3, usa React soltanto nelle pagine personali Software e carica a runtime gli stessi JSON generati; il Worker non riceve nuove rotte. Le pagine dettaglio esistono in produzione soltanto per gli slug presenti nell'indice al momento della build.

**Tech Stack:** JavaScript ESM, React 19, Vite 8 multipagina, Vitest 4, JSDOM, registro F3 `custom/pages.config.js`, JSON statici di M5.

**Spec:** `docs/superpowers/specs/2026-09-21-software-photography-portfolio-architecture-design.md` sezioni 1–3 e 7–13; `docs/roadmaps/2026-09-29-sito-personale-fotografia-prima-software.md` milestone M6; `docs/software-content.md`; `docs/pages.md`.

## Global Constraints

- Lavorare nel repository personale `PhotoPortfolio`, sul branch M6 derivato dal branch cumulativo M5; non modificare `PhotoPortfolioTemplate` né `src/worker*`.
- `content/projects/<slug>.md` resta l'unica fonte editoriale; nessun progetto demo o contenuto inventato viene committato.
- Consumare gli artefatti M5 sotto `/generated/software/`; non duplicare parsing, validazione o sanitizzazione nel browser.
- Registrare `/software` e `/software/:slug` con F3; nessuna rotta applicativa aggiunta al Worker.
- React è ammesso per le superfici personali Software; non migrare componenti generici del template.
- La CTA primaria segue l'ordine `productUrl`, `storeUrl`, `caseStudyUrl`; `repositoryUrl`, se presente, è sempre secondaria.
- Il corpo `bodyHtml` è già sanitizzato da M5; nessun Markdown grezzo viene inviato o interpretato nel browser.
- La cover usa per M6 il path locale già validato `/projects/<slug>/<filename>` e deve avere un fallback visivo se l'asset manca. La decisione repository/R2 per gli asset resta aperta per M8.
- La pagina `/software` deve funzionare con indice vuoto. In produzione uno slug assente non deve produrre alcun file HTML; in sviluppo il fallback F3 può servire la shell, che deve mostrare uno stato non trovato e `noindex`.
- Non cambiare la home `/`, la pagina `/fotografia`, gli album, la dashboard, R2, About o la navigazione globale: la loro composizione definitiva appartiene a M7/M8.
- Requisito runtime/build: Node.js `>=22.12.0`. Nessuna nuova dipendenza è necessaria per M6.
- Nessun push o deploy durante l'implementazione.

## File map

| File | Responsabilità |
| --- | --- |
| `custom/software/project-pages.js` e test | Lettura sicura dell'indice/dettaglio JSON, mapping F3 e scelta deterministica delle CTA. |
| `custom/software/SoftwareIndex.jsx` e test | Indice accessibile, stato vuoto/errore e card dei progetti. |
| `custom/software/SoftwareProject.jsx` e test | Dettaglio, cover con fallback, tecnologie, HTML sanitizzato e CTA. |
| `custom/software/software-pages.css` | Layout responsive delle due pagine, focus e movimento ridotto. |
| `custom/software/chrome.js` | Montaggio e distruzione di nav/footer tramite API pubblica del template. |
| `custom/software/index-entry.jsx` e `project-entry.jsx` con test | Bootstrap React, caricamento dati, slug, stati e cleanup. |
| `custom/pages/software.html` e `software-project.html` con test | Shell CSP-safe e metadati statici/F3. |
| `custom/pages.config.js` | Registrazione indice e collezione da artefatti M5. |
| `docs/software-content.md`, `README.md` | Percorsi pubblici, relazione M5/M6 e comandi di authoring. |

## Review Focus

1. Indice vuoto o fetch fallito: la pagina resta comprensibile, senza eccezioni o card inventate; Task 1 e 2 lo coprono.
2. Progetto senza URL primario o repository: nessun link vuoto, etichetta ingannevole o CTA GitHub promossa; Task 1 e 3 lo coprono.
3. Cover mancante e HTML dettaglio assente/malformato: fallback leggibile e nessuna interpolazione non fidata; Task 3 lo copre.
4. Slug noto, assente o con path extra: il runtime carica soltanto il dettaglio corretto, marca lo stato non trovato `noindex` e la build non emette HTML sconosciuti; Task 1 e 4 lo coprono.
5. Metadati con virgolette/Unicode e repository assente: titolo, description, canonical e Open Graph sono generati da F3 senza placeholder residui; Task 4 lo copre.

---

### Task 1: Contratto dati delle pagine Software

**Files:**
- Create: `custom/software/project-pages.js`
- Create: `custom/software/project-pages.test.js`

**Interfaces:**
- Consumes: indice M5 `Array<ProjectMeta>` e dettagli `ProjectMeta & { bodyHtml: string }`.
- Produces: `readProjectPageEntries(indexFile?) -> Promise<Array<{slug,title,description,image}>>`; `fetchProjectIndex(fetchImpl?)`; `fetchProjectDetail(slug, fetchImpl?)`; `primaryProjectAction(project) -> { href, label } | null`.

- [ ] **Step 1: scrivere test rossi** per indice vuoto, mapping F3 senza `bodyHtml`, risposta HTTP non-ok, JSON non-array, dettaglio non-oggetto, slug codificato in URL e priorità CTA. Usare fixture letterali, incluso un progetto con repository e uno senza:

```js
expect(primaryProjectAction({ productUrl: 'https://demo.example' }))
  .toEqual({ href: 'https://demo.example', label: 'Apri il progetto' });
expect(primaryProjectAction({ storeUrl: 'https://store.example', repositoryUrl: 'https://github.com/a/b' }))
  .toEqual({ href: 'https://store.example', label: 'Vai allo store' });
expect(primaryProjectAction({ repositoryUrl: 'https://github.com/a/b' })).toBeNull();
```

- [ ] **Step 2: eseguire** `npx vitest run custom/software/project-pages.test.js`; atteso RED per modulo mancante.

- [ ] **Step 3: implementare** funzioni pure e fetch con errori distinti (`Software index unavailable`, `Software project unavailable`). `readProjectPageEntries` legge per default `public/generated/software/projects-index.json`, verifica array e campi necessari e restituisce solo il contratto F3. `fetchProjectDetail` accetta solo slug `^[a-z0-9]+(?:-[a-z0-9]+)*$` prima di costruire `/generated/software/projects/${encodeURIComponent(slug)}.json`.

- [ ] **Step 4: rieseguire** il test e aggiungere regressioni per Unicode e immutabilità degli oggetti input. Atteso PASS.

- [ ] **Step 5: commit** con messaggio `feat(personal): add software page data contract`.

### Task 2: Indice React `/software`

**Files:**
- Create: `custom/software/SoftwareIndex.jsx`
- Create: `custom/software/SoftwareIndex.test.jsx`
- Create: `custom/software/software-pages.css`

**Interfaces:**
- Consumes: `projects: Array<ProjectMeta>`, `status: 'ready'|'empty'|'error'`.
- Produces: componente `<SoftwareIndex projects status />`; link dettaglio `/software/<slug>` e semantica riusabile dal bootstrap.

- [ ] **Step 1: scrivere test rossi** in JSDOM con `createRoot`/`act` per: heading e introduzione; due card ordinate come input; link dettaglio; tecnologie; stato; assenza del repository senza placeholder; stato vuoto e stato errore con `role="status"`/`role="alert"`.

```jsx
root.render(<SoftwareIndex projects={[withRepository, closedSource]} status="ready" />);
expect(container.querySelectorAll('[data-project-card]')).toHaveLength(2);
expect(container.querySelector('a[href="/software/packlog"]')).not.toBeNull();
expect(container.textContent).not.toContain('Repository non disponibile');
```

- [ ] **Step 2: eseguire** `npx vitest run custom/software/SoftwareIndex.test.jsx`; atteso RED.

- [ ] **Step 3: implementare** markup semantico (`main` resta nella shell, qui usare `section`, `h1`, lista/card `article`), copy italiano conciso e nessuna metrica GitHub. La cover è decorativa rispetto a titolo/summary ma mantiene `alt=""`; se fallisce, la card conserva un pannello con sigla del progetto. Il link della card porta sempre al dettaglio interno, non direttamente al repository.

- [ ] **Step 4: aggiungere CSS** con token locali, griglia a una colonna fino a `47.99rem`, due colonne da `48rem`, larghezza massima leggibile, focus `:focus-visible`, target minimi 44 px e `@media (prefers-reduced-motion: reduce)`. Non implementare il circuito della home M7.

- [ ] **Step 5: rieseguire** i test mirati. Atteso PASS.

- [ ] **Step 6: commit** con messaggio `feat(personal): add software project index`.

### Task 3: Dettaglio React `/software/<slug>` e bootstrap

**Files:**
- Create: `custom/software/SoftwareProject.jsx`
- Create: `custom/software/SoftwareProject.test.jsx`
- Create: `custom/software/chrome.js`
- Create: `custom/software/index-entry.jsx`
- Create: `custom/software/project-entry.jsx`
- Create: `custom/software/entry.test.jsx`
- Modify: `custom/software/software-pages.css`

**Interfaces:**
- Consumes: Task 1 `fetchProjectIndex`, `fetchProjectDetail`, `primaryProjectAction`; API pubblica `/src/api/index.js` (`fetchSite`, `fetchConfig`, `resolveSiteContent`, `siteConfig`, `slot`, `texts`, `slugFromPath`).
- Produces: `<SoftwareProject project status />`; `mountSoftwareChrome()` con handle `destroy()`; due entrypoint con cleanup su `pagehide`.

- [ ] **Step 1: scrivere test rossi** del dettaglio per titolo, summary, ruolo/date opzionali, tecnologie, `bodyHtml`, CTA primaria e repository secondaria. Coprire progetto senza repo, senza CTA primaria, cover in errore e stato non trovato. Verificare che `bodyHtml` assente non causi rendering di `undefined` e che il repository non diventi CTA primaria.

- [ ] **Step 2: eseguire** `npx vitest run custom/software/SoftwareProject.test.jsx`; atteso RED.

- [ ] **Step 3: implementare** il componente. Inserire `bodyHtml` esclusivamente nel contenitore del case study con `dangerouslySetInnerHTML`, documentando che proviene dalla sanitizzazione build-time M5. I link esterni usano `rel="noreferrer"`; repository ha testo `Vedi il repository pubblico`. Un link `Tutti i progetti` torna a `/software`.

- [ ] **Step 4: scrivere test rossi degli entrypoint** isolando fetch e slot: indice ready/empty/error; dettaglio con slug ottenuto da `slugFromPath('/software/:slug', location.pathname)`; slug nullo/dettaglio 404; `pagehide` rimuove listener, smonta React e distrugge nav/footer una sola volta. Lo stato non trovato aggiunge o aggiorna `<meta name="robots" content="noindex">`.

- [ ] **Step 5: implementare** `mountSoftwareChrome()` e i due entrypoint con lo stesso contratto di cleanup della pagina fotografia. Gli errori non devono sostituire la shell o impedire il cleanup.

- [ ] **Step 6: completare CSS** per header tecnico, cover, metadati, case study e CTA; a `max-width: 47.99rem` contenuto in una colonna, da `48rem` cover/testo possono affiancarsi. Il corpo Markdown conserva gerarchia e focus dei link.

- [ ] **Step 7: eseguire** `npx vitest run custom/software/SoftwareProject.test.jsx custom/software/entry.test.jsx`; atteso PASS.

- [ ] **Step 8: commit** con messaggio `feat(personal): add software project detail`.

### Task 4: Shell, registro F3, metadati e gate M6

**Files:**
- Create: `custom/pages/software.html`
- Create: `custom/pages/software-project.html`
- Create: `custom/software/page-shells.test.js`
- Modify: `custom/pages.config.js`
- Modify: `custom/software/project-pages.test.js`
- Modify: `docs/software-content.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: Task 1 `readProjectPageEntries()`; shell F3 con placeholder `{{PAGE_TITLE}}`, `{{PAGE_DESCRIPTION}}`, `{{PAGE_IMAGE}}`, `{{PAGE_URL}}`, `{{PAGE_SLUG}}`.
- Produces: pagine registrate `{ path: '/software', html: 'custom/pages/software.html' }` e `{ path: '/software/:slug', html: 'custom/pages/software-project.html', entries: readProjectPageEntries }`.

- [ ] **Step 1: scrivere test rossi** delle shell: lingua/site placeholder, viewport, title/description, Open Graph, Twitter card, canonical nel dettaglio, root React, script module esterno, nessun `script`/`style` inline, import del CSS dagli entrypoint. Verificare che il dettaglio usi tutti i placeholder F3 e che l'indice non usi `PAGE_*`.

- [ ] **Step 2: creare le shell HTML** copiando esattamente i font già usati da `index.html`. Il dettaglio usa:

```html
<title>{{PAGE_TITLE}} — {{SITE_NAME}}</title>
<meta name="description" content="{{PAGE_DESCRIPTION}}" />
<meta property="og:type" content="article" />
<meta property="og:title" content="{{PAGE_TITLE}}" />
<meta property="og:description" content="{{PAGE_DESCRIPTION}}" />
<meta property="og:image" content="{{PAGE_IMAGE}}" />
<meta property="og:url" content="{{PAGE_URL}}" />
<link rel="canonical" href="{{PAGE_URL}}" />
```

- [ ] **Step 3: aggiornare il registro F3** mantenendo `/fotografia`, aggiungendo l'indice prima della collezione e passando direttamente la funzione `readProjectPageEntries`. Aggiungere un test del contratto con un indice temporaneo di due progetti: uno con `repositoryUrl`, uno senza. L'entry F3 deve contenere solo `slug`, `title`, `description`, `image`.

- [ ] **Step 4: verificare deep link e 404 statico** con test che usa il contratto F3: i due slug noti producono esattamente `software/<slug>.html`; uno slug sconosciuto non compare negli output. Verificare che l'iniezione metadati gestisca Unicode/virgolette senza placeholder residui. È consentito importare le utility interne F3 soltanto nel test d'integrazione; il codice runtime sotto `custom/` importa solo `/src/api/`.

- [ ] **Step 5: aggiornare documentazione** spiegando `npm run content:build`, URL pubblici, priorità CTA, repository facoltativo, output generati e assenza di route Worker. Collegare la guida dal README senza dichiarare M4 staging chiuso.

- [ ] **Step 6: eseguire gate completi**:

```bash
npm run content:build
npm test
npm run build
git diff --check
```

Con repository reale vuoto, `dist/software.html` deve esistere, `dist/generated/software/projects-index.json` deve contenere `[]` e nessuna pagina progetto fittizia deve comparire. Controllare inoltre che `git status --ignored --short public/generated/software` mostri solo output ignorato.

- [ ] **Step 7: verifica browser locale** su `/software` a 320, 390, 768 e 1440 px: nessun overflow orizzontale, focus visibile, stato vuoto leggibile. Per dettaglio con repo e senza repo usare fixture di test o preview temporanea non committata; verificare CTA e cover fallback. Registrare ciò che non è verificabile senza dati reali come gate M8, non come successo M6.

- [ ] **Step 8: commit** con messaggio `feat(personal): register software pages`.

## Gate M6 e decisioni rinviate

M6 è completo quando il registro genera l'indice e soltanto i dettagli dichiarati, i metadati sono presenti nell'HTML statico, i componenti funzionano con e senza repository e uno slug inesistente non viene pubblicato. Il repository può restare senza progetti reali: contenuti, screenshot e verifica social con URL pubblico appartengono a M8/M9.

Restano fuori da M6: circuito e selezione in home (M7), navigazione globale definitiva (M7), scelta finale dell'hosting cover (M8), case study reali (M8), validazione degli URL pubblici social e staging Cloudflare (M9). M4 staging resta un gate fotografico aperto e separato.

**Stima:** 8–12 ore effettive, coerente con la roadmap: contratto e registro 2–3 h, indice 2–3 h, dettaglio/bootstrap 3–4 h, QA/documentazione 1–2 h.
