# T1–T3 — bonifica dipendenze, footer e QA

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Il coordinatore usa subagent-driven-development; un Luna 6 alla volta, review Codex fra task. Nessun subagente dell'implementatore.

**Goal:** Chiudere i tre follow-up locali autorizzati da Davide il 2026-10-10.
**Architecture:** Aggiornamenti mirati dei tool e adattatore del parser esistente; coordinamento del primo mount senza cambiare layout; readiness e diagnostica deterministiche per gli harness.
**Tech Stack:** Node, npm, gray-matter/js-yaml, React, Vite, Vitest, Playwright Chrome/WebKit.
**Spec:** `docs/roadmaps/2026-10-08-local-readiness.md`, sezione follow-up tecnici; richiesta esplicita dell'utente del 2026-10-10 autorizza piano ed esecuzione.

**Esecuzione:** Task1–3 completate e revisionate localmente il2026-10-10. [Review finale e riscontri indipendenti](../../qa/2026-10-10-technical-fixes-review.md); i checkbox sotto descrivono il piano originario, il registro/report è lo stato eseguito. Nessuna accettazione di release.

**Ruling T1 dopo audit del primo candidato:** il pin YAML4.1.1 descritto sotto introduce altri advisory; il target esecutivo è **4.3.2**, stessa major4, con override/adattatore invariati. La disponibilità è verificata nel registry e l'import gray-matter/contratto deve passare prima di proseguire. Il testo iniziale rimane per spiegare il tentativo, non autorizza mantenere advisory noti né scegliere YAML5.

## Global Constraints

- Base `8584997`, worktree `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`, branch `codex/personal-autonomous-prep-2026-10-05`. Non toccare il checkout Desktop o l'upstream.
- Un implementatore Luna 6 alla volta; review Codex e commit verdi locali fra task. Nessun push/merge/deploy, Cloudflare, secret, form reale o app nativa.
- Fix WebKit numerico, carta/focus `[13.9,43.82]`, zoom `2`, griglia, navigazione, async states e design invariati. Bozze non pubblicate; C1–C5/H1–H5 aperti.
- Nessun `npm audit fix --force`, downgrade gray-matter, upgrade React/Vite major o patch manuale a node_modules. Manifest con apply_patch, lockfile generato da npm; aggiornamenti dipendenze mirati autorizzati.
- Fare RED/GREEN per codice; iterando solo test mirati, suite completa una volta per task se codice cambiato. QA browser sequenziale, non concorrente alla suite completa. Warning esistenti vanno riportati, non occultati.
- Non nascondere footer/errori, riservare grandi altezze arbitrarie, aumentare ciecamente timeout o ritentare fino a PASS. Un limite reale non eseguibile rimane esplicito.

## Review Focus

1. YAML con array, booleani, date quotate, stringhe multilinea e diagnostica filename: stesso contratto e HTML sanitizzato.
2. Front matter malformato, tag eseguibili o linguaggio JavaScript: nessuna esecuzione di codice per leggere metadati.
3. Slot landing lento/fallito, dato o indice lento/errore, destroy tardivo: chrome e cleanup non restano bloccati; loading non aspetta l'indice.
4. Cold build 390/1440: footer non compare in cima prima del contenuto, nessun trucco CSS; misure di shift attribuite correttamente.
5. Geometria fallita/non stabile, CPU lenta, screenshot viewport/full-page: fail esplicito con diagnostica utile, non falso PASS.

## Task 1: Dipendenze e parser compatibile (T1)

**Files:** `package.json`, `package-lock.json`, `custom/software/project-content.js`, `custom/software/project-content.test.js`, `docs/software-content.md` se serve descrivere parser; creare `docs/qa/2026-10-10-t1-dependencies.md`.
**Interfaces:** preservare `loadProjects(contentDir)`, `compileMarkdown`, schema/artefatti e diagnostica; override del solo engine YAML nella API gray-matter esistente. T2/T3 consumano lockfile installato e test/build verdi.

