# M5 — Software content foundations implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** compilare file espliciti `content/projects/<slug>.md` in dati statici validati per la futura home e le pagine Software, senza introdurre ancora UI o routing.

**Architecture:** una pipeline Node build-time legge front matter e Markdown, valida prima di scrivere, sanitizza l'HTML e produce un indice più un dettaglio JSON per progetto. M5 è codice solo del sito personale sotto `custom/software/`; M6 collegherà gli stessi metadati al registro F3 per `/software` e `/software/:slug`, senza nuove rotte nel Worker.

**Tech Stack:** JavaScript ESM, Vite 8, Vitest 4, Node, `gray-matter`, `marked`, `sanitize-html`. Dipendenze solo di sviluppo/build, non nel bundle browser.

**Riferimenti delle librerie:** [gray-matter](https://github.com/jonschlinkert/gray-matter) per il front matter, [Marked](https://marked.js.org/) per Markdown (il suo output non è sanitizzato), [sanitize-html](https://github.com/apostrophecms/apostrophe/blob/main/packages/sanitize-html/README.md) per l'allowlist Node. Verificare release/advisory correnti prima di installare.

**Spec:** `docs/superpowers/specs/2026-09-21-software-photography-portfolio-architecture-design.md` §7–10; `docs/roadmaps/2026-09-29-sito-personale-fotografia-prima-software.md` M5; `docs/pages.md` per il contratto F3. Questo piano sostituisce solo la tranche contenuti del vecchio `2026-09-21-personal-software-portfolio.md`.

## Global Constraints

- Eseguire dopo la review M4 sul branch personale isolato, non sul checkout `staging` sporco. M4 staging può restare un gate aperto, ma va segnalato; M5 non lo chiude.
- Nessun contenuto inventato in produzione: la directory può essere vuota e generare `[]`. I progetti reali saranno scelti/redatti in M8.
- `content/projects/<slug>.md` è l'unica fonte di inclusione. Nessun import README/GitHub, token o chiamata remota.
- GitHub è un link HTTPS facoltativo a `github.com/<owner>/<repo>`; la visibilità pubblica è responsabilità editoriale, non verificata via API.
- Conservare React per le superfici personali esistenti, senza migrare il template. Non modificare `src/worker*`, galleria, R2, dashboard, album o navigazione.
- Output generati in `public/generated/software/`, ignorati da Git; nessun Markdown grezzo o HTML non sanitizzato nel browser.
- `cover` obbligatorio nello schema. **Assunzione da confermare prima di M6:** nel MVP l'URL è un asset del sito sotto `/projects/<slug>/`; hosting esterno/R2 per le cover resta decisione aperta, non configurarlo in M5.
- Nessun push/deploy durante M5 senza autorizzazione separata. Usare test con fixture temporanee, non foto o dati privati.

## File map

| File | Responsabilità |
| --- | --- |
| `custom/software/project-schema.js` e `.test.js` | Normalizzazione e validazione del front matter, URL e coerenza filename/slug. |
| `custom/software/project-content.js` e `.test.js` | Lettura file, collisioni, compilazione/sanitizzazione, ordinamento e artefatti. |
| `scripts/build-projects.js` | CLI build-time con errore non-zero e diagnostica file/campo. |
| `content/projects/.gitkeep` | Directory di authoring vuota fino alla scelta editoriale. |
| `package.json`, `package-lock.json`, `.gitignore` | Dipendenze e hook `predev`/`prebuild`; output ignorato. |
| `docs/software-content.md` | Schema autorevole, esempio, regole di sicurezza e relazione con M6/F3. |

## Review Focus

1. File e front matter discordanti (`packlog.md` con `slug: altro`): errore con file e campo, nessun output nuovo.
2. Due file con stesso slug o `order` uguale: duplicati bloccano, parità di `order` risolta deterministicamente per slug.
3. Link `javascript:`/HTTP, GitHub non canonico e HTML pericoloso: build rifiuta gli URL, l'HTML finale non contiene script/event handler.
4. Progetto rimosso tra due build: nessun JSON obsoleto resta pubblicabile; errore di validazione non distrugge l'ultimo output valido.
5. Zero progetti: build, test e `npm run dev` funzionano, indice `[]`, nessun progetto segnaposto appare.

---

### Task 1: Contratto del progetto

**Files:** creare `custom/software/project-schema.js`, `custom/software/project-schema.test.js`.

**Interface:** `validateProjectMeta(raw, sourceFile)` restituisce un oggetto normalizzato oppure lancia `Error` contenente `sourceFile` e campo errato. Campi obbligatori: `title`, `slug`, `summary`, `status` (`active|completed|archived`), `featured` boolean, `order` intero >= 0, `cover`, `technologies` lista non vuota di stringhe. Opzionali: `productUrl`, `repositoryUrl`, `storeUrl`, `caseStudyUrl`, `startedAt`, `completedAt`, `role`. Slug lowercase/digit/dash, uguale al nome file; nessun campo sconosciuto. `cover` in M5 è `/projects/<slug>/<filename>` con estensione `.webp|.png|.jpg|.jpeg|.svg`, senza `..`, query o fragment. URL opzionali solo HTTPS; `repositoryUrl` senza credenziali/query/fragment e con esattamente due segmenti owner/repo su `github.com`.

- [ ] **Step 1: scrivere test rossi** per valido senza repo, campi obbligatori, status, boolean/order, slug diverso dal file, slug riservati (`software`, `about`, `fotografia`), cover unsafe, URL unsafe e date ISO non valide. Fixture minima:

```js
const valid = {
  title: 'PackLog', slug: 'packlog', summary: 'Organizza i bagagli.',
  status: 'active', featured: true, order: 10,
  cover: '/projects/packlog/cover.webp', technologies: ['Flutter'],
};
expect(validateProjectMeta(valid, 'packlog.md').slug).toBe('packlog');
expect(() => validateProjectMeta({ ...valid, repositoryUrl: 'javascript:alert(1)' }, 'packlog.md'))
  .toThrow(/packlog\.md.*repositoryUrl/);
```

- [ ] **Step 2: eseguire** `npx vitest run custom/software/project-schema.test.js`; deve fallire per modulo/funzione mancante.
- [ ] **Step 3: implementare** con funzioni pure e diagnostiche puntuali. Il template **non** esporta `SLUG_RE`/`RESERVED_SLUGS` dalla sua API pubblica: usare nel modulo personale la stessa forma documentata in `docs/pages.md` e una lista locale dei namespace personali/template rilevanti (`software`, `fotografia`, `about`, `admin`, `album`, `api`, `assets`, `index`), senza importare moduli interni né cambiare il template. Nessuna richiesta di rete per validare un URL.
- [ ] **Step 4: rieseguire** il test e aggiungere controllo di non mutazione input. Atteso: PASS.

### Task 2: Parser Markdown e dataset deterministico

**Files:** creare `custom/software/project-content.js`, `custom/software/project-content.test.js`.

**Interface:** `loadProjects(contentDir) -> Promise<Array<Project>>`, dove `Project = ProjectMeta & { bodyHtml }`; ordinamento `order` crescente, poi `slug` ASCII. `compileMarkdown(markdown) -> string` restituisce HTML sanitizzato. `toProjectIndex(projects)` elimina `bodyHtml` e mantiene i metadati richiesti da M6.

- [ ] **Step 1: installare** `gray-matter`, `marked`, `sanitize-html` come dev dependencies; aggiornare lockfile. Controllare versioni e advisory disponibili al momento dell'implementazione, senza fissare versioni storiche del vecchio piano.
- [ ] **Step 2: scrivere test rossi** con directory temporanee create da `mkdtemp`: 0 file, due progetti con ordine uguale, slug duplicato, YAML errato, body vuoto (da rifiutare con file e campo `body`), `<script>`, `onerror`, link `javascript:` e immagine remota nel body. Esempio:

```js
expect(compileMarkdown('## Risultato\n<script>alert(1)</script>'))
  .toContain('<h2>Risultato</h2>');
expect(compileMarkdown('[click](javascript:alert(1))'))
  .not.toContain('javascript:');
```

- [ ] **Step 3: eseguire** `npx vitest run custom/software/project-content.test.js`; atteso RED.
- [ ] **Step 4: implementare** lettura dei soli file regolari `*.md` direttamente sotto `contentDir`, front matter via `gray-matter`, Markdown via `marked`, sanitizzazione via allowlist esplicita (`h2`–`h4`, `p`, liste, `strong`, `em`, `blockquote`, `code`, `pre`, `a`, `img`). Permettere nei link solo HTTPS e URL site-relative; nelle immagini del body solo path site-relative, con `alt` non vuoto. Vietare `script`, `style`, `iframe`, SVG inline e attributi evento. Errori riportano file/campo; nessun corpo Markdown raw nell'indice.
- [ ] **Step 5: rieseguire** test e aggiungere regressione per stringhe Unicode/virgolette in titolo e descrizione, da serializzare come JSON valido. Atteso: PASS.

### Task 3: Artefatti, lifecycle e documentazione

**Files:** creare `scripts/build-projects.js`, `content/projects/.gitkeep`, `docs/software-content.md`; modificare `custom/software/project-content.js`/test, `package.json`, `package-lock.json`, `.gitignore`.

**Interface:** `writeProjectArtifacts(projects, outputDir)` emette `projects-index.json` e `projects/<slug>.json`. L'indice ha tutti i progetti validi nell'ordine normalizzato; il dettaglio aggiunge `bodyHtml`. M6 userà l'indice per `entries: () => ...` del registro F3, mappando `slug`, `title`, `summary -> description`, `cover -> image`.

- [ ] **Step 1: test rossi**: build con directory vuota produce indice `[]`; con un MD produce indice e dettaglio; dopo rimozione del MD il dettaglio non esiste più; un MD invalido non cambia l'output precedente. Verificare che il JSON dettaglio non contenga HTML pericoloso.
- [ ] **Step 2: implementare** la scrittura solo dopo validazione completa in una directory temporanea vicina all'output; sostituire soltanto `public/generated/software/` e scartare file obsoleti, preservando l'output precedente se il caricamento/validazione fallisce. Non toccare altri percorsi di `public/generated/`.
- [ ] **Step 3: CLI** `scripts/build-projects.js` che chiama `loadProjects('content/projects')` e `writeProjectArtifacts(..., 'public/generated/software')`; messaggi d'errore con file/campo e `process.exitCode = 1`. Nessun progetto demo nel repository.
- [ ] **Step 4: integrare** gli script:

```json
"content:build": "node scripts/build-projects.js",
"predev": "npm run content:build",
"prebuild": "npm run content:build"
```

Aggiornare `.gitignore` solo per `/public/generated/software/`; non ignorare `content/projects/`. In `docs/software-content.md` includere uno schema MD completo **come esempio documentale**, non come progetto pubblicato; spiegare che `featured` filtra solo la futura home, che M6 collega F3, che un repo GitHub non viene interrogato e che la scelta hosting cover resta aperta.
- [ ] **Step 5: verificare** `npm run content:build`, `npm test`, `npm run build`, `git diff --check`; controllare `public/generated/software/projects-index.json` e che `git status` non includa output generati. Build con zero progetti deve passare. Fare review di `package-lock.json` e del diff; nessun deploy.

## Gate M5 e stima

M5 è completo solo se una fixture MD valida genera JSON validato/sanitizzato e una fixture invalida blocca la build senza output parziale; il repository reale può restare con zero progetti. Nessuna pagina `/software` è promessa qui: è M6. **Stima 9–13 ore** di lavoro effettivo con test e review, basata su tre unità (schema 2–3 h, parser/sicurezza 3–4 h, artefatti/integrità 3–4 h, margine 1–2 h). Non include scrittura case study, asset reali, staging, Cloudflare o design del circuito.
