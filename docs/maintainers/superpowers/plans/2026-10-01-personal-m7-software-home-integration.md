# M7 — Software home and shared navigation implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rendere `/` una home Software riconoscibile dal concept del circuito, collegata ai progetti espliciti e alla pagina fotografica, con navigazione coerente in tutto il sito personale.

**Architecture:** lo slot personale `landing` monta React dentro `#landing` e consuma l'indice JSON statico prodotto da M5. Il circuito è SVG/CSS decorativo; i progetti selezionabili e la scheda sono HTML semantico. Lo slot personale `nav` sostituisce solo la navigazione, senza modificare il template; `/fotografia` resta una pagina autonoma raggiunta da link veri.

**Tech Stack:** React 19, JavaScript ESM, Vite 8 multipagina, CSS/SVG, Vitest 4 e JSDOM. Nessuna nuova dipendenza.

**Spec:** `docs/superpowers/specs/2026-09-21-software-photography-portfolio-architecture-design.md` §1–5 e §7–10; `docs/roadmaps/2026-09-29-sito-personale-fotografia-prima-software.md` M7; `docs/decisions/2026-09-26-react-personal-home.md`. Prevalgono le decisioni successive: `/about` integra i contatti, nessuna `/contatti` o `/contacts`; React è già usato nelle sole superfici personali.

## Decisione di design per M7

Il primo schermo mostra Davide e la proposta professionale, una mappa-circuito blu notte e, se esistono progetti `featured`, chip selezionabili con nome e tipologia leggibili. La scheda sottostante presenta il progetto scelto, la sua `summary` e una CTA diretta a prodotto/store/case study quando disponibile, più il dettaglio interno. Una carta fotografica con richiamo nautico e link testuale «Fotografia» resta visibile nell'esperienza, ma non sostituisce la priorità Software. Su mobile la topologia del circuito si semplifica: non è necessario riprodurre pixel per pixel il JPG mobile, né costruire una mappa panoramica. Niente nomi o testi dei quattro progetti del mockup vengono pubblicati finché non esiste il relativo Markdown.

Il design desktop è una composizione originale coerente con il mobile; il JPG non è una specifica desktop. Le animazioni sono limitate a hover/focus e transizioni brevi, disattivate con `prefers-reduced-motion`. La home non aggiunge librerie di animazione o route client-side.

## Global Constraints

- Lavorare solo sul branch `codex/personal-m7-software-home` nel worktree isolato; non toccare il checkout `staging` sporco, il repository `PhotoPortfolioTemplate`, Worker, R2, dashboard, album o dati Cloudflare.
- `content/projects/<slug>.md` resta l'unica fonte editoriale. L'indice `/generated/software/projects-index.json` è la fonte runtime. `featured: true` determina i progetti della home nell'ordine dell'indice; mostrare al massimo quattro chip, con link «Tutti i progetti» per gli altri. Non introdurre progetti, asset o metriche fittizi.
- Il fetch Software fallito non deve far sparire l'accesso a Fotografia e About. Indice vuoto o nessun `featured` deve produrre uno stato vuoto onesto, non circuiti etichettati come progetti inesistenti.
- Riutilizzare `primaryProjectAction()` di M6: `productUrl` → `storeUrl` → `caseStudyUrl`. `repositoryUrl` non è CTA primaria. Senza URL primario, il dettaglio `/software/<slug>` è la CTA disponibile.
- Software resta la home iniziale `/`; Fotografia è `/fotografia`, linkabile direttamente. I link album restano `/<album-slug>`. Contatti in `/about` soltanto. Non introdurre `/contacts` o `/contatti`.
- Lo slot `landing` deve restituire un handle `destroy()` idempotente che smonta React e ignora risposte asincrone tardive. Lo slot `nav` usa il contratto pubblico `mount(container, {site,texts})`; non raggiungere elementi fuori dal proprio contenitore.
- HTML leggibile e utilizzabile a 320, 390, 768 e 1440 px; target touch almeno 44×44 CSS px, focus visibile, contrasto WCAG AA, ordine di tab coerente, `aria-pressed` e `aria-controls` per la selezione, nessuna informazione solo cromatica. A 200% zoom non devono sparire CTA o navigazione.
- Le decorazioni SVG sono `aria-hidden` e `focusable="false"`; i contenuti informativi sono testo DOM. Nessuna interpolazione HTML non fidata o `dangerouslySetInnerHTML` nella home.
- Node.js `>=22.12.0`; nessuna dipendenza nuova. Non fare push, deploy, merge sul branch condiviso o modificare segreti.
- M4 staging resta aperto. M8 è responsabile dei contenuti/asset reali e dell'ottimizzazione finale; M7 deve però lasciare un'esperienza vuota presentabile.

## File map

