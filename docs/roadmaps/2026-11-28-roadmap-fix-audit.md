# Roadmap delle correzioni — dall'audit del 28 novembre 2026

Fonte: `docs/audit/2026-11-28-stato-del-sito.md`. I codici (S1, U6, A2…) rimandano alle voci dell'audit.

**Ordine deciso:** prima tutte le correzioni, dalla più urgente alla meno urgente, poi il merge della nuova dashboard nel sito, poi i quattro blocchi della parte fotografica.

**Unità di stima:** una *sessione* = 2–4 ore di lavoro concentrato.

## La regola che tiene insieme l'ordine

Correggere *prima* del merge funziona solo se le correzioni non aumentano i conflitti. Ogni voce dice **dove** si lavora:

| Dove | Quando si usa | Perché |
|---|---|---|
| **main** | Problemi attivi in produzione | Il sito online non può aspettare il merge |
| **template** | File che appartengono al template (Worker, build, pagine, header) | Arrivano nel sito *con* il merge, invece di andargli contro |
| **sito** | Solo `custom/`, `config/` del sito, `wrangler.json`, documenti | Il template non tocca mai `custom/`: zero conflitti |

Nel sito **non si modificano file del template** fino al merge. Se serve, la modifica si fa nel template.

## Flusso di lavoro per ogni voce

1. Ramo dedicato dal punto giusto (`main` del sito, `main` del template o ramo di lavoro del sito).
2. Test che riproduce il problema, poi la correzione (TDD dove ha senso).
3. `npm test` e `npm run build` verdi.
4. PR: decidi tu se unire.
5. Per la produzione: prima staging, poi lo **stesso tree** in produzione, come da procedura del 23/09.

---

## P0 — Urgente: produzione, sfruttabile da chiunque

Ramo `hotfix/messaggi-e-turnstile` da `main` del sito.

