# Sito personale — roadmap Fotografia → Software

**Data:** 2026-09-29
**Stato:** bozza di lavoro da rivedere con Davide; non è una specifica approvata né un piano esecutivo.
**Repository:** `PhotoPortfolio` (sito personale), con `PhotoPortfolioTemplate` come upstream generico.

**Aggiornamento 2026-09-30:** M0–M3 e il concept fotografico aggiornato sono presenti nel branch personale `codex/personal-photography-concept-v2` (`e17b13f`); M4 è in verifica. Le righe di stato Git e le stime qui sotto descrivono la pianificazione iniziale, non il checkout corrente. `/fotografia` usa già React nel sito personale, mentre il template resta invariato: leggere l'addendum nella decisione React citata sotto. Il gate staging di M4 resta separato dalla QA locale.

**Stato M7 locale, 2026-10-01:** implementazione nel branch `codex/personal-m7-software-home`, codice fino al commit `919ca3a`, poi integrato con fast-forward in `codex/personal-roadmap`. `npm test`: 89 file, 718 test superati, 1 saltato; `npm run build` riuscito con 0 progetti reali nell'indice. La review ha verificato anche che il caricamento dei progetti non attende i dati fotografici e che due progetti temporanei sono selezionabili nella home; le fixture generate sono state rimosse e l'indice è tornato `[]`. Browser QA a 320/390/768/1440 px: nessun overflow orizzontale, nav e accesso a Fotografia visibili; heading mobile sotto la nav; touch target del link About 44×44 px. Percorsi Software, Fotografia e About provati e ritorno alla home riuscito, console senza errori. Il controllo browser allo zoom 200% resta da fare: la richiesta permessi per controllare Chrome è stata rifiutata. M4 staging resta aperto; M8 contenuti reali e rifiniture non sono iniziati.

## Obiettivo e confini

Costruire prima la nuova esperienza fotografica ispirata alla carta nautica del concept T, poi l'esperienza Software ispirata al circuito. Nel risultato finale Software resta il percorso professionale primario e la modalità iniziale della home, come già deciso. L'ordine **di sviluppo** non modifica automaticamente l'ordine **di presentazione**.

La prima fase fotografica riguarda la nuova landing, l'indice/selezione degli album e il collegamento alla galleria esistente: non include un redesign completo di album, lightbox, dashboard o backend. La fase Software include un indice, pagine progetto e contenuti dichiarati esplicitamente in `content/projects/<slug>.md`. GitHub è soltanto un link facoltativo a repository pubblici; non determina quali progetti vengono pubblicati.

Riferimenti da preservare:

- `docs/decisions/2026-09-26-react-personal-home.md`: React solo nella home personale; nessuna migrazione globale o adozione di Next.js.
- `docs/superpowers/specs/2026-09-21-software-photography-portfolio-architecture-design.md`: separazione upstream/downstream, priorità finale a Software e contenuti Markdown espliciti.
- `docs/upstream-sync.md`: aggiornamento del sito personale dal template tramite branch e merge verificato, non propagazione automatica.
- `docs/superpowers/plans/2026-09-21-personal-software-portfolio.md`: utile come inventario di requisiti, **non eseguibile senza revisione**. Prescrive una home senza framework e rotte/Worker implementati a mano; la decisione React successiva e gli extension point F1/F3 del template cambiano quell'approccio.
- Screenshot del concept T forniti il 2026-09-29: due JPG mobile da 592×1280; non sono sorgenti di layout desktop o asset vettoriali.

## Stato verificato prima di iniziare

Al 2026-09-29 il checkout locale `PhotoPortfolio/staging` è indietro di 210 commit rispetto a `origin/staging`, contiene una modifica a `.gitignore` e vari file non tracciati dell'utente. Non lavorare direttamente su quel checkout e non rimuovere o incorporare quei file per caso. Il `main` e lo `staging` remoti del sito personale erano a `f262339` nell'ultima verifica; non contengono ancora pagine Software né la home React.

Il `main` del template disponibile localmente a `e1e0fd4` contiene già lo slot `landing`, l'API pubblica minima e le pagine personalizzate F3 (`custom/pages.config.js`, comprese collezioni statiche). Verificarne di nuovo il commit remoto prima del merge. Il lavoro React sulla dashboard, commit `72e8d37`, è su `codex/dashboard-react-4-3-continuation-2026-09-29`, non in `main`: **non blocca la home personale** e si importerà solo dopo integrazione e verifica separate.

## Approccio proposto

**Raccomandato: integrazione progressiva sul sito personale.** Prima sincronizzare un upstream pubblicato e testato. Poi usare lo slot `landing` per la home React personale; il template continua a fornire dati degli album, galleria, R2, dashboard e Worker fotografico. Le nuove pagine Software usano il registro F3 di pagine statiche, alimentato da Markdown validato a build time. La mappa nautica e il circuito sono illustrazioni SVG/CSS con punti selezionabili, non mappe geografiche reali con pan/zoom.