| File | Responsabilità |
| --- | --- |
| `custom/slots.js` | Loader dei soli slot personali `landing` e `nav`. |
| `custom/landing/home-data.js` + test | Filtra i `featured`, preserva ordine e limita i chip senza mutare l'indice. |
| `custom/landing/SoftwareHome.jsx` + test | Circuito, selezione, scheda progetto, stato vuoto/errore e carta Fotografia. |
| `custom/landing/software-home.css` | Layout responsive e trattamento visivo del circuito. |
| `custom/landing/landing-slot.jsx` + test | Adattatore slot, fetch dell'indice M5, lifecycle React e fallback indipendenti. |
| `custom/navigation/nav-slot.js`, `personal-nav.css` + test | Navigazione comune Software/Fotografia/About, current-page e mobile. |
| `README.md`, `docs/roadmaps/2026-09-29-sito-personale-fotografia-prima-software.md` | Scoperta della home e stato M7; mantenere il gate M4 staging visibile. |

## Review Focus

1. Indice mancante, HTTP non-ok, JSON malformato: errore Software leggibile, link Fotografia/About attivi; Task 3.
2. Indice valido ma vuoto/senza `featured`: nessun chip fittizio o scheda stale; Task 1–2.
3. Variazione progetti 1/4/5 e duplicati di titolo: selezione per slug, ordine stabile, limite quattro, «Tutti i progetti» sempre accessibile; Task 1–2.
4. Risposta di fetch dopo `destroy()` o `pagehide`: nessun render dopo unmount; Task 3.
5. Percorsi `/`, `/software`, `/software/<slug>`, `/fotografia`, `/about`, album: nav presente, link corretti e stato corrente non fuorviante; Task 4.

---

### Task 1: dati dei progetti in evidenza

**Files:** creare `custom/landing/home-data.js` e `custom/landing/home-data.test.js`.

**Interfaces:** `selectFeaturedProjects(index, limit = 4) -> ProjectMeta[]`; l'indice è già ordinato da M5. Un indice non-array restituisce `[]`; un progetto senza `featured === true` non entra. Non filtrare per status: `featured` è la scelta editoriale autorevole, inclusi eventuali archiviati esplicitamente segnati featured.

- [ ] **Step 1 — test rosso:** verificare indice vuoto, non-array, input non mutato, ordine e limite con cinque fixture. Esempio: `expect(selectFeaturedProjects([{slug:'a',featured:false},{slug:'b',featured:true}], 4).map(p => p.slug)).toEqual(['b'])`; a cinque `featured` verificare i primi quattro.
- [ ] **Step 2 — RED:** `npx vitest run custom/landing/home-data.test.js` deve fallire per modulo/funzione assente.
- [ ] **Step 3 — codice minimo:** funzione pura basata su `Array.isArray(index)`, `.filter(project => project?.featured === true)` e `.slice(0, limit)`, con `limit` intero non negativo o default quattro.
- [ ] **Step 4 — GREEN:** rieseguire il test. Commit `feat(personal): select featured home projects`.

### Task 2: UI React della home Software

**Files:** creare `custom/landing/SoftwareHome.jsx`, `custom/landing/SoftwareHome.test.jsx`, `custom/landing/software-home.css`.

**Interfaces:** `<SoftwareHome site={site} projects={featuredProjects} status="ready|empty|error|loading" />`; ogni progetto ha `slug`, `title`, `summary`, `technologies`, URL opzionali di M5. Selezione locale per `slug`, non per indice né titolo. Importare `primaryProjectAction` da `../software/project-pages.js`.

- [ ] **Step 1 — test rossi:** con fixture realistica `featured` e senza repo: heading Software/identità, chip con nomi e tecnologie, primo selezionato, clic/tastiera sul secondo aggiornano scheda e `aria-pressed`; CTA primaria `productUrl` e link dettaglio distinti. Verificare `storeUrl`, `caseStudyUrl`, fallback solo dettaglio e assenza di link GitHub primario. Verificare `loading`, `empty`, `error` senza chip fittizi e presenza del link `/fotografia` in ogni stato.
- [ ] **Step 2 — RED:** `npx vitest run custom/landing/SoftwareHome.test.jsx` deve fallire per componente assente.
- [ ] **Step 3 — JSX minimo:** `<main>` con `h1` e proposizione esplicita «sviluppatore software e fotografo»; SVG circuito esclusivamente decorativo; elenco o gruppo di `button` con `aria-controls` e `aria-pressed`; `<section id="home-project-panel">` con `h2`, `summary`, azione da `primaryProjectAction`, sempre un link a `/software/<slug>` e un link a `/software`. La carta «Fotografia» rimanda a `/fotografia` e, se disponibile `site.heroUrl`, mostra una foto reale con alt pertinente. Per 0 progetti/errore mostrare messaggio distinto e il link all'indice.
- [ ] **Step 4 — CSS:** palette blu notte/ciano con accento magenta, bordo/chip e tracce ispirati al JPG; layout desktop con gerarchia leggibile, mobile con chip in flusso e scheda visibile senza sovrapposizione. Nessun contenuto essenziale posizionato solo in coordinate assolute. Definire breakpoint sulla necessità del contenuto (indicativamente 768 px), target 44 px, `:focus-visible`, `@media (prefers-reduced-motion: reduce)`. La carta fotografica deve essere riconoscibile ma secondaria.
- [ ] **Step 5 — GREEN:** rieseguire test, controllare con browser 320/390/768/1440 px e 200% zoom, correggere overflow/collisioni. Commit `feat(personal): build software circuit home`.