- [ ] Registrare `npm audit --json`, runtime `--omit=dev`, `npm ls` delle catene. Baseline fresca: 4 high (wrangler→miniflare→sharp, source-map-js) e 4 moderate (gray-matter→js-yaml→argparse→sprintf-js), 3 GHSA unici. `npm view wrangler version` restituisce 4.149.0; js-yaml 4.1.1 dipende da argparse2, non sprintf-js.
- [ ] Aggiungere test reali a `loadProjects`: YAML validi con campi/schema e body invariati, multilinea/booleans/array/date quotate, YAML malformato con filename, `!!js/function` rifiutato. Per linguaggio JavaScript, fixture `---js\n(globalThis.__projectMatterExecuted = true, {})\n---\nbody`, aspettare rifiuto e flag assente; pulire il flag nel test. Osservare RED sulla guardia prima del fix. Le API documentate di progetto usano front matter YAML; JSON non eseguibile resta supportato come prima.
- [ ] Aggiornare wrangler entro major4 a patch corretta `^4.149.0`, risolvere source-map-js almeno1.2.2 con `npm update source-map-js`. Per rimuovere la catena YAML3 senza downgrade gray-matter: devDependency diretta `js-yaml: "4.1.1"`, override `"gray-matter": { "js-yaml": "$js-yaml" }`. Verificare audit e import; non scegliere automaticamente YAML5. Se4.1.1 presenta advisory ulteriori o incompatibilità, riportare al coordinatore prima di variare il contratto.
- [ ] Adattare il parser nel file esistente, sfruttando `options.engines` documentato nel README locale gray-matter:

```js
import { load as loadYaml } from 'js-yaml';
const rejectExecutableFrontMatter = () => { throw new TypeError('JavaScript front matter is not supported'); };
const frontMatterOptions = { engines: {
  yaml: { parse: loadYaml },
  javascript: { parse: rejectExecutableFrontMatter },
  js: { parse: rejectExecutableFrontMatter },
} };
// dentro il try esistente, diagnostica filename invariata:
parsed = matter(await readFile(sourceFile, 'utf8'), frontMatterOptions);
```

La guardia deve rifiutare senza eseguire la fixture; l'import gray-matter deve funzionare con gli alias legacy YAML4, e il custom engine evita safeLoad rimosso. Niente modifica al formato pubblicato, nessuna migrazione dei Markdown.
- [ ] Eseguire test contenuti/schema/preview e `npm test`, `npm run build`, audit full/runtime finali. Target zero advisory, ma non occultare nuovi rilievi né interpretarli come prova di sfruttabilità. `npm ls gray-matter js-yaml argparse sprintf-js source-map-js sharp miniflare wrangler` deve spiegare ogni versione/override e nessun dependency-invalid. Confermare che l'indice Software resta `[]` e le bozze non entrano nel build.
- [ ] Report con RED/GREEN, versioni prima/dopo, motivo override e rischio residuo; commit mirato, review Codex prima di T2.

## Task 2: Primo mount e footer home (T2)

**Files:** probabili `src/pages/index.js`, `src/pages/index.test.js`, `custom/landing/landing-slot.jsx`, `custom/landing/landing-slot.test.jsx`; creare un test integrazione React reale adiacente se il mock createRoot impedisce la regressione; creare `scripts/qa/home-footer-smoke.js` e `docs/qa/2026-10-10-t2-footer.md`. Evitare modifiche CSS/generali del template non necessarie.
**Interfaces:** landing `mount(container,{data}) → {destroy}` (anche promise ammessa dal contratto). Chrome rimane responsabile nav/footer; `owner.track` gestisce cleanup e cattura errori di mount. Non attendere fetchProjectIndex per il primo render.

