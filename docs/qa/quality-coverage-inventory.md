# QX0 — Inventario disponibilità copertura qualità

**Stato:** inventario statico dei produttori verificati, non report di esecuzione.
Snapshot iniziale QX0 del 15 ottobre 2026 sulla base `9745c50`: conteggi e riferimenti
di seguito descrivono quel momento, non il catalogo successivamente esteso.
Per disponibilità corrente, esecuzioni e rilievi vedere [indice QX0–QX6](../roadmaps/2026-10-15-quality-coverage-index.md).
Il catalogo [quality-catalog.json](quality-catalog.json) descrive i controlli
disponibili e le lacune; non contiene celle PASS/FAIL né certifica un run.

## Perimetro e fonti verificate

| Produttore | Evidenza nel sorgente | Cosa rende disponibile | Motore e limite |
| --- | --- | --- | --- |
| `browser-chromium`, `browser-webkit` | [suites.js](../../scripts/qa/pipeline/suites.js#L2-L10); [public-pages-browser.js](../../scripts/qa/public-pages-browser.js#L21-L29) | smoke rotte, errori pagina/rete/console, caricamento immagini, axe e probe di focus tastiera; sette rotte dichiarate | Chromium e WebKit previsti dal runner. Axe è automatizzato, non accettazione assistiva completa. |
| Navigazione e stati browser | [public-pages-browser.js](../../scripts/qa/public-pages-browser.js#L146-L169), [#L266-L294](../../scripts/qa/public-pages-browser.js#L266-L294), [#L527-L605](../../scripts/qa/public-pages-browser.js#L527-L605) | caricamento lento/menu Fotografia, errori e contenuto vuoto Fotografia, selezione Home, ritorno tastiera indice/dettaglio Software | I percorsi sono parziali: ritorno Software non dimostra About/contatto né ritorno album all’elenco. |
| Casi visuali | [cases.js](../../scripts/qa/visual/cases.js#L10-L21), [run.js](../../scripts/qa/visual/run.js#L10-L18) | Dieci casi con ID esatti `VISUAL_CASES.name`; Home, About, mappa e album Fotografia; viewport 320, 390, 1440 e 3440 | QA02 dichiara Chromium e WebKit. I casi definiscono input e stato; una baseline approvata non è dimostrata dal catalogo. |
| Footer Home | [home-footer-smoke.js](../../scripts/qa/home-footer-smoke.js#L9-L15), [#L143-L173](../../scripts/qa/home-footer-smoke.js#L143-L173) | Chromium a 390×844 e 1440×900; cold run e scenari zero progetti, loading, errore | Fixture sintetiche; tre cold run per viewport. La misura è attribuita al footer e non è Core Web Vitals certificata. |
| Contratto readiness Fotografia | [page-readiness-smoke.js](../../scripts/qa/page-readiness-smoke.js#L27-L58) | casi nominati `photography-geometry-failure`, `photography-missing-svg-failure` e `photography-raf-stall-failure`; verifica diagnostica/screenshot e chiusura server | Wrapper del caso Fotografia 390×844; non copre tutte le rotte né prova la UX degli stati errore. |
| Worker browser | [worker/run.js](../../scripts/qa/worker/run.js#L8-L11), [#L133-L145](../../scripts/qa/worker/run.js#L133-L145), [#L148-L201](../../scripts/qa/worker/run.js#L148-L201) | esecuzione Playwright Worker per Chromium e WebKit; richiede evidenza per POST contatto, mock, persistenza messaggio privato, API pubblica e chiusura harness | Il runner valida una busta d’evidenza; questo inventario non deduce singole asserzioni UX o stati UI. |
| Sitemap | [sitemap.test.js](../../src/worker/sitemap.test.js#L29-L77), [#L79-L155](../../src/worker/sitemap.test.js#L79-L155) | URL statici, Software e album; origine mancante, metodo non ammesso, cataloghi vuoti/malformati, HEAD e fail-closed | Vitest/Node con fixture; non verifica indicizzazione né ranking. |
| QA05 storico | [report QA05](2026-10-15-qa05-cdp-native-pilot.md#L89-L107) | una esecuzione Chromium VPS con 16 casi PASS su sette rotte, due viewport e due scenari fotografici aggiuntivi | È risultato storico specifico di SHA e fixture, non disponibilità WebKit o esito corrente. Nessuna estensione del PASS alle suite non eseguite. |

I riferimenti sono alle righe effettive dei produttori consultati. In particolare
`CORE_SUITES` elenca suite core e i descriptor espongono anche `visual` e
`worker`; la mera presenza nell’elenco non prova che siano stati lanciati.

## Matrice sintetica

| Rotta / flusso | Funzionale disponibile | Tastiera / axe disponibili | Visuale disponibile | Stati caricamento/errore/vuoto |
| --- | --- | --- | --- | --- |
| `/` Home | Smoke, selezione progetto e CTA interna; footer | Probe focus e axe per pagina | Casi Home 390×844 e 1440×900; smoke footer | Home: footer copre loading/error/empty e zero progetti |
| `/software` | Smoke e sequenza tastiera indice → dettaglio → reload → ritorno all’indice | Probe focus e axe | Nessun caso visuale dedicato nel catalogo corrente | Non mappati per questa rotta |
| `/software/packlog` | Smoke rotta | Probe focus e axe | Nessun caso visuale dedicato | Non mappati |
| `/software/photo-portfolio-template` | Smoke rotta | Probe focus e axe | Nessun caso visuale dedicato | Non mappati |
| `/about` | Smoke rotta | Probe focus e axe | Casi About 390×844 e 1440×900 | Non mappati |
| `/fotografia` | Smoke/atlante, fixture album, geometria e interazioni documentate dal runner | Probe focus, axe pagina e overlay | Mappa 320/390/1440/3440; album 390/1440 | Slow-loading, errore API e zero album sono scenari disponibili |
| `/qa-photo-1` | Smoke di rotta e fixture album | Probe focus e axe | Nessun caso visuale dedicato | Loading/error/empty album non risultano coperti |
| `/api/contact`, `/api` | Contratto browser Worker | Non mappati come controlli di pagina/accessibilità | Non applicabile | Stati endpoint non espansi in questo pilot |
| `/sitemap.xml` | Test unitario del Worker | Non applicabile | Non applicabile | Origine/cataloghi invalidi e catalogo valido vuoto coperti da fixture |

“Disponibile” significa che un produttore o caso è definito. Gli identificatori
`baseline@390x844` e `baseline@1440x900` distinguono le due invocazioni browser;
ogni caso QA02 mantiene il suo esatto `VISUAL_CASES.name`, con
`sourceSuite:"visual"` ed engine Chromium/WebKit. Per i casi browser standard e
gli scenari il `sourceSuite` `browser-chromium/browser-webkit` abbrevia i due
descriptor previsti dal runner.
Il catalogo non asserisce che QA01 o una suite specifica siano stati eseguiti in questo commit.
`/software` tastiera documenta un percorso indice-dettaglio-parziale ritorno;
non prova l’intero flusso Home → progetto → About/contatto. I fixture descrivono
contenuti sintetici. La preview QA05 ha bloccato richieste esterne e omesso i
font Google, quindi non rappresenta la build pubblicata o i contenuti approvati.

## Lacune assegnate ai piani successivi

| Lacuna catalogata | Piano proprietario | Criterio di chiusura |
| --- | --- | --- |
| Home → Software → dettaglio → About/contatto come percorso completo, incluse destinazioni e ritorni verificati | QX2 | Caso browser con passaggi/assertion espliciti su ogni segmento e risultato; contatto solo con endpoint/mock locale. |
| Fotografia → serie/elenco → album → ritorno all’elenco come percorso completo | QX2 | Caso sintetico verifica apertura e ritorno, URL/stato e contenuto atteso, senza dati reali. |
| Menu globale e passaggio bidirezionale Software/Fotografia | QX2 | Caso browser su navigazione mouse e tastiera, menu/Escape e destinazione effettiva; focus verificato. |
| Stati loading/error/empty per dettaglio album `/qa-photo-1` | QX2 | Fixture controllate per ciascuno stato con assertion UI e motivazione di eventuali stati non applicabili. |
| Casi visuali e baseline approvate per `/software`, dettaglio Software e album | QX3 | Casi nominativi aggiunti, ambiente/fixture stabili, baseline approvata da persona e confronto tracciato. |
| Responsive completo e browser oltre i casi definiti, inclusi Safari reale e acceptance assistiva | QX3/QX6 | Matrice approvata e prove documentate su device; axe da solo non chiude VoiceOver o Safari reale. |
| Prestazioni production-like, attribuzione CLS e soglie | QX4 | Build e asset/font autorizzati, più run controllati con attribuzione; soglia solo dopo review della baseline. |
| SEO tecnica completa per ogni rotta: metadata, canonical, robots, status, heading, immagini/OG | QX5 | Origine canonica scelta; controlli locali per route e BLOCKED motivato dove manca l’origine. Sitemap ha solo i test sopra elencati. |
| Usabilità con persone, approvazione contenuti/design, dominio/privacy e prove reali | QX6 | Evidenza owner, data e perimetro; dipende dai gate H1–H5 e dalla release dove previsto. |

Tutte le lacune sono `required:false`, `sourceSuite:"gap"` e
`sourceCase:"gap"` finché il piano proprietario non attiva un produttore reale.
I valori sono disponibilità contrattuale, non osservazioni. Il pilot QA05 resta
distinto e non modifica QA01–QA08 o i gate H1–H5.

## Controlli documentali della review

I cinque Review Focus del piano sono verifiche di questa matrice, non risultati
di test prodotto:

1. Test definito ma non eseguito: si registra la disponibilità e non un PASS.
2. Motore Chromium: il suo esito non si estende a WebKit/Safari.
3. Percorso parziale: sono nominate le tratte non dimostrate.
4. Rotta sintetica: origine fixture e limite dei contenuti sono visibili.
5. Metriche custom: `layoutShiftScore` e misure footer non sono presentate come Core Web Vitals certificate.

## Decisioni rinviate

Restano da decidere la SEO tecnica come gate di rilascio o report pre-release,
le soglie prestazionali dopo baseline production-like e priorità di compiti UX e
contenuti dopo approvazione H1/H2. Non si attribuiscono ranking, accettazione
umana o successo editoriale ai controlli automatici. Non sono inclusi analytics,
telemetria, invio URL, modifiche live o dati reali.