Alternative considerate:

1. Costruire le due home come applicazioni separate e unirle dopo: permette prototipi rapidi, ma duplica shell e navigazione e alza il costo della fusione.
2. Migrare l'intero sito a una SPA/Next.js: amplia il perimetro senza un vantaggio necessario per queste pagine e renderebbe più fragile il rapporto con il template.

L'approccio raccomandato richiede una prova iniziale del montaggio/smontaggio React nello slot del `main` del template. Non presume che il codice React della dashboard debba essere importato per far funzionare la landing.

### URL candidati da confermare nella specifica

- `/`: home finale con Software come modalità iniziale.
- `/fotografia`: ingresso fotografico condivisibile e indicizzabile, usando una pagina personalizzata F3; nello staging può essere sviluppato prima della nuova home Software.
- `/software`: indice progetti; `/software/<slug>`: dettaglio statico di ogni progetto.
- `/about`: profilo e contatti integrati (decisione confermata il 2026-09-30); nessuna pagina Contacts separata.
- Album: mantenere inizialmente gli URL esistenti `/<album-slug>`. Il passaggio a `/fotografia/<slug>` richiederebbe una migrazione esplicita con redirect e controllo SEO; non è implicito in questa roadmap.

La modalità fotografica non deve esistere **solo** come stato locale di React: un URL diretto permette di condividerla e raggiungerla senza passare dalla home Software. La stessa composizione visuale può essere riusata tra `/` e `/fotografia`, ma il contratto preciso va definito nella specifica.

## Milestone e gate

Le ore sono **ore effettive di sviluppo, revisione e verifica**, non durata garantita degli agenti. Le stime assumono un solo sviluppatore/filone di lavoro alla volta, SVG/CSS senza mappa GIS, animazioni contenute e riuso delle pagine fotografiche esistenti. Non includono la stesura completa dei case study né attese esterne su Cloudflare.

| Milestone | Lavoro | Stima | Gate di uscita |
| --- | --- | ---: | --- |
| M0 — Baseline | Inventariare stato personale/upstream, scegliere commit da importare, creare branch o worktree pulito da `origin/staging`, salvaguardare i file locali; verificare conflitti tra slug album e nuove pagine; decidere la migrazione degli URL esistenti dei contatti prima del merge. | 2–3 h | Nessun dato personale sovrascritto; baseline test/build nota; decisioni bloccanti registrate e risolte. |
| M1 — Integrazione comune | Integrare `upstream/main` pubblicato; preservare configurazione Cloudflare/R2 personale; verificare F1, F2a e F3 nel downstream; provare un minimo slot React con `destroy()`. | 6–9 h | Test e build del sito personale verdi; album, admin e percorso contatti seguono la migrazione concordata; React monta/smonta senza lasciare listener. |
| M2 — Fotografia visuale | Scomporre il concept nautico in asset SVG/CSS e componenti; progettare desktop da zero coerentemente col mobile; mostrare fotografie vere e accesso esplicito agli album. | 4–6 h | Layout statico approvato su mobile e desktop; nessuna fotografia o testo critico nascosto dalla decorazione. |
| M3 — Fotografia funzionale | Collegare gli album ricevuti dallo slot, selezione delle serie, scheda editoriale, link agli URL album esistenti; gestire assenza/errori dei dati. | 7–10 h | Navigazione e link reali funzionano; nessun contenuto fittizio in produzione; fallback leggibile se R2 non risponde. |
| M4 — Fotografia QA | Responsive, tastiera/focus, touch, contrasto, zoom testo, `prefers-reduced-motion`, test e verifica in staging. | 7–12 h | Percorso fotografico utilizzabile senza gesti nascosti; screenshot a 320/390/768/1440 px; nessuna regressione fotografica. |
| M5 — Fondamenta Software | Definire schema dei `.md`, parser/sanitizzazione/validazione build-time, ordinamento, `featured`, URL opzionali e dati per home/indice; usare F3 senza duplicare routing nel Worker se il contratto è sufficiente. | 9–13 h | Un file Markdown valido genera una voce; file/slug/URL invalidi falliscono con messaggi puntuali; nessuna dipendenza da GitHub. |
| M6 — Pagine Software | Creare `/software` e `/software/<slug>` con asset e metadati specifici, link demo/prodotto primario e repository pubblico secondario; 404 reali. | 8–12 h | Indice e dettaglio funzionano per un progetto con repo e uno senza; deep link e anteprima social verificati. |
| M7 — Home Software e integrazione | Realizzare il circuito, selezione progetto, scheda e CTA, modalità iniziale Software, passaggio a Fotografia e nav condivisa; assicurare che la grafica non nasconda i prodotti. | 12–20 h | Da `/` si capisce cosa fanno i progetti e come provarli; `/fotografia` è raggiungibile e condivisibile; layout completo mobile/desktop. |
| M8 — Contenuto e qualità Software | Inserire i primi progetti con asset reali, rifinire fallback, SEO, responsive, accessibilità, performance e test dei percorsi pubblici. | 6–10 h | Nessun progetto segnaposto; CTA funzionanti; stato vuoto/errore presentabile; coperture di test proporzionate. |
| M9 — Accettazione finale | Regressione completa, controllo Cloudflare CSP/rotte/404, staging con dati di prova separati dalla produzione, verifica mobile e desktop, approvazione prima della produzione. | 8–12 h | Checklist firmata; stessa revisione Git promossa da staging a produzione; rollback possibile. |

