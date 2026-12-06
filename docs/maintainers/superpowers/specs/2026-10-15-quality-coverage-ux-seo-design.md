# Specifica: report integrato di qualità, UX e SEO

**Stato:** ciclo locale QX0–QX6 implementato da un Luna 6 per piano e revisionato da Codex il 16 ottobre 2026; [stato ed evidenze](../../roadmaps/2026-10-15-quality-coverage-index.md). I rilievi, le baseline e l’accettazione umana non sono chiusi dall’implementazione.
**Repository:** PhotoPortfolio, sito personale.
**Data:** 15 ottobre 2026.
**Collegamenti:** [indice QA01–QA08](../../roadmaps/2026-10-11-autonomous-qa-execution-index.md), [architettura QA VPS](2026-10-11-vps-autonomous-qa-design.md), [readiness locale](../../roadmaps/2026-10-08-local-readiness.md), [report pilot QA05](../../qa/2026-10-15-qa05-cdp-native-pilot.md).

## 1. Obiettivo

Ampliare la suite del sito personale affinché dia una vista fedele e navigabile
della qualità verificata, non soltanto un singolo esito dei test. Il report deve
aiutare Davide e Codex a capire quali aree sono coperte, dove si sono trovati
problemi, quali cambiamenti confrontare e quali verifiche dipendono ancora da
contenuti, dominio, utenti o dispositivi reali.

La suite separa queste aree: correttezza funzionale, percorsi e usabilità,
accessibilità automatizzata, qualità visiva, prestazioni e SEO tecnica. I test
automatici descrivono evidenze e segnali; non decidono da soli se il sito sia
facile da usare, convincente per un recruiter o ben posizionato nei motori di
ricerca.

## 2. Contesto e stato già verificato

Il sito è multipagina Vite con componenti React personali, moduli JavaScript e Cloudflare Worker. L'indice QA01–QA08
già contempla runner/report, Chromium e WebKit, accessibilità, golden screenshot,
browser verso Worker locale, esecuzione VPS, diagnosi e review agentica. Sono
stati aggiunti e revisionati localmente i task QA01–QA03 e il pilot transitorio
QA05 è riuscito per una canary Chromium e 16 casi sintetici del browser.

Il pilot QA05 ha coperto sette rotte a390×844 e1440×900 e due scenari fotografia
mobile. Nessun errore browser o violazione axe è emerso. Il report grezzo ha
tuttavia registrato `layoutShiftScore` della home pari a0,70 mobile e0,26 desktop. Prima di chiamarlo CLS occorre verificare algoritmo e finestra di raccolta. La prova
usava fixture e server di anteprima, bloccava i font Google e non certifica il
comportamento della build pubblicata: il dato è un segnale da ripetere e
attribuire, non una diagnosi confermata. Il flusso QA05 non è ancora un runner
permanente né una pipeline Mac-spento disponibile.

## 3. Principi

1. **Copertura esplicita:** ogni report dichiara aree previste, eseguite,
   saltate o non applicabili e collega l'evidenza a rotta, flusso, ambiente e
   revisione del codice.
2. **Esiti separati:** non fondere funzionalità, accessibilità, visuale,
   prestazioni, UX e SEO in un punteggio unico. Una media può nascondere un
   fallimento importante o una copertura mancante.
3. **Confronti validi:** distinguere anteprima locale, build di produzione,
   VPS, staging e produzione. Confrontare prestazioni solo con asset, font,
   viewport e configurazione dichiarati; non attribuire al prodotto i numeri
   influenzati da fixture o risorse bloccate.
4. **Evidenze riproducibili:** conservare SHA, versioni, ambiente, viewport,
   durata, esito e artefatti selezionati secondo la policy QA già definita.
   Nessuna baseline visiva viene approvata automaticamente.
5. **Giudizio umano tracciato:** usabilità moderata, accettazione dispositivi e
   approvazioni di contenuti/design hanno esito separato, responsabile e data;
   non si trasformano in PASS automatici.
6. **Privacy prima della telemetria:** nessun analytics, replay di sessione,
   heatmap o raccolta di dati visitatore è incluso. Ogni futura telemetria
   richiede scelta separata su finalità, minimizzazione, consenso e conservazione.

## 4. Aree di verifica e confini

