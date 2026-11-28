# Stato del sito personale — audit del 28 novembre 2026

Audit di centralizzazione della UI, architettura del codice e sicurezza, fatto prima di
portare la nuova dashboard e chiudere i quattro blocchi della parte fotografica.

## Perimetro e metodo

| Cosa | Riferimento |
|---|---|
| Codice di lavoro analizzato | `codex/personal-autonomous-prep-2026-10-05` @ `5395596` (04/11/2026) |
| Produzione e staging | `origin/main` = `origin/staging` @ `f262339` (23/09/2026) |
| Nuova dashboard | `PhotoPortfolioTemplate` `codex/dashboard-react-4-3-continuation-2026-09-29` @ `1e40961` |

Eseguito sul ramo di lavoro:

- `npx vitest run`: **207 file passati, 1 saltato; 1877 test passati, 4 saltati**.
- `npm run build`: riuscita (contenuti software, controllo atlante, Vite).
- `npm audit --omit=dev`: **0 vulnerabilità** nelle dipendenze di runtime. `npm audit` completo: 7 (5 moderate, 2 alte), tutte in strumenti di sviluppo o di build.
- Simulazione in memoria del merge con la nuova dashboard (`git merge-tree`).
- Scansione di segreti nel working tree e nella storia git: **nessun segreto**, solo falsi positivi nei piani che contengono gli stessi comandi di scansione.
- Lettura completa di `custom/`, `src/worker/`, delle utility di sicurezza e delle viste admin; lettura mirata della nuova dashboard.

Non verificabile da qui, perché richiede accesso a Cloudflare:

- se in produzione `TURNSTILE_SECRET` è impostato;
- quanti messaggi ci sono oggi in `_messages/` nel bucket pubblico;
- l'attributo `SameSite` del cookie di Access.

Lo segnalo dove conta.

## Stato degli ambienti

| Ambiente | Cosa contiene | Note |
|---|---|---|
| **Produzione** | `main` del 23/09: primo sync col template, vecchia dashboard vanilla, form contatti versione settembre | Contiene i problemi S1 e S2 qui sotto |
| **Staging** | Stesso commit della produzione | Non ha mai visto i lavori di ottobre e novembre |
| **Ramo di lavoro** | Atlante fotografico, sezione software, sync template fino a F3, form contatti rinforzato, sistema QA | Non distribuibile così com'è: vedi S3 |
| **Nuova dashboard** | Solo nel template, non ancora nel suo `main` | 22 conflitti di contenuto col ramo del sito |

## Sintesi delle priorità

| # | Area | Gravità | Dove | In breve |
|---|---|---|---|---|
| S1 | Sicurezza | **Alta** | produzione | Messaggi del form nel bucket foto pubblico; Turnstile fail-open; nessun rate limit |
| S2 | Sicurezza | **Alta** (mitigata dalla CSP) | produzione e ramo | HTML del visitatore iniettato nella vista Messaggi dell'admin |
| S3 | Sicurezza / deploy | **Bloccante** | ramo | `wrangler.json` senza bucket messaggi, rate limiter e sitekey: il form risponderebbe 503 |
| S4 | Sicurezza / merge | Media | template | Nessun controllo di origine sulle API admin della nuova dashboard; binding diversi |
| S5 | Privacy | Media | tutto | Google Fonts caricati dai server Google |
| U1 | UI | Alta | ramo | Tre sistemi di token paralleli con scale diverse |
| U6 | UI | Alta | ramo | Circa 60 stringhe scritte nei componenti, alcune duplicate |
| A2 | Architettura | Media | ramo | Cinque pattern ripetuti invece di componenti condivisi |
| A9 | Architettura | Media | tutto | Nessun linter, formatter o Stylelint: nessuno impedisce le regressioni |

---

## 1. Sicurezza

### Punti forti (da preservare)