| ID | Audit | Cosa | Fatto quando | Stima |
|---|---|---|---|---|
| R0.1 | S2 | Vista Messaggi della vecchia dashboard costruita con `textContent` e `href` impostato come proprietà; `EMAIL_RE` che esclude `"`, `<`, `>` | Un messaggio con `<meta http-equiv="refresh">` nel nome e `"` nell'email appare come testo; test dedicati | 0,5 |
| R0.2 | S1 | Turnstile attivo in produzione. **Codice:** senza segreto il form rifiuta invece di accettare. **Tuo:** widget Turnstile, `TURNSTILE_SITEKEY` in `wrangler.json`, segreto con `wrangler secret put` (azione manuale #9) | La CSP pubblicata contiene `challenges.cloudflare.com`; un invio senza token riceve 403 | 0,5 + azione tua |

## P1 — Alta

**Prerequisito T0 (tuo):** unire la dashboard nel `main` del **template**, con la PR da `codex/dashboard-react-4-3-continuation-2026-09-29`. Tutte le correzioni sul template partono da lì. È un passo interno al template: non è il merge nel sito.

| ID | Audit | Dove | Cosa | Fatto quando | Stima |
|---|---|---|---|---|---|
| R1.1 | S1 | main | **Messaggi fuori dal bucket pubblico.** Bucket privato (nome: decisione D1), route contatti e messaggi riportate dal ramo di lavoro, lettura limitata del corpo, rate limiter. **Migrazione:** script che elenca `_messages/*`, copia nel privato, confronta i conteggi e solo allora cancella dal pubblico. **Tuo:** creare il bucket e il namespace del rate limiter | `_messages/` vuoto nel bucket pubblico; la dashboard legge dal privato; il 6° invio in un minuto riceve 429 | 1–2 + azioni tue |
| R1.2 | S3 | sito | `wrangler.json` completo per produzione e staging; `npm run security:check` obbligatorio nel comando di deploy | `security:check` verde; con una config incompleta il deploy si ferma | 0,5 |
| R1.3 | S4 | template | Controllo di origine **unico**, prima del dispatch di tutte le route admin (bozze e publish compresi), con la logica già scritta nel sito. **Tuo:** controllare l'attributo `SameSite` del cookie di Access | `POST /api/admin/publish` cross-site riceve 403, con test | 0,5–1 |

## P2 — Media: sicurezza e privacy

| ID | Audit | Dove | Cosa | Fatto quando | Stima |
|---|---|---|---|---|---|
| R2.1 | S5, U5 | template + sito | Font serviti dal sito: woff2 di Sora, Fraunces e IBM Plex Mono, un solo `@font-face`, origini Google tolte dalla CSP e `<link>` tolti dalle pagine. Nel sito: anche `custom/pages/*.html` | Nessuna richiesta verso Google su nessuna pagina; CSP senza `fonts.*` | 1 |
| R2.2 | S6 | template | Upload della dashboard con lettura del corpo limitata prima del controllo sulla dimensione; errori API a codici, con i testi nella dashboard | Un upload da 50 MB viene rifiutato senza essere letto; nessuna frase negli errori del Worker | 0,5–1 |
| R2.3 | S7 | template | Header `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy`; `X-Robots-Tag: noindex` su `/admin` e `/api/*`; `robots.txt`; header duplicati tolti da `http.js` | Header verificati da test; `robots.txt` nel build | 0,5 |
| R2.4 | S8, S9 | template + sito | `.gitignore` con `.dev.vars*` e `.env.*`; decidere cosa fare dei file tracciati in `.superpowers/` e `mockups/`; `npm audit fix` in entrambi i repo | `npm audit` pulito o con motivazione scritta; test verdi | 0,5 |

## P3 — Fondamenta: strumenti e allineamento col template

| ID | Audit | Dove | Cosa | Fatto quando | Stima |
|---|---|---|---|---|---|
| R3.1 | A9 | template, poi sito | **Prettier, ESLint** (con `react-hooks` e `jsx-a11y`), **Stylelint** e `.editorconfig`. Nel template, la riformattazione va in un commit isolato. Nel sito, stessa configurazione ma applicata **solo a `custom/`** fino al merge. Stylelint vieta i colori fuori dai file di token | `npm run lint` verde in entrambi; un colore esadecimale in un componente fa fallire il lint | 1–2 |
| R3.2 | A10 | template | **Riportare nel template le modifiche del sito ai file del template:** `bounded-body`, `securityHeaders`, sitemap, SEO delle pagine, `deploySecurity`, `public-site-origin`, `AlbumGallery` e il resto dell'elenco dell'audit. Ognuna va valutata: se è generale entra, se è personale diventa un punto di estensione | La differenza del sito sui file del template si riduce a quasi zero, quindi **il merge diventa quasi senza conflitti** | 2–3 |
| R3.3 | A8, A3 | template | `src/utils/` diviso in `build/`, `worker/lib/`, `shared/`, `admin/lib/`; il ciclo di vita delle pagine esportato nell'API pubblica | Nessun modulo di build importato dal browser o dal Worker; API documentata in `docs/` | 1 |

## P4 — UI del sito: centralizzazione (solo `custom/`)

| ID | Audit | Cosa | Fatto quando | Stima |
|---|---|---|---|---|
| R4.1 | U1 | Token personali come unica fonte; i token del template mappati per tema in `custom/theme.css`; mappatura pronta per il tema della dashboard | Cambiare `--personal-bg` cambia anche le pagine About e Album; nessun valore duplicato tra i sistemi | 1 |
| R4.2 | U2, U3, U4 | Palette dell'atlante e ombre in token; scala tipografica; tre o quattro breakpoint standard | Stylelint verde su `custom/`; zero colori letterali fuori dai token | 1–2 |
| R4.3 | U6, U7 | `custom/texts.it.js` con chiavi per area; tutti i componenti personali leggono da lì; nome da `site.name`, locale da `language`. Decisione D3 sulle etichette inglesi | Nessuna stringa visibile o `aria-label` scritta nei componenti; duplicati eliminati | 1–2 |

## P5 — Architettura del sito (solo `custom/`)

| ID | Audit | Cosa | Fatto quando | Stima |
|---|---|---|---|---|
| R5.1 | A1 | Rimuovere `AlbumSheet.jsx` con le sue circa 30 regole CSS e `src/personal/react-slot-probe.jsx` con il suo test | Nessun modulo non importato; build e test verdi | 0,5 |
| R5.2 | A2 | Componenti condivisi: `FallbackImage`, `ProjectCover`, `TechnologyList`, `AsyncState`, `AllSeriesLink`; `geo/rects.js` | Ogni pattern ha una sola implementazione, con test | 1–2 |
| R5.3 | A3, A4 | `mountReactPage` (sopra l'API di R3.3) e `loadSiteContext`; le tre entry ridotte all'essenziale | Nessuna gestione di `pagehide` o di `disposed` duplicata | 1 |
| R5.4 | A5, A6, A7 | `PhotoAtlas` diviso (`useAtlasGeometry`, `useReservedRects`, `AtlasMenu`); `PersonalDialog` con prop `theme`; navigazione da una sola implementazione | `PhotoAtlas` fa solo da compositore; il dialogo funziona anche col tema software | 1–2 |
| R5.5 | A12 | `manualChunks` con `vendor-react` | Il chunk di React ha un nome suo | 0,25 |

---

## M — Merge della nuova dashboard nel sito

Si fa quando P0–P5 sono chiuse. Ramo da quello di lavoro del sito; si unisce `main` del template.

- Conflitti attesi: pochi, grazie a R3.2. Restano gli spostamenti in `docs/maintainers/`, che sono meccanici.
- `wrangler.json` preservato a mano: il template lo toglie dal tracking.
- Binding privato secondo D1, già usato in produzione da R1.1.
- Testi: `config/texts.it.js` del template più l'overlay di R4.3.
- Rimozione della vecchia dashboard (`src/admin/`, `src/pages/admin.js`): completa A1.
- Lint attivato su tutto il repo, non più solo su `custom/`.
- Verifica: test, build, `security:check`, CSP generata. Poi PR.

Stima: 1–2 sessioni.

## Dopo il merge: i quattro blocchi

Come concordato: blocchi 1–3 (contenuti, accettazione, dominio), poi il blocco 4 (staging e pubblicazione). Dall'audit entrano qui:

- **Blocco 3:**
  - U8, cioè About col tema del sito (decisione D4);
  - S10: `workers_dev: false` e `preview_urls: false` quando il dominio è definitivo;
  - HSTS `preload`.
- **Blocco 4:** la migrazione dei messaggi è già fatta in R1.1. Resta il collaudo completo con rollback.
- **In seguito:**
  - A11 (QA in un repo suo, decisione D5);
  - revisione dei servizi systemd del QA prima di attivarli in modo permanente (S10).

---

## Decisioni che spettano a te

| ID | Decisione | Serve per | Raccomandazione |
|---|---|---|---|
| D1 | Nome e ruolo del bucket privato | R1.1 | `PRIVATE_BUCKET`, come nel template: un solo bucket privato, con prefissi `_messages/` e `_drafts/`. Usato già dall'hotfix, evita di rinominare al merge |
| D2 | Approvare l'hotfix in produzione (P0) | R0.1, R0.2 | Sì |
| D3 | Etichette in inglese ("About", "Case study", "Software") | R4.3 | Decidere caso per caso; le chiavi rendono la scelta reversibile |
| D4 | About col tema del sito | Blocco 3 | Sì, con R4.1 diventa una mappatura |
| D5 | Sistema QA in un repo separato | Dopo | Da valutare a sito pubblicato |

## Azioni che spettano a te (Cloudflare e GitHub)

| Quando | Azione |
|---|---|
| R0.2 | Creare il widget Turnstile, impostare sitekey e segreto |
| T0 | Unire la PR della dashboard nel `main` del template |
| R1.1 | Creare il bucket privato e il namespace del rate limiter |
| R1.3 | Controllare l'attributo `SameSite` del cookie di Access |
| Ogni voce | Rivedere e unire le PR; approvare i passaggi in produzione |

## Stima complessiva

| Fase | Sessioni |
|---|---|
| P0 | 1 |
| P1 | 2–3,5 |
| P2 | 2,5–3 |
| P3 | 4–6 |
| P4 | 3–5 |
| P5 | 3,75–5,75 |
| M | 1–2 |
| **Totale prima dei blocchi** | **circa 17–26** |

Nota: P4 e P5 toccano solo `custom/`, che il template non modifica mai. Non influiscono sul merge. Se un giorno servisse la dashboard prima, il merge si può anticipare a dopo P3 senza costi aggiuntivi.

---

## Stato di avanzamento — 28 novembre 2026, sera

**P0–P5 eseguite.** Il merge M è fermo su due azioni tue, descritte sotto.

### Decisioni applicate

- **D1:** `PRIVATE_BUCKET`, bucket `<bucket-foto>-private` e `<bucket-foto>-private-staging`, come nel template.
- **Turnstile:** obbligatorio nel sito tramite `vars.TURNSTILE_REQUIRED: "true"`. Nel template resta facoltativo e il codice è lo stesso.

### Rami del sito

Sono solo locali: il push è rifiutato perché la deploy key del server è in sola lettura su `davidetarsi/photoportfolio`.

| Ramo | Parte da | Contiene |
|---|---|---|
| `hotfix/messaggi-e-turnstile` | `main` | R0.1, R0.2 |
| `fix/messaggi-bucket-privato` | hotfix | R1.1 (bucket privato, rate limit, `migrate:messages`) |
| `fix/config-deploy` | lavoro personale + hotfix | R1.2 (`ci:build`), R2.4 |
| `chore/lint-custom` | config-deploy | R3.1 lato sito |
| `feat/align-contact-template` | lint-custom | file del form identici al template |
| `feat/align-seo-template` | align-contact | sitemap generica identica al template |
| `feat/ui-tokens` | align-seo | R4.1, R4.2, R4.3 |
| `refactor/personal-components` | ui-tokens | R5.1–R5.4 |

### Rami del template

Sono pubblicati e partono tutti dal ramo della dashboard. La PR va aperta verso `main` dopo T0.

| Ramo | Voce |
|---|---|
| `fix/admin-origin-check` | R1.3 |
| `fix/upload-bounded-errors` | R2.2 |
| `fix/security-headers` | R2.3 |
| `fix/self-hosted-fonts` | R2.1 |
| `chore/repo-hygiene` | R2.4 |
| `chore/lint-tooling` | R3.1 |
| `feat/upstream-contact-protection` | R3.2 contatti (su `fix/upload-bounded-errors`) |
| `feat/upstream-seo` | R3.2 SEO |
| `feat/upstream-album-gallery` | R3.2 galleria |
| `feat/api-start-page` | R3.3 (su `feat/upstream-album-gallery`) |
| `chore/vendor-react-chunk` | R5.5 |

I rami toccano in parte gli stessi file (`package.json`, `package-lock.json`, `http.js`, `docs/upgrading.md`): unendoli uno dopo l'altro qualche conflitto piccolo è atteso.

### Verifiche

- Ogni ramo ha passato test e build.
- Il sito in fondo alla catena: 1887 test passati e 4 saltati, `npm run lint` pulito (ESLint 0 errori, Stylelint 0 su `custom/`), build verde.
- Le modifiche visive di P4 e P5 sono state confrontate nell'anteprima fotografica (atlante, foglio album, lightbox, menu, catalogo): identiche al pixel, a font caricati.

### Rimandato, con motivo

- **U3 e U4 (scala tipografica e breakpoint):** consolidare vuol dire arrotondare i valori (dodici `font-size` tra `.76` e `.84rem`, nove `clamp()`, `600px` contro `40rem`…), cioè cambiare l'aspetto. Si fa nel blocco 1, guardando i contenuti veri. I valori identici a un token già esistente sono stati sostituiti.
- **U1, spaziature e raggi:** restano due scale, perché il contratto del design system personale vieta di ridefinire le variabili del template. I valori coincidono già. I font hanno una sola fonte.
- **A8 (dividere `src/utils/`) e la riformattazione di massa con Prettier nel template:** vanno fatte subito dopo l'unione delle PR, altrimenti vanno in conflitto con tutte.
- **AsyncState:** non introdotto. `StatusMessage` centralizza già il markup, e i quattro usi differiscono per contenuto e azioni.
- **Regole React Compiler (`react-hooks` v7):** restano avvisi. Sono 6 nel template e 14 in `custom/`, quasi tutti "stato reimpostato in un effetto" e "ref letto durante il render".

### Note per il merge M

- `securityHeaders.js` del sito usa `frame-ancestors 'none'` ovunque. Il template usa `'self'` sulle pagine pubbliche per l'anteprima della dashboard, più `'wasm-unsafe-eval'`. Vanno riconciliati prima di applicarlo nel Worker.
- Lato sito di R2.1: togliere i link Google da `custom/pages/*.html`, ora che li carica il plugin.
- Testi: passare a `config/texts.it.js` del template, che contiene già `lightbox.openPhoto` e gli errori di upload.
- `scripts/qa/photography-overlays.js` verifica ancora il flusso di `AlbumSheet`, che è stato rimosso: va aggiornato.
- Un test di `PhotoAtlas` ("keeps modified map clicks native") è fallito una volta sotto carico e passa da solo: da tenere d'occhio.

### Azioni tue, in ordine

1. **Dare accesso in scrittura** alla deploy key del server su `davidetarsi/photoportfolio`, oppure dirmi come preferisci ricevere i rami.
2. **T0:** unire la dashboard nel `main` del template.
3. **Aprire e unire le PR del template** elencate sopra.
4. **Hotfix in produzione:** creare i bucket privati e il widget Turnstile (voce 9B di `azioni-manuali.md`), poi deploy di `fix/messaggi-bucket-privato` via staging, poi `npm run migrate:messages`.
5. **Workers Builds:** usare `npm run ci:build` come comando di build.

Dopo i punti 2 e 3 faccio M: sincronizzazione del sito col template, A8 e Prettier.

---

## Stato di avanzamento — 28 novembre 2026, pomeriggio

Le azioni 1, 2 e 4 della lista qui sopra sono fatte. La produzione ha il form sicuro.

### Fatto

- **Accesso:** il server pusha sul repo del sito con una deploy key dedicata. Le PR le apre Davide da link precompilati, perché una deploy key non può crearle.
- **T0:** la dashboard è nel `main` del template (PR #23).
- **Produzione** (`PhotoPortfolio`):
  - PR #6: hotfix messaggi e Turnstile;
  - PR #7: bucket privato, rate limit e migrazione. Include la PR #4 del 24/09 con la Site Key e il rinnovo dei token Turnstile, gli errori sotto ogni campo del form e il nome su una riga nelle notifiche;
  - PR #8: regola dei rami;
  - PR #9: `staging → main`.
- **Gate live R0 chiusi** da Davide ([`r0-baseline.md`](../security/r0-baseline.md)), con le notifiche ntfy attive.

### Flusso dei rami, deciso il 28/11

- I rami di lavoro aprono PR verso `staging`.
- `main` riceve solo la PR `staging → main`: il controllo `solo-da-staging` è obbligatorio per il ruleset.
- `staging` e `main` sono protetti: PR obbligatoria, niente force push né cancellazione.
- Workers Builds builda solo `main` e `staging`: il Build command e il Version command controllano `$WORKERS_CI_BRANCH`.
- Non c'è una via hotfix separata: in emergenza si fa il Rollback dal pannello Cloudflare, poi la correzione segue il flusso normale.

Quando il ramo di lavoro arriva su `main`, il Build command diventa:

```
if [ "$WORKERS_CI_BRANCH" = main ] || [ "$WORKERS_CI_BRANCH" = staging ]; then npm run ci:build; else echo "Ramo di lavoro: build saltata"; fi
```

### Ordine dei prossimi lavori

1. **Davide:** unire le PR del template dalla #24 alla #34, in ordine; aprire e unire le due PR del sito verso il ramo di lavoro (audit e `refactor/personal-components`).
2. **Template:** A8 (dividere `src/utils/`) e riformattazione con Prettier.
3. **M:** il ramo di lavoro si sincronizza con il `main` del template e con il `main` del sito, applicando le note per il merge qui sopra. Arriva poi in produzione con PR verso `staging` e quindi `staging → main`.
4. **Blocco 1, contenuti e rifinitura:** categorie di album.
   - Sport, Viaggi ed Eventi diventano categorie divise in album-progetto; Notturne resta un album.
   - Sulla carta 3–5 post-it con gli album in evidenza, che aprono direttamente le foto.
   - Nel catalogo, filtri per categoria con un proprio indirizzo; `/sport`, `/viaggi` ed `/eventi` reindirizzano al catalogo filtrato.
   - Campi `categoria` e `in evidenza` in dashboard.
   - Poi U3/U4 sui contenuti veri.
5. **Blocchi 2–4**, come sopra.

Restano ad ogni giro, senza bloccare nulla:

- le voci 7B, 8, 10, 11 e 12 di [`azioni-manuali.md`](../azioni-manuali.md). Gli screenshot (10) conviene farli dopo il blocco 1;
- il bucket vuoto `vps-portfolio-qa-backups`, da tenere o cancellare.

## Stato di avanzamento — 28 novembre 2026, sera tardi

Le PR del template #24–#34 e quelle del sito verso il ramo di lavoro (#10, #11) sono unite. Fatti A8, Prettier e il merge M.

### Template

- `refactor/split-utils` (A8 e Prettier): `src/utils/` diviso in `src/build/`, `scripts/lib/`, `src/worker/lib/` e `src/shared/`, secondo dove gira ogni modulo. Poi un commit di sola formattazione, elencato in `.git-blame-ignore-revs`, con la formattazione del codice incorporato spenta: la build è identica byte per byte.
- `fix/tests-any-language`, sopra il precedente: con il preset italiano, come lo descrive `CUSTOMIZING.md`, 27 test fallivano perché scrivevano le etichette in inglese. Ora le leggono da `texts`, e passano in entrambe le lingue.

### Sito: `merge/dashboard-template`, verso `staging`

Parte dal ramo di lavoro e unisce `main` del sito e del template, A8, Prettier e i test indipendenti dalla lingua. Le note per il merge sono applicate così:

- **Header di sicurezza:** una sola fonte, `src/shared/securityHeaders.js`, per build e Worker, con la politica del template:
  - `frame-ancestors 'self'` sulle pagine pubbliche e `'none'` più `noindex` sulla dashboard;
  - `'wasm-unsafe-eval'` e COOP/CORP;
  - origini Google solo se `theme/fonts.js` le chiede.
- **Font:** i link Google sono tolti da `custom/pages/*.html`. Le pagine usano i font serviti dal sito, verificato nel browser: nessuna richiesta esterna.
- **Testi:** `config/texts.config.js` è il preset italiano del template più le righe del sito.
- **Bucket privati:** i nomi `private_*` del template, che coincidono con quelli reali; `wrangler.json` tenuto, con Site Key e `TURNSTILE_REQUIRED`.
- **Verifica:** `npm run ci:build` verde, con 2154 test, `security:check` per staging e produzione, build e bundle del Worker (`wrangler deploy --dry-run`). Lint a zero errori su tutto il repository tranne gli strumenti QA.

### Rimandato

- **Strumenti QA personali** (`ops/`, `scripts/qa`, `scripts/maps`, `tests/`): sono fuori dal lint per 53 problemi, quasi tutti variabili inutilizzate. `scripts/qa/photography-overlays.js` cerca ancora i selettori del vecchio pannello album (`photo-atlas__panel-cta`, `__series-list`): va riscritto sul flusso attuale.
- **Da riportare nel template:** gli errori sotto ogni campo del form contatti e i messaggi del controllo anti-spam. Così `texts.config.js` del sito si riduce alle sole scelte personali.

## Stato di avanzamento — 29 novembre 2026: blocco 1, categorie

Progetto: [`2026-11-28-blocco1-categorie-design.md`](../maintainers/superpowers/specs/2026-11-28-blocco1-categorie-design.md). Piano: [`2026-11-28-blocco1-categorie.md`](../maintainers/superpowers/plans/2026-11-28-blocco1-categorie.md).

### Template (unito: PR #39)

- `albums.json` ha `categories: [{ slug, title, marker }]` e, per ogni album, `category` e `featured`. I file senza questi campi restano validi. Al massimo 8 categorie e 5 album in evidenza.
- La dashboard crea, rinomina, riordina ed elimina le categorie, con lo stesso flusso di bozza e pubblicazione degli album. È spenta di default: si accende con `categories: true` in `config/admin.config.js`.
- `fix/tests-categories-config`: i test di una dashboard senza categorie lo dicono esplicitamente, così passano anche su un sito che le accende. PR da aprire.

### Sito: `feat/blocco1-categorie`, verso `staging`

- Categorie accese. Ogni categoria ha un simbolo nautico e un colore, tra 8 possibili. I colori sono nel tema fotografia e un test controlla che restino leggibili su mare, terra e catalogo.
- **Carta:** mostra gli album in evidenza, fino a 5, ognuno con simbolo e nome della categoria. Se nessun album è in evidenza mostra i primi 3. A 390 px entrano 2 post-it.
- **Catalogo:**
  - filtri *Tutte* e una voce per ogni categoria con album, ciascuno con il suo indirizzo (`/fotografia?categoria=<slug>`);
  - Indietro e Avanti passano tra filtri e album;
  - chiudere un album riporta al filtro e alla stampa di partenza.
- **Indirizzi vecchi:** `/sport`, `/viaggi` ed `/eventi` portano al catalogo filtrato quando l'album con quel nome non c'è più e la categoria esiste.
- **Verifica:**
  - `npm run ci:build` verde, con 2248 test;
  - controllo QA del browser: solo i 9 errori già noti;
  - prova nel browser a 390 e 1440 px.

### Dopo il blocco 1

- **Template:**
  - cambiare il contrassegno di una categoria esistente dalla dashboard, approvato da Davide;
  - `npm run setup` che chiede le categorie;
  - i modelli di visualizzazione con le categorie;
  - "Copia in un altro album".
- **Sito:** U3/U4 (scala tipografica e breakpoint) sui contenuti veri.