| Area | Verifiche automatiche | Cosa non dimostra |
| --- | --- | --- |
| Funzionale e rotte | Rotte attese, errori JavaScript/rete, caricamento, dati vuoti/errore, interazioni chiave e link non rotti; integrare runner e script esistenti QA01/QA03 | Che un contenuto sia interessante o che un utente capisca il valore del progetto |
| Percorsi UX | Compiti sintetici: trovare Software, aprire una scheda progetto, tornare all'indice; trovare una serie e aprire un album; menu, back/Escape, focus e stati di caricamento | Usabilità con persone, persuasione, soddisfazione o correttezza editoriale |
| Accessibilità automatica | Axe su rotte/stati significativi, nomi/ruoli, tastiera e focus, controlli strutturali | Accessibilità completa o accettazione VoiceOver/TalkBack; mantenere l'accettazione manuale |
| Visuale/responsive | Screenshot con dati/font stabili, viewport rappresentativi e diff rispetto a baseline umane approvate; controlli layout e casi lunghi/stretti | Gradimento del design o Safari reale; golden senza approvazione non sono un oracolo |
| Prestazioni | Build di produzione, dimensione trasferita per rotta, richieste e immagini, LCP/CLS/INP quando misurabili, distribuzioni su ripetizioni e soglie versionate | Prestazioni reali per tutti gli utenti o misure di campo senza dati di campo |
| SEO tecnica | Title/description, canonical, robots, sitemap, status/indexability, heading, link, immagini e Open Graph; dati strutturati solo se giustificati | Ranking, impression, click o efficacia di parole chiave |
| SEO e uso reali | In futuro report aggregati di strumenti webmaster/analytics, se scelti e autorizzati | Causalità delle variazioni senza confronto temporale e contesto |

## 5. Flussi editoriali da coprire

Prima baseline, mappare in un catalogo versionato rotte e flussi:

- home → lista Software → dettaglio progetto → About/contatto;
- Fotografia → elenco serie → album → ritorno all'elenco;
- menu globale e passaggio tra Software e Fotografia;
- per ogni percorso: normale, caricamento, errore controllato e contenuto vuoto
  quando previsto.

PackLog e PhotoPortfolioTemplate possono fornire fixture iniziali, ma restano
bozze finché Davide non approva i contenuti. Le fixture non devono presentare
come reali metriche, recensioni, fotografie o risultati. Contenuti incompleti
sono segnalati come limite, non come errore del runner.

## 6. Report e dati

Un report leggibile, con manifest strutturato compatibile con QA01/contratti
comuni, espone almeno:

- SHA, data, ambiente, comando/profilo, browser/strumenti e viewport;
- matrice area × rotta/flusso con stato `PASS`, `FAIL`, `BLOCKED`, `UNVERIFIED`, `CANCELLED`,
  `NOT_RUN` o `NOT_APPLICABLE`, più motivazione per skip;
- esito e gravità dei rilievi, rotta/flusso, evidenza, riferimento file o
  screenshot e riproduzione minima;
- metriche prestazionali per pagina e configurazione, non mediate fra ambienti;
- approvazioni umane e contenuti, senza promuoverli a test verdi;
- confronto col run precedente solo se baseline, ambiente e strumenti sono
  compatibili; incompatibilità marcata esplicitamente.

Nessun punteggio complessivo UX/SEO. Il riepilogo può ordinare per severità e
impatto, mantenendo visibili fallimenti e copertura mancante. Il test
deterministico non invia dati del sito a servizi esterni.

Gli stati `NOT_RUN` e `NOT_APPLICABLE` appartengono solo alla matrice supplementare.
Manifest, SuiteOutcome e aggregazione QA01 versione1 mantengono il contratto esistente.
Il riepilogo distingue esplicitamente esito core e copertura supplementare.

## 7. Prestazioni e CLS della home

Il primo follow-up prestazionale deve isolare il segnale del pilot QA05:

1. conservare il valore storico e i relativi limiti senza correggerlo o
   rinominarlo retroattivamente;
2. misurare una build di produzione, con font e immagini finali autorizzati,
   cache dichiarata e più run controllati;
3. raccogliere attribuzione dei layout shift per elemento e timestamp;
4. confrontare mediana e variabilità, separando cold cache;
5. fissare una soglia solo dopo una baseline riproducibile e review umana.

Se il problema è confermato, indagare spazio riservato a mappa/contenuti,
caricamento font/fallback e immagini prive di dimensioni dichiarate. Non applicare
fix o soglie basati solo sul report attuale.

## 8. SEO: attivazione condizionata

Prima si valida localmente la struttura SEO; l'indicizzazione richiede dominio
canonico scelto, contenuti approvati e release pubblicata. Il crawler QA non usa
il proprio host come fallback per canonical. Se `PUBLIC_SITE_ORIGIN` manca,
canonical e sitemap sono `BLOCKED`/non configurabili secondo il comportamento
previsto, non un errore SEO del contenuto.