- [ ] Riprodurre cold build a390×844 e1440×900, tre run ciascuno, API/immagini fixture/font fallback, PerformanceObserver con sources. Baseline V3: evento footer circa0.014771/0.010130, dovuto al mount chrome mentre landing è vuota. Il contenitore `#landing` è `display:contents`; una min-height su quel box non è soluzione.
- [ ] Scrivere regressioni RED: slot landing artificialmente ritardato, chrome non montato prima che il primo contenuto esista; se landing fallisce, il lifecycle deve ancora permettere chrome/cleanup. Test React reale per DOM loading presente quando mount ritorna, pur con dati/indice pending; rendering ready/error/empty indipendente e destroy invariati. Non limitarsi ad assert sul mock root.render.
- [ ] Provare la correzione minima di ordine/commit: il mount landing attuale chiama createRoot.render asincrono e ritorna prima del DOM. Valutare `flushSync` **solo sul primo render** fuori dal render React, e attendere `landingMount` prima di mountChrome (che deve comunque attendere data); `owner.track` risolve anche errori, non introdurre deadlock. Non serializzare i successivi aggiornamenti async o attendere l'indice. Se la riproduzione non conferma che questa combinazione risolve, fermarsi e riportare evidenze, non sommare hack.
- [ ] Eseguire RED/GREEN mirati, suite completa e build; harness su home con0/2/4 progetti e loading/error. Verificare nuovamente tre cold run perviewport: footer mai sopra landing iniziale e contributo degli eventi con source footer nullo o sotto0.001 in ciascun run. Non chiamare una somma grezza CLS standard; se resta un contributo significativo distinguere cause invece di dichiarare risolto. Footer deve comparire, essere raggiungibile e restare sotto contenuto su pagine corte/lunghe.
- [ ] Salvare script riusabile (server e browser sempre chiusi, fixture/risorse locali) e report prima/dopo, screenshot, limiti asset definitivi; commit verde. Review Codex prima di T3.

## Task 3: Readiness e diagnostica QA affidabili (T3)

**Files:** `scripts/qa/public-pages-browser.js`, `scripts/qa/photography-geography.js`, `scripts/qa/photography-overlays.js` solo se necessario; helper/test `scripts/qa/page-readiness.js` se mantiene runner leggibile; `docs/qa/2026-10-10-t3-browser-reliability.md`, README/roadmap/release checklist per stati finali.
**Interfaces:** mantenere CLI `--wide`, `--matrix`, `--only`, strict axe e filtro fail-closed. Readiness aspetta stato/tema/fonts/viewport/CTM della carta, e deve fallire se fallback o SVG assente. Gli errori devono riportare fase, route, viewport, page/console/request e screenshot diagnostico anche prima dell'inspector completo.

- [ ] Riprodurre/disaggregare cold server e primo scenario fotografia, poi screenshot full-page contro viewport sullo stesso stato stabile. Usare attesa esistente CTM/font quattro frame prima della prima cattura, non dopo. L'assenza di un problema riproducibile non permette attribuire causalità al carico CPU.
- [ ] Aggiungere regressioni RED comportamentali: carta placeholder iniziale→geometria dopo ritardo breve; assenza/fallback permanente deve fallire con reason e screenshot, selezione vuota sempreFAIL; viewport/CTM oscillante non deve passare dopo il cap di45frame. Estrarre la stabilità se utile e renderla esplicitamente assertiva (ora il loop di45frame termina senza verificare stabilità raggiunta).
- [ ] Correzione minima: readiness esplicita di geometria/tema/fonts, timeout configurato e motivato da misure (nessun retry generalizzato); eventuale warm-up solo server e documentato. La cattura **viewport** è prova della carta. Full-page può restare come catalogo/overview, con campo distinto `screenshotScope` e nota: non usarla per la copertura geografica. Non fare CSS di prodotto per correggere screenshot.
- [ ] Conservare/emettere diagnostica prima di context.close anche in failure, senza PII/secret e senza invii reali. Test esecutivo che forza errore geometry sul loopback deve produrre JSONFAIL, errore informativo, screenshot esistente, exitnonzero e serverchiuso. Test dell'helper non deve duplicare il suo algoritmo nelle aspettative.
- [ ] Run finale sequenziale Chrome e WebKit già installato: fotografia390/1440/3440, cold/ridimensionamento/reload e almeno un failure controllato; tre ripetizioni selettive per escludere PASS fortunato, non tutta matrix57×3. Verificare axe, overlay/menu/fonti e nofalsePASS. Suite/build finale una volta per task; audit snapshot aggiornato dal lock T1. Registrare eventuali instabilità residue, non attribuirle automaticamente al prodotto.
- [ ] README collega piano/report; roadmap chiude **solo** follow-up provati. Resta Safari reale e H1–H5/C1–C5. Commit locale dopo review, nessun push/deploy.
