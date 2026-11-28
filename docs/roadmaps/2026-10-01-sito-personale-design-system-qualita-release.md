# Sito personale — design system, fedeltà al concept e release

**Data:** 2026-10-01. **Stato:** proposta di roadmap, non piano esecutivo approvato.
**Ambito:** PhotoPortfolio personale; modifiche generiche di sicurezza nel template quando riutilizzabili.
**Baseline verificata:** worktree `/private/tmp/photoportfolio-m3-YOnwQjJ7`, branch `codex/personal-roadmap`, HEAD `9275137`, pulito prima di questo documento. Nessun deploy, push o modifica infrastrutturale effettuato per questa analisi.

## 1. Punto di partenza: fondamenta presenti, release non conclusa

M0–M7 hanno costruito l'architettura e le esperienze iniziali. Non equivalgono ancora alla fedeltà grafica finale né all'accettazione in produzione. Dalla [roadmap precedente](2026-09-29-sito-personale-fotografia-prima-software.md) restano M4 staging, M8 contenuti/qualità e M9 accettazione. Questa roadmap li consolida: non li cancella né crea due percorsi di chiusura paralleli.

L'ultimo checkpoint registrato riporta 89 file di test, 718 test superati e uno saltato, build riuscita e browser QA locale a 320/390/768/1440 px. Sono risultati del checkpoint M7, non test rieseguiti durante questa analisi. Il controllo browser allo zoom 200% resta aperto; non è sostituito da una finestra larga la metà.

React è già usato nella home Software, nell'atlante fotografico e nelle pagine indice/dettaglio Software. Vite e il routing multipagina restano; navigazione e galleria del template non diventano automaticamente React. L'indice Software generato è ancora vuoto: non ci sono progetti reali pubblicati in `content/projects/`.

### Scostamenti dal risultato desiderato

- **Grafica:** il circuito attuale è prevalentemente decorativo; la composizione con chip, piste e scheda del mockup va ancora rifinita. L'atlante ha la struttura polaroid/carta/scheda, ma SVG, tipografia, texture e proporzioni non sono asset definitivi.
- **Coerenza:** `theme/tokens.css` convive con palette separate in `custom/landing/software-home.css`, `custom/software/software-pages.css`, `custom/photography/photo-atlas.css` e `custom/navigation/personal-nav.css`. La home Software è blu notte, le pagine Software sono chiare; gli heading ereditano ancora la tipografia generale del template.
- **Responsive:** esistono già adattamenti, non una pagina desktop semplicemente ridotta. Fotografia usa 700/360 px; Software 48/30 rem; nav 40 rem. Queste soglie non sono di per sé sbagliate, ma composizione, contenuti lunghi, landscape, zoom e browser reali richiedono accettazione comune.
- **Sicurezza:** ci sono validazione del form, sanitizzazione Markdown, verifica JWT per admin e CSP; restano i punti verificati nella sezione successiva. Una build verde non prova la sicurezza del deploy.

## 2. Priorità di sicurezza prima di un nuovo deploy

Le note che seguono sono l'analisi pre-R0 e non descrivono il codice locale corrente: in
particolare, riferimenti a `env.BUCKET`, form permissivo o controlli proposti erano rilievi
storici. L'implementazione locale successiva è documentata nella [baseline R0](../security/r0-baseline.md).

### Analisi pre-R0 storica: messaggi e fotografie

Questa analisi descrive il checkout prima dell'implementazione R0 e non è lo stato locale
corrente. La baseline [R0](../security/r0-baseline.md) documenta i controlli implementati;
il rollout live resta pendente e nessuna privacy/configurazione Cloudflare reale è stata
verificata.

In questo checkout `src/worker/contact-routes.js` salva i messaggi in `env.BUCKET`, lo stesso binding usato per le fotografie. Anche le letture admin usano quel bucket. La configurazione locale non dichiara `MESSAGES_BUCKET`.

La separazione esiste già nel template sul branch locale `codex/private-contact-buckets-template-2026-09-25`, fino a `b03105c`: include Terraform, binding privato, endpoint contatti/admin, test e guida di migrazione. Non è presente nel `main` locale del template né nel branch personale analizzato. Prima di integrarla vanno verificati lo stato remoto e gli eventuali conflitti: non presumere che il branch sia pubblicato o già revisionato rispetto alla baseline corrente.