SEO tecnica e dati dei motori di ricerca restano sezioni distinte. Non aggiungere
tracking, query esterne, invio URL o modifica automatica di contenuti/metadata.
Nessuna automazione cambia title, description, canonical o structured data senza
review editoriale.

## 9. Allineamento QA01–QA08

La specifica estende la copertura della suite, non la sua sequenza di sicurezza
o il workflow Luna/review:

| Piano esistente | Ruolo in questa specifica |
| --- | --- |
| QA01 runner/report | Manifest, matrice di copertura e stati; integrare output senza duplicare il runner |
| QA02 visuale | Baseline e confronto responsive; approvazione golden umana |
| QA03 Worker | Flusso locale foto/servizi e stati errore; niente dati Cloudflare reali |
| QA04 backup/recovery | Indipendente dai criteri UX/SEO; prerequisito operativo runner unattended secondo i gate |
| QA05 runner VPS | Pilot temporaneo riuscito; runner permanente e copertura VPS completa ancora da abilitare |
| QA06 diagnosi AI | Può riassumere rilievi dopo autorizzazione, senza stabilire severità o modificare il report sorgente |
| QA07 fix/review | Fix frontend secondo allowlist/autorizzazioni; non modifica oracoli, baseline o contenuti |
| QA08 unattended | Recupero/consegna report; non elimina approvazioni umane |

Non dichiarare QA01–QA05 globalmente completi perché singole prove sono riuscite.
L'indice continua a distinguere il pilot QA05 dalle suite e dal runner permanente.

## 10. Proposta di roadmap

1. **QX0 — inventario copertura:** associare test, rotte e flussi, eliminare
   duplicazioni, identificare buchi; nessuna modifica al codice.
2. **QX1 — report per copertura:** estendere manifest/report QA01 con matrice
   aree e motivazioni `NOT_RUN`/`BLOCKED`, mantenendo compatibilità.
3. **QX2 — percorsi UX e accessibilità:** compiti browser sintetici sui flussi
   approvati, stati di errore/loading, tastiera/focus e axe.
4. **QX3 — visuale e responsive:** integrare i casi QA02 e baseline approvate;
   includere 320px, tablet, desktop e ultrawide secondo matrice approvata.
5. **QX4 — prestazioni production-like:** verificare build di produzione,
   attribuire CLS/trasferimenti e concordare soglie prima che diventino gate.
6. **QX5 — SEO tecnica pre-release:** metadata/rotte/sitemap/robots/structured
   data; bloccare controlli che richiedono origine canonica non scelta.
7. **QX6 — accettazione umana e SEO di campo:** usabilità, dispositivi e
   strumenti webmaster dopo contenuti/dominio/release; privacy/telemetria e
   interpretazione restano scelte umane.

QX0 può iniziare come review del catalogo QA attuale. QX2–QX5 procedono
localmente quando le dipendenze tecniche sono disponibili; QX6 dipende dai gate
H1–H5 e dalla pubblicazione. Il lavoro unattended VPS segue QA01–QA08; questa
sequenza non autorizza installazioni, trigger, agenti live o deploy.

## 11. Fuori ambito e decisioni rinviate

- Analytics, session replay, heatmap, A/B test e raccolta di dati utenti.
- Ranking garantito, consulenza parole chiave e modifica automatica contenuti.
- Approvazione automatica di screenshot, testi o risultati umani.
- Test live, account webmaster, Cloudflare produzione, contatti o foto personali.
- Correzioni automatiche ulteriori o ampliamento allowlist QA07.

Da decidere nella review: SEO tecnica gate del rilascio o report fino alla
pubblicazione; soglie prestazionali dopo baseline production-like; compiti UX e
contenuti prioritari dopo approvazione H1/H2. Non bloccano la stesura, ma nessuna
soglia è inventata qui.

## 12. Criteri di accettazione

- Aree e limiti sono distinti; nessun punteggio unico o claim SEO improprio.
- QA01–QA08 sono riusati senza duplicare test esistenti.
- Il layoutShiftScore QA05 resta un segnale da attribuire, non un bug confermato né un CLS certificato.
- Dipendenze produzione e approvazioni umane sono visibili e non bypassate.
- Nessuna telemetria o modifica live raccoglie dati mancanti.
- I piani successivi possono essere piccoli e includere test, report, file e gate.