**Totale indicativo:** M0–M1 8–12 h; M2–M4 18–28 h; M5–M8 35–55 h; M9 8–12 h, quindi circa **70–110 h** arrotondate. La somma per una demo fotografica in staging dopo M4 è **26–40 h**; pianificare **30–45 h** includendo un piccolo margine per feedback e rifiniture. M8 non include la redazione approfondita di ogni case study: stimare separatamente 3–6 h per progetto, se il materiale non è già pronto.

Ogni milestone deve produrre un risultato ispezionabile, test e build, un diff revisionato e una decisione di proseguire. I piani esecutivi saranno distinti almeno per M0–M1, M2–M4 e M5–M8; M9 è una checklist di accettazione, non un insieme di funzionalità nuove. La validazione non si riduce a una build verde: richiede browser e staging.

## Criteri di qualità del concept

- **Fotografia:** una foto reale e convincente compare molto presto; la carta nautica orienta verso le serie, non sostituisce il portfolio. La scheda editoriale porta sempre a un album esistente.
- **Software:** nome, scopo e accesso al prodotto/demo restano comprensibili senza interpretare codici come `U1` o seguire le linee del circuito. Il case study esplicita ruolo, problema, soluzione e risultato.
- **Navigazione:** etichette testuali Software/Fotografia accompagnano la bussola; il cambio di sezione non dipende da un'icona da decifrare. Le pagine principali hanno URL propri.
- **Accessibilità:** punti della mappa con aree attivabili adeguate, focus visibile, ordine di tab logico, contrasto verificato nel browser e versione a movimento ridotto. Nessuna informazione è comunicata soltanto tramite colore o animazione.
- **Prestazioni:** SVG e fotografie ottimizzati, CSS e JS caricati secondo necessità; evitare una mappa panoramica pesante se non aggiunge valore ai progetti.

## Decisioni aperte e decisioni chiuse dopo la bozza

1. **Prima pubblicazione:** mostrare la nuova fotografia solo in staging fino alla home Software minima (raccomandato), oppure pubblicarla temporaneamente come home principale. La seconda scelta cambierebbe per un periodo la gerarchia professionale approvata.
2. **Desktop e sorgenti grafiche:** i due JPG mostrano solo mobile. Servono composizione desktop, asset vettoriali o un'esplicita autorizzazione a ricrearli; questo è il principale fattore di variabilità per M2 e M7.
3. **Intensità delle animazioni:** la stima include transizioni sobrie, non pan/zoom libero, parallasse estesa o tracciati animati complessi. Queste funzioni richiedono una stima aggiuntiva.
4. **About/Contatti — deciso il 2026-09-30:** la vecchia spec personale proponeva `/about` e `/contatti`, ma i contatti saranno integrati solo in `/about`. Non si crea `/contacts` né `/contatti` e non si conserva il redirect legacy: l'utente ha esplicitamente accettato il ritiro del vecchio URL, non essendoci utilizzatori del template da tutelare. L'eventuale comportamento generico del router per slug simili ad album non rappresenta una pagina Contacts.
5. **URL album:** conservare `/<album-slug>` nella prima fase (raccomandato) o migrare a `/fotografia/<slug>` con redirect e analisi degli URL già indicizzati.
6. **Progetti iniziali:** scegliere quali siano davvero utilizzabili e abbiano contenuti/asset pronti. Sea Sentinels, PackLog, PlayGirone e tgram compaiono nel mockup, ma il mockup non equivale ad approvazione editoriale o prova di disponibilità del prodotto.
7. **Immagini Software:** decidere origine, formato e hosting delle cover/screenshot dei progetti senza mescolarle per default al bucket delle fotografie; rimandare solo se i primi asset possono stare nel repository.

## Prossimo passo dopo la revisione di questa bozza

Confermare la milestone fotografica (M0–M4), soprattutto se debba andare live prima della parte Software. Poi scrivere una specifica tecnica aggiornata per quella tranche e un piano di implementazione verificabile. Il vecchio piano Software rimane riferimento storico: non deve essere eseguito task per task senza adattamento a React, F1 e F3.