**Rischio condizionale:** se il bucket usato da questo codice è pubblico nel deploy attivo, gli oggetti dei messaggi sono raggiungibili da chi ne conosce la chiave. Un prefisso `_messages/` e un suffisso casuale non sono un controllo di accesso. Non abbiamo verificato l'esposizione live né letto messaggi reali durante questa analisi. [Cloudflare: bucket pubblici](https://developers.cloudflare.com/r2/buckets/public-buckets/).

Prima della promozione: foto pubbliche, messaggi privati; staging separato quando abilitato. Per eventuali messaggi esistenti: backup privato, copia, verifica della lettura admin e solo poi rimozione degli oggetti pubblici, con autorizzazione esplicita. Non renderne pubbliche chiavi o contenuti nei report.

### Dipendenze e hardening

L'audit con 8 pacchetti vulnerabili (6 high, 2 moderate) era un risultato **storico pre-remediation** del 2026-10-01, non descrive lo stato attuale dei pacchetti. La baseline R0, nelle sezioni [verifica locale](../security/r0-baseline.md#verifica-locale) e [review finale](../security/r0-baseline.md#review-finale-codex), riporta l'audit successivo a zero; un audit va comunque ripetuto prima della release.

Aggiornamenti mirati e verifica della compatibilità, senza `audit fix --force` indiscriminato. Conservare il report aggiornato nel gate di release; eventuali eccezioni devono motivare esposizione e scadenza.

Ulteriori controlli da effettuare, senza considerarli exploit già dimostrati:

- Configurazione Turnstile effettiva prod/staging: il file locale non dichiara `TURNSTILE_SITEKEY`; i secret remoti non sono stati ispezionati. Il verificatore attuale consente il form se il secret manca, coerentemente con l'opzione generica del template. Per il sito personale pubblico proporre protezione obbligatoria e comportamento fail-closed, con hostname/action attesi quando configurati.
- Protezione anti-abuso del form: limiti delle richieste, body limitato in byte prima di accumularlo interamente, gestione errori storage e timeout. Il solo Turnstile non sostituisce questi controlli.
- Admin: test negativi per JWT assente, audience/issuer errati, scadenza e metodi non ammessi; valutare protezione delle scritture cross-origin secondo l'autenticazione effettiva, non aggiungere CORS come falsa protezione.
- Header reali per HTML statico, HTML riscritto, API ed errori: `_headers` non si applica automaticamente alle risposte generate dal Worker. [Cloudflare: header degli asset](https://developers.cloudflare.com/workers/static-assets/headers/).
- Sanitizzazione dei case study, URL consentiti, CSP senza allargamenti gratuiti, segreti fuori da repository/log, separazione ambienti e possibilità di rollback.
- Privacy del form: informativa raggiungibile da About/form, raccolta limitata ai dati necessari e periodo di conservazione deciso esplicitamente; procedura di cancellazione dei messaggi e dei backup. Verificare cosa viene inoltrato al servizio di notifica. Questa è una voce di lavoro, non una dichiarazione di conformità legale; i visitatori non hanno account e non serve inventare un sistema account/export per applicare una checklist generica.

Non è possibile promettere «nessuna falla». Obiettivo verificabile: nessun problema noto grave sfruttabile lasciato aperto nel perimetro di release, controlli documentati e processo di aggiornamento.

## 3. React e design system: proposta architetturale

**Conservare React + Vite + CSS + SVG.** Non migrare a Next.js, non introdurre un router SPA o un global store per una semplice selezione locale. React organizza componenti, dati e stato; non disegna la mappa, non rende da solo il sito responsive e non protegge gli endpoint. [React: pensare per componenti](https://react.dev/learn/thinking-in-react).

Per chi arriva da Flutter: componenti ≈ widget, props ≈ parametri del costruttore, stato della selezione ≈ stato posseduto dal widget genitore. I token CSS svolgono parte del ruolo di `ThemeData`, ma vengono consumati anche dal codice non React.

### Un sistema comune, due identità visive

Condividere scale, tipografia funzionale, focus, dimensioni dei controlli, spaziatura, raggi, livelli e movimento. Tenere due temi semantici: **Software blu notte/circuito** e **Photography carta chiara/nautica**. Davide ha approvato questa direzione il 2026-10-01 e l'integrazione del tema tecnico anche su indice e dettagli Software. Il testo dei case study resta leggibile e distinto dalle decorazioni.

Struttura indicativa, da adattare nel piano esecutivo:

```text
custom/
  design-system/
    tokens.css             # scale e valori semantici comuni
    themes.css             # temi Software e Photography, limitati alla sezione
    controls.css           # link, bottoni, focus, stati
  ui/
    ActionLink.jsx
    SelectionControls.jsx
    StatusMessage.jsx
    EditorialPanel.jsx
  photography/             # AtlasScene, AlbumPrint, decorazioni e composizione
  landing/                 # CircuitScene, ProjectChip e composizione Software
  software/                # indice e dettagli leggibili, senza duplicare i controlli
  navigation/              # può restare vanilla e consumare gli stessi token
```

Il tema personale resta sotto `custom/`; non riscrivere i token generici upstream per ottenere la grafica di Davide. Usare il punto di ingresso del tema e le convenzioni esistenti, verificando ordine di caricamento e ambito delle variabili. Gli stili specifici delle scene rimangono locali. Non introdurre un unico componente enorme con decine di opzioni per forzare polaroid e chip a essere la stessa cosa.

Separare dati, selezione e decorazione. I controlli interattivi rimangono HTML semantico, utilizzabile da tastiera; SVG e texture fanno da scena. La selezione ha un solo proprietario di stato; non duplicarla in chip, scheda e pulsante «prossimo». Nessuna dipendenza nuova per coordinate decorative fisse.

### Strumenti utili e strumenti da rimandare

- **SVG + CSS Grid/Flex:** strumenti principali per fedeltà al concept e responsive. Preparare asset e composizioni, non un'immagine unica cliccabile. Il mobile non deve comprimere tutte le coordinate desktop.
- **Playwright + axe-core:** test dei percorsi, viewport e regressioni visive/accessibilità. Non sostituiscono VoiceOver, zoom reale o prove su telefono. [Playwright](https://playwright.dev/docs/emulation), [axe-core](https://github.com/dequelabs/axe-core).
- **Fontsource o file WOFF2 locali:** candidati per font self-hosted e pesi limitati. Aggiornare prima la CSP per includere `font-src 'self'`; rimuovere origini Google solo quando non più usate. [Fontsource](https://fontsource.org/docs/getting-started/subsets).
- **Librerie UI complete, Tailwind, GSAP, librerie GIS:** non necessarie adesso. Non producono automaticamente la carta nautica o il circuito; aggiungerle solo per un'esigenza concreta. Valutare una libreria headless soltanto se emerge un controllo complesso non già coperto dal template.
- **Lightbox/galleria:** riusare quella esistente. Un eventuale cambio di libreria è un progetto separato, non un prerequisito della landing.

## 4. Roadmap proposta

Ore effettive di sviluppo, review e QA, non durata degli agenti. La base già implementata viene riutilizzata; animazioni sobrie, nessuna mappa GIS e nessuna riscrittura completa del template. Stima più incerta: produzione/rifinitura degli SVG e desktop Software, di cui non esiste ancora un riferimento finale approvato.

| Fase | Lavoro e risultato | Ore | Gate di uscita |
| --- | --- | ---: | --- |
| R0 — Baseline sicura | **Locale completata; rollout live pendente.** Separazione bucket, form fail-closed, limiter, Turnstile, header, guardia admin, preflight e audit locale documentati. | locale completata | Prima di un nuovo deploy: verificare bucket privato, secret/sitekey, migrazione/copia verificata e controlli negativi su staging; nessun deploy con storage ambiguo. |
| R1 — Specifica visiva | **Direzione approvata il 2026-10-01.** Tavola Software/Photography desktop e mobile, palette semantiche, stati e contenuti lunghi; composizione finale, artwork, font scaricati, teaser e shell About/galleria restano aperti. | 3–5 | Direzione e regole di adattamento approvate; accessibilità manuale e artwork finale separati. |
| R2 — Design system personale | Token semantici, temi limitati alla sezione, controlli comuni, scomposizione React; eliminare duplicazioni reali senza riscrivere tutte le pagine. | 6–9 | Una modifica di token aggiorna nav/controlli/pagine previste; nessuna contaminazione tra temi o regressione upstream. |
| R3 — Fedeltà al concept | **R3A Photography e R3B Software implementate e revisionate localmente**: SVG nautico/circuito originali, stampe e chip, selezione/pannello, stati e layout responsive. Desktop Software resta candidato grafico da approvare. | 12–20 | R3B: 816 test passati/1 saltato, build e 12 viewport verificati. Artwork/font finali e a11y manuale aperti; rilievo minore shell preview tracciato nel QA. Nessun gate live chiuso. |
| R4 — Contenuti reali, M8 | Inserire progetti approvati, asset ottimizzati, CTA prodotto/demo; completare About; verificare album reali e URL/canonical/sitemap/anteprime social. | 4–6 | Nessun progetto inventato; almeno due percorsi Software reali provati; contenuti e metadati corretti. |
| R5 — QA trasversale | Test browser e visivi, a11y manuale/automatica, responsive/zoom/landscape, caricamento lento, budget prestazioni con immagini vere. | 8–12 | Nessun blocco nei percorsi principali; evidenze riproducibili e problemi residui classificati. |
| R6 — Staging e release, M9 | Chiudere M4 staging; verificare header/CSP/Access/Turnstile/storage live, 404/deep link e canary autorizzato; backup e rollback; promozione controllata. | 5–8 | Checklist accettata, stesso commit validato/promosso, configurazioni per ambiente verificate. |

**Totale base: 44–70 h. Budget realistico con margine: circa 50–80 h.** La redazione dei case study non è inclusa: aggiungere 3–6 h per progetto se testi e screenshot non sono pronti. Migrazione dati complessa, illustrazioni molto dettagliate, redesign integrale della galleria o animazioni avanzate richiedono una nuova stima.

R0 precede qualsiasi nuovo deploy; R1 può essere definita mentre si preparano le verifiche non distruttive di R0. R2 precede le rifiniture R3. R4 e R5 chiudono M8; R6 chiude M4 staging e M9. Ogni fase ha un piano esecutivo breve, un implementatore Luna alla volta se richiesto, poi review finale del diff e verifica proporzionata al rischio. Non duplicare l'intero contesto storico nell'handoff.

## 5. Criteri comuni di accettazione

### Responsive e accessibilità

- Viewport di controllo 320, 390, 768, 1024 e 1440 px, oltre a larghezze intermedie e landscape. Sono punti di test, non cinque breakpoint obbligatori. Le soglie di layout si scelgono quando i contenuti non stanno più comodamente.
- Nessun overflow orizzontale non necessario; testo leggibile senza zoom-out; pannelli e nav non coprono CTA, errori o focus. Prova zoom browser 200% e reflow equivalente a 320 CSS px anche a 400% quando applicabile.
- Tastiera e VoiceOver: ordine logico, nomi comprensibili dei punti selezionabili, stato selezionato annunciabile e focus visibile; decorazioni escluse dalla lettura. Obiettivo WCAG 2.2 AA per i percorsi pubblici verificati, senza dichiarare certificazione automatica.
- Contrasto testo normale almeno 4.5:1, testo grande 3:1, controlli/focus distinguibili. Target progettuale 44×44 CSS px per i principali controlli touch; non scambiarlo con il [minimo AA di 24×24 e le relative eccezioni](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Per il comportamento allo zoom, riferimento [WCAG Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).
- `prefers-reduced-motion`, nessun gesto o hover come unica via d'accesso, link sempre leggibili. Test con titolo lungo, una/quattro/più voci, foto mancante, errore dati e indice vuoto.

### Prestazioni, SEO e sicurezza

- Misurare con asset reali e profilo mobile documentato. Target iniziali: LCP ≤2.5 s, CLS ≤0.1; INP ≤200 ms da dati reali quando disponibili, senza fingere che un solo Lighthouse misuri la qualità degli utenti. Le soglie di qualità sul campo si valutano al 75° percentile, separate mobile/desktop: [Core Web Vitals](https://web.dev/articles/vitals).
- Thumbnail dedicate invece di caricare tutte le immagini full-size; dimensioni dichiarate, caricamento differito delle immagini fuori schermo, font/pesi limitati e chunk React per pagina.
- Titoli/descrizioni/canonical corretti per ogni progetto e album, 404 reali, staging escluso dall'indicizzazione; assenza di segreti/PII negli asset compilati e nei log.
- Protezioni verificate anche sulle risposte Worker e sugli errori. Nessun `unsafe-inline` aggiunto per aggirare problemi CSS/SVG. Il tema non deve indebolire CSP o sanitizzazione.
- Canary del form soltanto con consenso e dati neutri; notifiche considerate best-effort dopo il salvataggio. Non riaprire il progetto ntfy per una semplice verifica grafica.

## 6. Decisioni ancora aperte, da non risolvere in silenzio

1. **Coerenza Software:** direzione approvata il 2026-10-01 per applicare il tema tecnico blu notte a home/indice/dettagli, mantenendo il testo dei case study sobrio. Tema implementato e revisionato localmente in R2; verifica completa di accessibilità manuale e staging resta R5/R6.
2. **Prima schermata:** Software resta primaria; proposta di teaser fotografico con vera miniatura nautica visibile senza dover scorrere tutta la pagina desktop. Sul mobile si privilegiano titolo, progetto e CTA, senza una composizione compressa.
3. **Sorgente SVG e desktop Software:** scegliere quanto dettaglio ricostruire dal mockup e approvare una tavola desktop prima di stimare animazioni extra. Mappa decorativa, non posizioni GPS reali per default.
4. **URL:** `/fotografia` è già implementata ma è italiana, mentre una richiesta precedente chiedeva slug inglesi. Prima della release decidere se conservarla come eccezione personale o passare a `/photography`, verificando indicizzazione e redirect; non cambiarla automaticamente. `/about` continua a includere i contatti, nessuna pagina Contacts separata.
5. **Contenuti e hosting asset Software:** scegliere primi progetti/foto e verificare diritti, screenshot e informazioni pubblicabili; repository pubblico facoltativo. Proposta iniziale: asset Software nel repository, non nel bucket privato dei messaggi.
6. **Dominio foto:** la scelta del custom domain R2 resta aperta. È utile per branding/cache e controlli, non un prerequisito per creare il design; le foto pubbliche restano scaricabili. Valutazione separata prima della configurazione definitiva.

**Stato aggiornato al 2026-10-02:** R0 implementato e revisionato nel perimetro locale, con quattro gate live ancora OPEN. Davide ha approvato la direzione R1 il 2026-10-01; R2 è implementato e revisionato da Codex, con [evidenze locali e limiti](../design/r2/design-system.md#review-finale-codex--2026-10-01) e preview dei componenti reali. R3A Photography e R3B Software sono implementate da un solo Luna6 per fase e revisionate da Codex: [QA R3A](../design/r3/photography-qa.md#review-finale-codex), [QA finale R3B](../design/r3b/software-qa.md#review-finale-codex), [preview Software](../design/r3b/preview.html). R3B ha 816 test passati/1 saltato, build e 12 viewport verificati; nessun contenuto demo è pubblicato. Desktop candidato/artwork finale, font distribuiti, teaser, shell About/galleria, zoom, VoiceOver, reduced-motion effettivo e staging restano pendenti. Un rilievo minore di padding della sola preview dev è tracciato nel QA. Nessun gate live chiuso e nessun push, merge o deploy R2/R3. Prossima fase: R4 contenuti reali, previa selezione dei progetti/asset da parte di Davide.

**Aggiornamento al 2026-10-05:** A0–A4 sono implementate e APPROVED dal coordinatore come audit locale; il commit codice A4 verificato è `a8c838fe48730fff454609a7339b54acf84e80c3`. La [matrice Chrome strict](../qa/2026-10-05-a4-local-acceptance.md) ha 69/69 casi verdi, gli audit dipendenze correnti riportano zero advisory e il bundle statico Worker con esbuild locale è riuscito; il preflight resta non superato per la configurazione incompleta. La somma degli eventi layout shift sulla home è elevata nella preview Vite dev e più bassa nel confronto con il build statico; il movimento residuo del footer è un follow-up non bloccante per A4, da chiudere prima di C5 con dati/font approvati. Nessun risultato locale chiude i gate live o certifica Core Web Vitals. C1–C5, inclusi contenuti, origine canonica, sicurezza live, verifica completa in staging e release, restano aperti. La [checklist staging/release](../release/personal-release-checklist.md) registra dipendenze e rollback.

## Riferimenti

- [Roadmap M0–M9 e checkpoint](2026-09-29-sito-personale-fotografia-prima-software.md).
- [Decisione React e addendum fotografia](../decisions/2026-09-26-react-personal-home.md): lo scope iniziale home-only è storico; questo documento registra l'uso attuale anche nelle pagine Software.
- [Concept fotografico v2](../superpowers/plans/2026-09-30-personal-photography-concept-v2.md), [M7 Software](../superpowers/plans/2026-10-01-personal-m7-software-home-integration.md).
- [Specifica R3A Photography](../design/r3/photography-spec.md), [QA e preview locale](../design/r3/photography-qa.md) · [piano R3](../superpowers/plans/2026-10-01-personal-r3-photography.md).
- [Sincronizzazione upstream](../upstream-sync.md), [contenuti Software](../software-content.md).
- Mockup dell'utente: `photo_2026-09-29_20-40-42 (2).jpg` (Software), `photo_2026-09-29_20-40-42.jpg` e `photo_2026-09-30_10-54-20.jpg` (Fotografia), attualmente in `/Users/davide/Downloads/`. I JPG sono riferimenti, non asset vettoriali distribuibili.