- **Admin chiuso a due livelli.** Access copre `/admin` e `/api/admin`, e il Worker verifica il JWT di Access su ogni chiamata (`src/worker/access-jwt.js`): controlla algoritmo, `aud`, `iss`, `exp`, `nbf` e firma RS256; senza configurazione fallisce chiuso.
- **Protezione CSRF sul ramo:** le scritture admin cross-origin vengono rifiutate tramite `Origin` e `Sec-Fetch-Site` (`src/worker/admin-routes.js:51-63`).
- **Form contatti sul ramo** (`src/worker/contact-routes.js`):
  - rate limit per IP prima di leggere il corpo;
  - corpo limitato in byte e in tempo (`bounded-body.js`), UTF-8 rigoroso;
  - Turnstile obbligatorio con verifica di hostname e action;
  - bucket privato dedicato;
  - fail-closed se manca la protezione;
  - notifica ntfy senza email né testo del messaggio.
- **CSP rigorosa:** niente `unsafe-inline`, `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`; origini delle foto validate. È generata da una sola funzione (`src/utils/securityHeaders.js`) sia per `_headers` sia per il Worker.
- **Case study software sanificati** al momento della build: whitelist di tag, solo HTTPS o percorsi del sito, front matter JavaScript rifiutato (`custom/software/project-content.js`).
- **Componenti pubblici del template:** markup statico più `textContent`; meta delle pagine album con escape e replacer a funzione (`src/worker/page-meta.js`).
- **`validateDeploySecurity`** (`src/utils/deploySecurity.js`): verifica isolamento dei bucket staging/prod, segnaposto, namespace del rate limiter.
- Nessun segreto in git; `tfstate` e `tfvars` esclusi.

### S1 — Produzione: messaggi nel bucket pubblico, antispam assente (Alta)

Su `main` il form salva i messaggi in `env.BUCKET`, il bucket delle foto, servito pubblicamente da `r2.dev`. La chiave è `_messages/<ISO-timestamp>-<6 caratteri base36 da Math.random>.json`.

- **Esposizione:** nome, email e testo stanno in uno spazio pubblico. La chiave è difficile da indovinare, circa 31 bit casuali più il millisecondo, quindi lo sfruttamento pratico è improbabile. Ma è dato personale in un bucket pubblico: qualsiasi copia, backup o migrazione del bucket se lo porta dietro.
- **Turnstile fail-open:** `verifyTurnstile(token, env.TURNSTILE_SECRET ?? '')` restituisce `true` se manca il segreto. La CSP generata non contiene `challenges.cloudflare.com`, quindi la sitekey è vuota: il form **accetta tutto**.
- **Nessun rate limit**, e il corpo viene letto per intero con `request.text()`.

**Correzione.**