### Task 3: montaggio nello slot landing

**Files:** creare `custom/landing/landing-slot.jsx`, `custom/landing/landing-slot.test.jsx`; modificare `custom/slots.js` per il loader `landing`.

**Interfaces:** export default `{ mount(container, {data}) -> {destroy()} }`. Usare `fetchProjectIndex()` da `custom/software/project-pages.js` una sola volta; `data` è la Promise template con `{site,albums,albumsError,r2PublicUrl}`. `selectFeaturedProjects()` sceglie massimo quattro elementi. Non introdurre una seconda lettura di album/R2.

- [ ] **Step 1 — test rossi:** verificare rendering iniziale, risoluzione di `data` + indice, indice vuoto, fetch Software rifiutato, `data` rifiutata con identità minima e carta Fotografia, `destroy()` prima della risoluzione e doppio `destroy()`. Mockare `createRoot`, fetch e promessa differita; asserire nessuna render tardiva.
- [ ] **Step 2 — RED:** `npx vitest run custom/landing/landing-slot.test.jsx` deve fallire per adattatore assente.
- [ ] **Step 3 — codice minimo:** creare root subito, render `loading`, ottenere le due Promise in parallelo con esiti indipendenti (per esempio `Promise.allSettled`), chiamare `root.render(<SoftwareHome … />)` solo se non distrutto; `destroy()` imposta un flag e `root.unmount()` una sola volta. Se `data` fallisce, usare `siteConfig` dell'API pubblica come identità minima senza inventare contenuti.
- [ ] **Step 4 — GREEN:** test locale e `npm run build`; confermare che il bundle della home non importa parser Node (`gray-matter`, `marked`, `sanitize-html`) né modifica altre entry. Commit `feat(personal): mount software home in landing slot`.

### Task 4: navigazione condivisa, documentazione e gate

**Files:** creare `custom/navigation/nav-slot.js`, `custom/navigation/nav-slot.test.js`, `custom/navigation/personal-nav.css`; modificare `custom/slots.js`, `README.md` e la roadmap citata.

**Interfaces:** export default `{ mount(container, {site}) -> {destroy()} }`. Link brand `/`, poi `Software` `/software`, `Fotografia` `/fotografia`, `About` `/about`. Sulla home il link Software può avere `aria-current="page"` soltanto se la label descrive la modalità home; preferire `aria-current` sul brand per `/`, sul link Software per `/software` e `/software/<slug>`, Fotografia per `/fotografia` e album (se riconoscibili), About per `/about`. Non segnalare Fotografia come corrente per slug ignoti.

- [ ] **Step 1 — test rossi:** mount/unmount, escaping del nome sito via `textContent`, ordine/URL dei quattro link, stato corrente per `/`, `/software`, `/software/esempio`, `/fotografia`, `/about` e path ignoto. Verificare assenza di `/contatti` e `/contacts` nell'HTML. Per album non classificabili dalla sola URL, non inventare `aria-current`.
- [ ] **Step 2 — RED:** `npx vitest run custom/navigation/nav-slot.test.js` deve fallire per modulo assente.
- [ ] **Step 3 — codice minimo:** DOM semantico `<nav aria-label="Navigazione principale">`, brand e link testuali; `aria-current` calcolato dal pathname. Registrare loader `nav` in `custom/slots.js` insieme a `landing`. CSS mobile senza hamburger obbligatorio né link nascosti; se necessario la barra va su due righe con `--nav-height` coerente alla spaziatura delle pagine.
- [ ] **Step 4 — GREEN:** test locale; verificare nel browser la navigazione su home, Software, Fotografia, About, incluso ritorno e tab/focus. Fare build per controllare che tutte le entry importino lo slot personale.
- [ ] **Step 5 — docs:** in `README.md` linkare questo piano e indicare che `/` ora presenta Software e `/fotografia` resta condivisibile. Nella roadmap registrare M7 locale con hash/QA effettivi dopo l'implementazione, senza segnare M4 staging o M8 come chiusi.
- [ ] **Step 6 — gate finale:** `npm test` e `npm run build`, verifica browser 320/390/768/1440 e console senza errori, diff review contro `b719956`. Niente push/deploy. Commit `feat(personal): add shared portfolio navigation` e un eventuale commit docs/QA separato.

## Handoff e limiti

Consegnare commit, file modificati, output test/build e screenshot o nota di verifica visuale per le quattro viewport. Se non è possibile verificare nel browser, non dichiarare il gate visuale superato: riportare esattamente cosa resta da controllare. La quantità di contenuto reale, le cover e le prove su staging restano M8/M9 e M4; non simulare il loro completamento.