1. Il codice giusto esiste già sul ramo. Serve:
   - creare il bucket messaggi;
   - configurare Turnstile (azione manuale #9);
   - aggiungere il binding del rate limiter;
   - fare il deploy.
2. **Migrazione:** spostare gli oggetti `_messages/*` esistenti dal bucket pubblico a quello privato, poi cancellarli dal pubblico.
3. Se il deploy completo è lontano, valutare un hotfix minimo su `main`: rifiutare l'invio se manca il segreto.

### S2 — HTML del visitatore iniettato nell'admin (Alta, mitigata)

`src/admin/views/messages.js:55-64`, sia su `main` sia sul ramo, costruisce la riga con `innerHTML` interpolando `msg.name`, `msg.subject`, `msg.message` e `mailto:${msg.email}` senza escape. Il salvataggio non ripulisce niente (`src/utils/buildMessage.js`). Chiunque può scrivere markup che verrà renderizzato quando apri Messaggi.

- La CSP blocca gli script inline e gli handler `on*`. Restano possibili:
  - link e contenuti falsi nella dashboard (phishing);
  - un `<meta http-equiv="refresh">` che ti porta su un sito esterno;
  - DOM clobbering.
- `EMAIL_RE` (`src/shared/contact-rules.js:13`) accetta `"`, `<` e `>`, quindi si può uscire dall'attributo `href`.

**Correzione.**

- Costruire la riga con `textContent`, come fanno già i componenti pubblici.
- Restringere `EMAIL_RE` escludendo `"<>` e spazi.
- La nuova dashboard React non usa `innerHTML`, quindi il merge chiude il problema. Ma la produzione resta esposta finché non arriva il deploy: conviene una patch di poche righe prima.

### S3 — Il ramo non è distribuibile con l'attuale `wrangler.json` (Bloccante)

`wrangler.json` dichiara solo `BUCKET` e le variabili di Access, R2 e Turnstile, con la sitekey vuota. Mancano `MESSAGES_BUCKET` e `ratelimits.CONTACT_RATE_LIMITER`, sia in produzione sia in staging. Il codice del ramo li richiede: il form risponderebbe `503 PROTECTION_UNAVAILABLE` e la lista messaggi `503`.

`npm run security:check` rileverebbe tutto, ma **non è collegato** a `prebuild` né al deploy.

**Correzione.**

- Completare `wrangler.json` (o generarlo con `infra:sync`).
- Rendere `security:check` obbligatorio nel deploy, cioè nel comando di build di Workers Builds.
- Tenerne conto nel merge: il template cancella `wrangler.json` dal tracking.

### S4 — Nuova dashboard: CSRF e nomi dei binding (Media)

- Le API admin del template (`src/worker/admin-routes.js`, `draft-routes.js`) **non controllano l'origine**. Le scritture `PUT`/`DELETE` richiedono un preflight CORS che fallisce, quindi sono protette. `POST /api/admin/publish` senza corpo, invece, è una "simple request". Se il cookie di Access non è `SameSite=Lax` o `Strict`, da verificare nella dashboard di Cloudflare, una pagina esterna aperta mentre sei loggato potrebbe forzare la pubblicazione delle bozze.
- Il sito usa `MESSAGES_BUCKET` (solo messaggi); il template usa `PRIVATE_BUCKET` (messaggi e bozze). Nel merge va scelta una convenzione. Va aggiornato `deploySecurity.js`, che oggi controlla `MESSAGES_BUCKET`.

**Correzione.**

- Nel merge, spostare il controllo di origine del sito in un unico punto **prima** del dispatch delle route admin, così vale anche per bozze e publish.
- Riportarlo poi nel template.

### S5 — Google Fonts dai server Google (Media, privacy)

Le sette pagine HTML caricano `fonts.googleapis.com` e `fonts.gstatic.com`: ogni visita trasmette l'IP del visitatore a Google. In UE è considerato un trasferimento da giustificare (LG München, 20/01/2022). Allarga anche la CSP.

**Correzione:** servire i woff2 di Sora, Fraunces e IBM Plex Mono da `public/fonts/` con `@font-face` in un unico CSS. Poi togliere le due origini dalla CSP e il blocco `<link>` dalle sette pagine.

### S6 — Robustezza delle route admin (Bassa)

- Upload foto: `request.arrayBuffer()` legge tutto il corpo **prima** del controllo sui 10 MB (`src/worker/admin-routes.js:94`, uguale nel template `draft-routes.js:42`). Usare `readBoundedBody` con `MAX_PHOTO_BYTES`.
- `decodeURIComponent` senza `try` (`admin-routes.js:86, 182`): un `%` malformato produce 500 invece di 400. Il template lo ha già corretto in `draft-routes.js:21`.
- Nessun controllo dei magic byte WebP. Accettabile, perché la route è autenticata.
- Errori API metà codici (`STORAGE_ERROR`) e metà frasi in italiano (`'JSON malformato'`, `'File oltre 10MB'`): serve un unico contratto di errore a codici.

### S7 — Header e indicizzazione (Bassa)

- Aggiungere `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Resource-Policy: same-site`.
- Valutare `preload` su HSTS quando il dominio è definitivo.
- `X-Robots-Tag: noindex` su `/admin` e `/api/*`: oggi `/admin` ha solo il meta tag.
- Manca `robots.txt`, mentre la sitemap c'è.
- `src/worker/http.js` reimposta a mano quattro header già garantiti da `applySecurityHeaders`: è una duplicazione.

### S8 — Igiene del repository (Bassa)

- `.gitignore` non copre `.dev.vars*` (i segreti locali di Wrangler) né `.env.*`.
- `.superpowers/` e `mockups/*` sono in `.gitignore` ma contengono file tracciati: c'è incoerenza tra le regole e il contenuto.

### S9 — Dipendenze di sviluppo (Bassa)

`npm audit` segnala:
- `vite` 8.0.0–8.1.5 (alta, `launch-editor` del dev server);
- `undici` via miniflare e wrangler (alta, client HTTP locale);
- `sanitize-html` ≤ 2.17.7 (moderata, usato solo in build sui tuoi Markdown);
- `@vitest/mocker` (moderata).

Nessuna è nel bundle pubblicato. Basta `npm audit fix` con i test a confermare.

### S10 — Informativo

- La produzione è raggiungibile anche su `*.workers.dev`, dove Access non è applicato. Le API admin restano chiuse grazie al JWT verificato nel Worker. Quando il dominio è definitivo, valutare `workers_dev: false` e `preview_urls: false` per evitare contenuti duplicati e aggiramenti del WAF.
- Il sistema QA installa servizi systemd come `root`; il controller non ha `NoNewPrivileges` (probabilmente per creare i jail). Non riguarda il sito pubblico, ma merita una revisione separata prima di attivarlo in modo permanente sul VPS.

---

## 2. Centralizzazione della UI

### Punti forti

- I temi personali sono definiti con variabili (`custom/design-system/themes.css`) e applicati via `data-personal-theme`.
- Esiste una piccola libreria di primitive (`custom/ui/`: `ActionLink`, `SelectionButton`, `StatusMessage`, `EditorialPanel`, `PersonalDialog`) con test.
- La nuova dashboard ha token propri (`--admin-*`) derivati con `color-mix` e testi centralizzati in inglese e italiano.

### U1 — Tre sistemi di token paralleli (Alta)

| Sistema | File | Spaziature | Raggi | Font |
|---|---|---|---|---|
| Template | `theme/tokens.css` | `0.25 / 0.5 / 1 / 2 / 4rem` | `4 / 8 / 16px` | `--font-body/heading/mono` |
| Personale | `custom/design-system/tokens.css` | `4 / 8 / 12 / 16 / 24 / 32 / 48px` | `4 / 8 / 16px` | `--personal-font-*` (stesse famiglie, fallback diversi) |
| Dashboard | `src/dashboard/styles/tokens.css` (template) | `--admin-gap: 1rem` | `8px` | `--admin-font-*` |

Lo stesso concetto ha tre nomi e scale diverse. Le pagine About e Album usano i token del template, con il tema "Cinematic" scuro; le pagine personali usano i `--personal-*`. Per questo About non somiglia al resto del sito, ed è anche il blocco 3.

**Correzione.** I token personali diventano l'unica fonte primitiva. In un file `custom/theme.css` i token semantici del template si mappano sui personali (`--color-bg: var(--personal-bg)`, `--space-md: var(--personal-space-4)` e così via), per ogni tema. La dashboard si allinea tramite `adminTheme.js`, che già accetta override dal tema del sito. Risultato: un solo posto dove cambiare un colore o una spaziatura.

### U2 — Colori scritti a mano (Media)

- 29 colori letterali in `custom/photography/photo-atlas.css`: palette cartografica per terra, costa, batimetrie 20/50/100/200, griglia, bussola, carta delle stampe.
- Ombre `rgb(... / %)` in `personal-dialog.css`, `album-overlay.css`, `software-pages.css`.

**Correzione:**
- token di palette dell'atlante (`--atlas-land`, `--atlas-coast`, `--atlas-depth-20…200`, `--atlas-grid`, `--atlas-paper`);
- token di elevazione (`--personal-shadow-print-sm/md/lg`, `--personal-scrim`).

### U3 — Nessuna scala tipografica (Media)

Ci sono circa 30 valori diversi di `font-size` tra rem, px e nove `clamp()` diversi. Esistono solo due token: `--personal-font-size-body` e `--personal-font-size-caption`.

**Correzione:** scala `--personal-text-xs … --personal-text-3xl` più due o tre token "display" fluidi con `clamp()`.

### U4 — Breakpoint non coordinati (Bassa)

Ci sono 13 media query diverse: `600px`, `640px`, `30rem`, `40rem`, `43.999rem`, `44rem`, `48rem`, `64rem` e altezze `520/521px`.

**Correzione:** tre o quattro breakpoint standard documentati in `custom/design-system/` (con `@custom-media` via PostCSS, o almeno un registro commentato).

### U5 — Font definiti due volte e caricati sette volte (Bassa)

Le famiglie stanno sia in `theme/tokens.css` sia in `custom/design-system/tokens.css`. Il `<link>` è ripetuto in sette HTML. Con il self-hosting (S5) diventa un solo `@font-face` e un solo token per famiglia.

### U6 — Stringhe sparse e duplicate (Alta)

`config/texts.config.js` copre solo le pagine del template e la vecchia dashboard. Atlante, pagine software, navigazione e landing hanno circa 60 stringhe scritte nei componenti, compresi `aria-label` e `alt`. Duplicati trovati:

| Testo | Occorrenze |
|---|---|
| "Album non trovato" | `texts.config.js` + `AlbumOverlay.jsx` (×2) |
| "Tutte le serie ↓" / "Tutte le serie, vai al catalogo" | `PhotoAtlas.jsx` ×2 |
| "About e contatti" | `SoftwareHome.jsx`, `SoftwareIndex.jsx` |
| "Tecnologie" | `SoftwareHome.jsx`, `SoftwareIndex.jsx`, `SoftwareProject.jsx` |
| "Caricamento dei progetti" | `SoftwareHome.jsx`, `SoftwareIndex.jsx` |
| "Navigazione principale" | `nav-slot.js`, `PhotoAtlas.jsx` |
| "Tutti i progetti" | `SoftwareHome.jsx`, `SoftwareProject.jsx` ×4 |

Inoltre:
- il nome "Davide" è scritto nel codice: `SoftwareHome.jsx:18` (alt) e `:89` (fallback);
- la locale `'it-IT'` è scritta in due componenti;
- le etichette di `primaryProjectAction` stanno in un modulo dati (`project-pages.js:89-95`).

**Correzione.** Un unico `custom/texts.it.js`, con chiavi per area (`nav`, `photography`, `software`, `states`, `a11y`), da cui leggono tutti i componenti personali. Il nome viene da `site.name`, la locale da `siteConfig.language`. Nel merge si adotta `config/texts.it.js` del template, che contiene già le chiavi della nuova dashboard e del lightbox, al posto della copia divergente di 96 righe.

### U7 — Lingue (decisione da prendere)

Il sito è solo in italiano (`language: 'it'`). Il template supporta una lingua per build (`texts.config.js` in inglese, `texts.it.js` in italiano). Non c'è i18n a runtime e nessun prefisso `/en`. Alcune etichette restano in inglese per scelta o per caso: "About", "Software", "Case study".

**Raccomandazione:** restare in italiano, ma con le chiavi strutturate come in U6, così l'inglese diventa un file in più e non un refactoring. Decidere esplicitamente se "About" e "Case study" sono scelte di stile.

### U8 — Quattro mondi visivi

Le aree hanno quattro aspetti diversi:
- About e Album del template: scuro "Cinematic";
- Fotografia: carta chiara;
- Software: blu scuro;
- Dashboard: "camera oscura".

Fotografia e Software sono distinti per scelta. About invece è rimasta al tema del template. Da decidere nel blocco 3; con U1 il cambio diventa una mappatura di token.

---

## 3. Architettura e clean code

### Punti forti

- **Estensione senza toccare il template:** slot sostituibili, `custom/`, API pubblica, pagine personalizzate.
- **Copertura di test molto alta** (1877 test), con test di contratto su slot e API.
- **Validazione condivisa** client/Worker (`src/shared/content-rules.js`).
- **Iniezione delle dipendenze** nei handler del Worker per i test.
- **Scrittura atomica** degli artefatti dei progetti con rollback (`writeProjectArtifacts`).
- **Componenti pubblici del template** semplici e con responsabilità singola.

### A1 — Codice morto (Bassa, facile)

| Cosa | Prova |
|---|---|
| `custom/photography/AlbumSheet.jsx` | Non importato da nessun file |
| ~30 regole CSS `photo-atlas__panel*`, `__logbook-stamp`, `__next`, `__preview-fallback` | Usate solo da `AlbumSheet` |
| `src/personal/react-slot-probe.jsx` (+ test) | Prova di fattibilità del 30/09, superata dalla landing vera |
| Vecchia dashboard `src/admin/` (29 file) e `src/pages/admin.js` | Da rimuovere quando entra la nuova dashboard |

### A2 — Pattern ripetuti invece di componenti (Media)

| Pattern | Occorrenze | Componente proposto |
|---|---|---|
| Immagine con ripiego su errore (`useState` + `onError`) | `AlbumPrint`, `AlbumSheet`, `PhotographyImage`, `ProjectCard`, `Cover` | `custom/ui/FallbackImage.jsx` |
| Copertina progetto con monogramma | `SoftwareIndex.jsx` `ProjectCard`, `SoftwareProject.jsx` `Cover` | `custom/software/ProjectCover.jsx` |
| Elenco tecnologie (4 rese diverse) | `SoftwareHome` `ProjectPanel`, `ProjectChip`, `ProjectCard`, `SoftwareProject` | `custom/ui/TechnologyList.jsx` con varianti |
| Stati caricamento / errore / vuoto | `SeriesList`, `SoftwareHome` `ProjectState`, `SoftwareIndex`, `SoftwareProject` | `custom/ui/AsyncState.jsx` con testi da U6 |
| Confronto di rettangoli con tolleranza | `PhotoAtlas.jsx:102, 124`, `AlbumComposition.jsx:15` (+ `overlaps` in `AtlasArtwork.jsx:3`) | `custom/photography/geo/rects.js` |
| Link "Tutte le serie" | `PhotoAtlas.jsx:160, 194` | Un componente `AllSeriesLink` |

### A3 — Ciclo di vita delle pagine riscritto tre volte (Media)

`custom/photography/entry.jsx`, `custom/software/index-entry.jsx` e `custom/software/project-entry.jsx` ripetono:
- creazione della root React;
- flag `disposed` e handler `pagehide`;
- montaggio di header e footer;
- rendering di caricamento ed errore.

Il template ha già `createPageLifecycle` (`src/core/page.js`), ma non lo espone nell'API pubblica.

**Correzione:** un helper `mountReactPage({ rootId, initial, load, render, chrome })` in `custom/`. Meglio ancora, esportare il ciclo di vita dall'API pubblica del template e costruirci sopra.

### A4 — Caricamento di sito e configurazione duplicato (Media)

`fetchSite` + `fetchConfig` + `resolveSiteContent` + scelta di `r2PublicUrl` compaiono in `photography/entry.jsx` e in `software/chrome.js`. Le due versioni gestiscono gli errori in modo diverso.

**Correzione:** una sola funzione `loadSiteContext()`.

### A5 — `PhotoAtlas.jsx` fa troppe cose (Media, SRP)

In 209 righe gestisce:
- fetch e validazione dello schema della geometria;
- misura dei rettangoli riservati con `ResizeObserver` e font;
- menu, overlay album e gestione del focus.

**Correzione:**
- estrarre `useAtlasGeometry()`, con `isAtlasGeometry` in `geo/schema.js`;
- estrarre `useReservedRects()` e `AtlasMenu`.

Il componente resta il compositore.

### A6 — Primitiva generica legata a una sezione (Bassa, OCP)

`PersonalDialog.jsx:88` fissa `data-personal-theme="photography"`. Usato nella sezione software, apparirebbe col tema sbagliato.

**Correzione:** prop `theme`, con default ereditato dal contesto.

### A7 — Due modi di rendere la navigazione (Bassa)

`custom/navigation/nav-slot.js` (DOM vanilla) e il menu di `PhotoAtlas.jsx` (React) rendono entrambi `personalLinks`. I dati sono condivisi, il che va bene, ma il markup e l'etichetta accessibile sono duplicati. Accettabile finché il template resta framework-neutral. Si semplifica con un componente React di navigazione montato anche dallo slot.

### A8 — `src/utils/` mescola quattro contesti (Media)

| Contesto | Moduli |
|---|---|
| Build (Vite) | `buildHeaders`, `buildWarnings`, `customPages`, `customPagesPlugin`, `customTheme`, `devRouteFallback`, `publicPageSeo`, `injectSiteMeta` |
| Script CLI | `decideMigration`, `deploySecurity`, `renderWrangler`, `injectPageMeta` |
| Worker | `buildMessage`, `notifyBody`, `securityHeaders` |
| Browser | `findAlbumBySlug`, `formatText`, `slugFromPath`, `validateConfig`, `resolveHeroUrl` |

**Correzione:** `src/build/`, `src/worker/lib/`, `src/shared/`, `src/admin/lib/`. Va fatto nel template, perché sono file suoi.

### A9 — Nessuno strumento che imponga lo stile (Media)

Mancano ESLint, Prettier, Stylelint ed `.editorconfig`. Si vede:
- punto e virgola a metà (`src/worker.js` senza, gli altri con);
- identificatori in italiano e in inglese nello stesso codice (`inviaNotifica`, `messaggio`, `esito`, `segnaposto`, `origini`);
- payload di errore misti.

**Correzione:**
- **Prettier;**
- **ESLint** in flat config con `react-hooks` e `jsx-a11y`;
- **Stylelint** con `color-no-hex` e `declaration-property-value-disallowed-list` fuori dai file di token. Quest'ultimo rende la centralizzazione **verificata automaticamente** invece che affidata alla memoria.

### A10 — Divergenza dal template (Media)

Il sito modifica circa 40 file del template: Worker, build, pagine, infra. Ogni sincronizzazione paga questi conflitti: oggi sono 22. Diverse modifiche sono miglioramenti generali che conviene riportare nel template:
- controllo di origine;
- `bounded-body`;
- `securityHeaders` e sitemap;
- SEO delle pagine pubbliche;
- `deploySecurity`.

### A11 — Il sistema QA occupa metà del repository (Bassa)

`ops/qa`, `scripts/qa`, `docs/qa` e i config Vitest/Playwright dedicati sono circa metà dei commit e dei file. Non sono il sito. Valutare di spostarli in un repo o pacchetto proprio, così il sito resta leggibile e il QA ha il suo ciclo di rilascio.

### A12 — Bundle (Bassa)

React finisce in un chunk chiamato `StatusMessage-*.js` (221 kB, 69 kB gzip). Funziona, ma il nome è fuorviante e la cache non è ottimale. Conviene un `manualChunks` con `vendor-react`.

---

## 4. Nuova dashboard (template): stato e note per il merge

**Bene:**
- token `--admin-*` con temi derivabili dal sito;
- testi centralizzati in inglese e italiano;
- nessun `innerHTML`;
- stato remoto con TanStack Query;
- componenti UI condivisi in `src/dashboard/ui/`;
- bozze e pubblicazione separate dal pubblico (`PRIVATE_BUCKET`).

**Da sistemare nel merge:**
1. Controllo di origine unico prima del dispatch delle route admin (S4).
2. Un solo nome di binding privato. `deploySecurity.js` va aggiornato di conseguenza.
3. `wrangler.json`: il template lo cancella dal tracking. La configurazione reale del sito va preservata a mano (lezione del 23/09).
4. Testi: passare a `export { texts } from './texts.it.js'` del template più l'overlay personale di U6.
5. Quattro colori letterali in `ui.css`, `album.css`, `site.css`: portarli nei token.
6. Upload: lettura del corpo limitata prima del controllo sulla dimensione (S6).

---

## 5. Piano d'intervento proposto

Ordine coerente con quello già concordato: dashboard, sync, blocchi 1–3, blocco 4.

**Fase 0 — Produzione, subito (decidi tu).** S1 e S2 riguardano il sito online oggi. Due strade:
- (a) hotfix minimo su `main`: `textContent` nella vista Messaggi, `EMAIL_RE` più stretta, configurazione di Turnstile (#9);
- (b) accettare il rischio fino al deploy del ramo.

Raccomando (a): sono poche righe e chiudono l'unico problema sfruttabile da un anonimo.

**Fase 1 — Durante il sync della dashboard:**
- S3: `wrangler.json` completo e `security:check` nel deploy;
- S4: CSRF unico e binding;
- S6;
- testi del template in italiano (U6, parte template);
- rimozione della vecchia dashboard (A1).

**Fase 2 — Fondamenta della UI**, prima dei contenuti, così la rifinitura del blocco 1 lavora già sul sistema giusto:
1. strumenti: Prettier, ESLint, Stylelint (A9);
2. token unici (U1–U5) e font self-hosted (S5);
3. testi in un unico file (U6);
4. componenti condivisi e pulizia (A1–A6).

**Fase 3 — Blocchi 1–3:** contenuti, accettazione, dominio. Il blocco 3 include la decisione su About (U8) e gli header S7.

**Fase 4 — Blocco 4:**
- staging e pubblicazione;
- migrazione dei vecchi `_messages/` fuori dal bucket pubblico (S1);
- collaudo e rollback.

**Dopo:** riportare nel template le modifiche generali (A10); valutare lo spostamento del QA (A11).
