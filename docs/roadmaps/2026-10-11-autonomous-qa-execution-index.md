# QA autonoma — indice dei piani esecutivi

Autore: Codex, 11 ottobre 2026. Base documentale/codice: `2be9243` nel worktree
`personal-autonomous-prep`, branch `codex/personal-autonomous-prep-2026-10-05`.

**Stato: scelte iniziali confermate; avvio dell'implementazione locale il 12 ottobre.** Davide ha
richiesto il metodo Luna 6 -> review Codex -> Luna 6 e, dopo la consegna dei piani,
ha chiesto di chiudere prima le scelte tramite una domanda alla volta, anche da telefono.
Nessun agente parte prima di questo passaggio. La scelta R2 e il budget sotto
non autorizzano implicitamente creazione bucket, credenziali, upgrade, reboot,
nuovi servizi, push, notifiche o accesso alla produzione.

Specifica: [QA sulla VPS](../superpowers/specs/2026-10-11-vps-autonomous-qa-design.md).
Estensione di copertura: [specifica qualità, UX e SEO](../superpowers/specs/2026-10-15-quality-coverage-ux-seo-design.md) e [QX0–QX6: implementazione locale e rilievi](2026-10-15-quality-coverage-index.md). Ciclo seriale Luna 6/review Codex completato localmente il 16 ottobre; verifiche umane, baseline, pubblicazione e integrazione permanente VPS rimangono separate. Non cambia lo stato operativo QA01–QA08.
Contratti: [interfacce comuni](../qa/2026-10-11-autonomous-qa-contracts.md).
Audit: [snapshot remoto](../qa/2026-10-11-vps-readonly-audit.md).
Review: [copertura e correzioni dei piani](../qa/2026-10-11-autonomous-qa-plans-review.md).

## Avanzamento operativo — 16 ottobre 2026

- Continuazione approvata: [roadmap P1–P4 runner e integrazione](2026-10-16-qa-runner-integration.md).
  Un Luna 6 per punto, in serie, review Codex; P1 avviato, gate permanenti invariati.
- Davide chiarisce che la priorità è la suite di test, non la pubblicazione del
  sito. Operazioni delegate a un Luna 6 alla volta, pianificazione/review Codex.
- [Preflight aggiornato](../qa/2026-10-16-vps-activation-preflight.md) revisionato:
  accesso e risorse disponibili, runtime presenti, nessuna attivazione permanente.
- [Pilot aggiornato unit/build](../superpowers/plans/2026-10-16-qa05-current-unit-build-pilot.md)
  eseguito una volta sul candidato `93a05af49cc8281149b99553c0e144fd2e44a706`:
  prepare PASS, build PASS, unit FAIL (1.674 passati, 20 falliti, 3 skip approvati).
  [Report e limiti](../qa/2026-10-16-qa05-current-unit-build-pilot.md).
  I 20 errori osservati sono ENOENT nelle fixture macOS di tre file; correzione
  [temp portabili](../superpowers/plans/2026-10-16-qa-linux-temp-fixtures.md)
  revisionata e committata in `2f6432a` (24/24 test mirati locali PASS).
  [Secondo pilot](../qa/2026-10-16-qa05-portable-unit-build-pilot.md): dopo il blocco
  preventivo del comando locale errato, Davide conferma esplicitamente il solo
  bersaglio VPS via SSH. Eseguiti un prepare PASS e un run sul nuovo candidato;
  build PASS, 1.694 assertion passate/0 fallite/3 skip, unit formalmente UNVERIFIED.
  Il verificatore omette due suite pending dal totale405 (403 passate+2 pending);
  exit1 del processo unit resta da spiegare separatamente. Core BLOCKED per le
  quattro suite mancanti. Nessun reset/cleanup o terzo run implicito.
- Davide conferma che le credenziali S3 dedicate a `vps-portfolio-qa-backups`
  **sono ancora da creare**. Backup esterno e ripristino non eseguiti; questo non
  blocca il pilot temporaneo autorizzato. Inserimento dei segreti soltanto da
  terminale personale protetto, mai nella chat o nei processi di test.
- Runner permanente, prova di disconnessione e consultazione dei risultati restano
  successivi e non attestati. Nessun gate di pubblicazione del sito viene chiuso.

## Cosa recuperiamo dalle discussioni precedenti

La pipeline comprende comando/report unici, test Chromium/WebKit e accessibilità,
regressioni visive, browser -> Worker -> R2 locale, esecuzione con Mac spento,
diagnosi AI e, separatamente, correzione/review. Gli script browser/fixture già
esistenti vengono conservati. Playwright Test Agents è un pattern di riferimento,
non un requisito o un healer autorizzato a saltare test.

Non riaprire V1–V3, T1–T3, A0–A4 o F2 fotografica: sono già revisionati localmente.
Non riproporre Safari headless come Safari reale; non includere automaticamente
live/staging, bucket, migrazioni o le scelte H1–H5/C1–C5 nella nuova coda tecnica.

## Sequenza seriale

| Piano | Contenuto | Dipendenze | Copertura della spec | Uscita / gate |
| --- | --- | --- | --- | --- |
| [QA01](../superpowers/plans/2026-10-11-qa01-deterministic-runner.md) | Contratti, runner locale, report, adattamento browser portabile | piani approvati | Q2: codice del runner | Test positivi/negativi e suite esistenti; nessuna rete reale |
| [QA02](../superpowers/plans/2026-10-11-qa02-visual-regression.md) | Playwright Test, golden candidates, trace, approvazione baseline | QA01 | Q3: visivo | Comparazione RED/GREEN; baseline mancanti = UNVERIFIED, non approvate dall'agente |
| [QA03](../superpowers/plans/2026-10-11-qa03-worker-integration.md) | Browser -> Worker reale locale -> R2 temporaneo | QA01; runner Playwright QA02 | Q3: integrazione | Salvataggio vero locale, rifiuti e reset; niente API/R2 Cloudflare reali |
| [QA04](../superpowers/plans/2026-10-11-qa04-operational-readiness.md) | Backup off-machine, recovery, manutenzione e gate verificabili | audit; sviluppo locale indipendente | Q1 | Codice/dry-run autonomi; applicazione bloccata senza scelte e autorizzazioni |
| [QA05](../superpowers/plans/2026-10-11-qa05-vps-isolated-runner.md) | Ambiente dedicato, SHA autorizzato, servizio e limiti | QA01–04; gate VPS superati | Q2: installazione | Primo job Linux, separazione Unix, sandbox, report e cleanup |
| [QA06](../superpowers/plans/2026-10-11-qa06-agent-diagnosis.md) | Diagnosi AI read-only, input minimizzati e quota | QA01; per attivazione QA05 + auth/budget | Q4 | Mock prima; prima chiamata reale separatamente autorizzata |
| [QA07](../superpowers/plans/2026-10-11-qa07-fix-review-loop.md) | Correzione circoscritta, nuova QA e review indipendente | QA06; policy di mutazione approvata | Q5 | Nessun merge/push/deploy; fix rifiutati conservati |
| [QA08](../superpowers/plans/2026-10-11-qa08-unattended-acceptance.md) | Recupero interruzioni, risultati protetti, pilot e handoff | QA05; QA06/07 solo se abilitati | Q6 | Mac disconnesso, report consultabili, gate e limiti espliciti |

Ordine normale: **QA01 -> QA02 -> QA03 -> QA04 -> QA05 -> QA06 -> QA07 -> QA08**.
Se un gate umano blocca l'applicazione remota, terminare/revisionare il relativo
codice locale; sono consentiti soltanto i lavori indipendenti esplicitamente indicati
qui (QA06/07 mock, QA08 test locali). Non simulare un PASS remoto per avanzare.
La modalità deterministica può essere accettata con QA08 prima di attivare QA06/07.

## Regole per il ciclo di implementazione

1. Codex verifica checkout pulito, dipendenze e gate del piano corrente. Non creare
   una nuova worktree se quella isolata attuale è ancora adatta; non usare Desktop.
2. Avviare un solo implementatore `gpt-6-luna`, contesto breve: piano, spec, contratti,
   file interessati, autorità e criteri. Nessun agente parallelo o sostituto.
3. Luna implementa in piccoli cicli RED/GREEN e consegna diff, test, limiti e gate.
   Non avvia altri agenti. Codex revisiona a fine piano e verifica indipendentemente
   i criteri critici, non soltanto il messaggio finale.
4. Se la review fallisce, riprendere lo stesso implementatore con rilievi circoscritti.
   Non partire con il piano dipendente. Commit locale quando verde; niente push.
5. Registrare nel ledger sotto il risultato e poi avviare un nuovo Luna per il
   piano successivo eseguibile. Non rileggere tutta la cronologia ad ogni handoff.
6. Arrestarsi per credenziali, scelte, nuovi rischi o scope diverso; riportare
   precisamente quale gate serve. Nessun loop di retry, installazione o reboot
   implicito. L'avvio della futura pipeline non migra automaticamente questa chat.

Stati del piano: PLANNED, IMPLEMENTING, REVIEW_PENDING, REVIEWED,
REVIEWED_LOCAL_REMOTE_BLOCKED, NEEDS_DECISION. Distinti dai risultati dei test.
Un'infrastruttura non verificata non può avere lo stato REVIEWED remoto.

## Decisioni/autorizzazioni che rimangono umane

| Gate | Quando serve | Cosa può preparare Codex |
| --- | --- | --- |
| G-PLAN | Prima di QA01 | Pacchetto e scelte iniziali confermati; ciclo sequenziale Luna 6 -> review Codex autorizzato |
| G-VPS | Prima delle mutazioni QA04/05 | Riavvio condizionato e provisioning isolato autorizzati per i rispettivi piani, non ora; accesso console Netcup e terminale visibile confermati da Davide il 12 ottobre. Backup esterno e preflight live da verificare; pacchetti OS da presentare separatamente; nessun upgrade generale |
| G-BACKUP | QA04 remoto | Autorizzata futura creazione di `vps-portfolio-qa-backups` privato nello stesso account foto, previa verifica quota; cifratura e budget 1 GB, retention approvate. Accesso ristretto e provisioning/prova chiave da verificare |
| G-CODE | QA05 | Scelto GitHub: push del solo branch concordato dopo preflight, poi checkout nuovo sulla VPS. Nessun merge main o cambio dei vecchi clone |
| G-VISUAL | Comparazione accettata QA02/08 | Immagini candidate e indice dei diff; Davide approva i riferimenti del relativo ambiente |
| G-AI | Prima chiamata reale QA06 | Account ChatGPT/Codex e limiti del ciclo scelti; niente fallback API. Login, disponibilità Luna e sandbox da verificare |
| G-FIX | QA07 reale | Approvati due tentativi con review e soli difetti frontend in branch isolato. API/sicurezza/dati/infra/dipendenze richiedono consenso; nessun merge/deploy |
| G-DELIVERY | QA08 consultazione/notifica live | Report Markdown in directory VPS dedicata, accesso SSH/SFTP via Tailscale o recupero Codex su richiesta; nessuna notifica push. Permessi e consultazione effettiva da provare |

Una conferma generica non popola automaticamente questi gate. Prove, approvazioni
e parametri non segreti viaggiano separati dalle credenziali. Non chiedere segreti
in chat, non leggere environment/credenziali per dimostrare che esistono.

## Registro delle risposte — 11 ottobre 2026

- Piani/metodo confermati: un Luna 6 per piano, review Codex, poi nuovo Luna;
  attendere prima le decisioni progettuali/operative. Le accettazioni che richiedono
  risultati già prodotti (baseline Linux, telefono) si chiedono durante le prove,
  senza dichiararle chiuse oggi.
- Backend scelto: Cloudflare R2, bucket nuovo dedicato e privato, distinto da foto
  e messaggi; restic cifra prima dell'upload. Nessuna modifica remota autorizzata
  o eseguita con questa risposta; bucket/credential reference saranno definiti dopo.
- Perimetro confermato dopo chiarimento: **entrambi**, backup operativo della VPS
  esistente (configurazioni e dati dei servizi) e dati utili della pipeline
  (report/screenshot/tracce selezionati, configurazione necessaria e patch non
  consegnate). Organizzarli come insiemi distinguibili, con retention separate.
  Non è il backup completo del sito: foto, messaggi dei contatti e dati produzione
  Cloudflare sono esclusi; niente copia di SDK, cache o dipendenze ricostruibili.
- Retention VPS confermata: **backup giornalieri conservati su R2 per 30 giorni**.
  Si riferisce allo storico off-machine, non alla retention degli screenshot;
  le sette copie locali del backup VPS esistente non vengono cambiate da questa
  decisione. Nessuna cancellazione, timer o policy remota applicata oggi.
- Retention QA confermata: risultati dei test riusciti **7 giorni**; screenshot,
  report e tracce dei test falliti **30 giorni**. Le patch non consegnate sono
  escluse dalla cancellazione automatica. Per stati BLOCKED/UNVERIFIED/CANCELLED,
  conservare le evidenze come esiti non riusciti, senza trasformarli in FAIL del sito.
  Il budget complessivo di 1 GB non cambia: se manca spazio, bloccare gli upload e
  segnalare, senza cancellare lavoro protetto. Nessuna retention applicata oggi.
- Budget approvato: **1 GB decimale (1,000,000,000 byte) complessivo su R2** per
  entrambi gli insiemi insieme. Non una quota aggiuntiva gratuita, né un cap
  tecnico nativo di Cloudflare o un limite dei dati locali della VPS.
- L'obiettivo è rimanere nella franchigia gratuita condivisa dell'account; non è
  una gratuità verificata/garantita. Prima dell'attivazione controllare consumo
  reale di storage e operazioni dell'account, foto incluse; eventuali costi richiedono
  decisione esplicita. Non assumere che i 10 GB siano disponibili per questo bucket.
- QA04/QA08 devono sommare archivi, oggetti restic/metadati e artefatti del bucket
  dedicato prima/dopo l'upload; riservare margine per dati temporanei e overhead.
  Se un upload non può rispettare il budget, bloccarlo e segnalare: mai cancellare
  automaticamente un ultimo backup valido o patch non consegnate per fare spazio.
- Evitare video per default, scegliere risultati utili invece di archiviare ogni
  screenshot; cifratura/client e bucket privato non sostituiscono recovery della chiave.
- Custodia della password di cifratura confermata: copia di recupero nel **gestore
  password personale di Davide**, indipendente dalla VPS. Copia operativa protetta
  sul server per il solo servizio backup, non gli utenti test/AI. Nessuna password
  letta, generata, trasmessa o salvata da Codex; nessun segreto in chat, repo o report.
  Prima del primo export serve conferma che la copia di recupero sia effettivamente
  salvata e utilizzabile: la scelta del luogo non è la prova del recupero.
  Il 12 ottobre Davide chiarisce inizialmente che era stato scelto soltanto dove
  conservarla; successivamente conferma "fatto" alla generazione e al salvataggio
  nel proprio gestore password. Custodia della copia di recupero confermata
  dall'utente, senza accesso al gestore o verifica del valore da parte di Codex.
  La copia operativa sul server e la prova di ripristino restano da predisporre.
  Mai chiedere il valore in chat: l'inserimento sul server avverrà in modo protetto
  nel setup, non tramite messaggio o file del repository.
- Orario dell'export cifrato dei backup VPS approvato da Davide il 12 ottobre:
  ogni giorno alle **05:00 Europe/Rome**, dopo il backup locale delle 04:30.
  Attivazione soltanto dopo collaudo e prerequisiti reali; non autorizza avvio
  periodico dei test QA, che rimangono su richiesta. Nessun timer installato/abilitato.
- Bootstrap iniziale dei soli Node 24.21.0 e Restic 0.19.1 autorizzato il 12 ottobre,
  in directory dedicate `/opt/portfolio-qa`, prima della prima copia offsite;
  esecuzione solo dopo review del codice e nuovo preflight VPS. Non modifica
  runtime esistenti e non installa servizi/timer, upgrade, reboot, helper privilegiati
  o runner. [Versioni/checksum/perimetro](../operations/qa-restic-installation-preflight.md).
- Riavvio VPS autorizzato per il passo QA04, **non adesso**, soltanto con backup
  esterno verificato, conferma di accesso alla console Netcup e lavori salvati senza
  attività da interrompere. Prima di applicarlo rileggere lo stato live e verificare
  che il riavvio sia ancora necessario; non fermare agenti o build altrui per forzarlo.
  Nessun consenso implicito ad apt upgrade/full-upgrade, aggiornamenti dei 33 pacchetti,
  riavvii aggiuntivi per test o modifiche a SSH/firewall. Il 12 ottobre Davide
  conferma di poter accedere alla console Netcup e vedere il terminale, pur trovandola
  scomoda. Prerequisito umano di disponibilità della console soddisfatto; conferma
  dell'utente, non prova tecnica eseguita da Codex. Nessuna simulazione di guasto,
  restore drill o modifica SSH/Tailscale. Il gate complessivo G-VPS resta aperto
  finché backup esterno, lavori attivi e necessità del riavvio non sono verificati.
- Trasferimento codice scelto: **GitHub (opzione A)**, repository
  `davidetarsi/PhotoPortfolio`, branch `codex/personal-autonomous-prep-2026-10-05`.
  Pubblicazione solo dopo controlli su diff, secret, dati/artefatti e stato remoto;
  poi clone/checkout dedicato sulla VPS con confronto dello SHA. Nessun merge su
  main, force-push, push di altri branch/tag o modifica dei vecchi clone. Scelta
  registrata durante la raccolta parametri: nessun push/trasferimento eseguito ora.
- Autenticazione/consumo AI scelti: **abbonamento ChatGPT/Codex (opzione A)**,
  `AgentPolicy.authMode:'account'`. La quota è condivisa con gli altri usi dell'account;
  nessun fallback automatico ad API a pagamento, acquisto crediti o altro provider.
  Errori auth/quota/modello fermano la fase AI e richiedono risoluzione esplicita.
  I test deterministici restano separati e non avviano un modello sui run verdi.
- Prima dell'attivazione verificare login e disponibilità esatta di Luna 6 sulla
  VPS, senza leggere/stampare credenziali. Configurazione fidata vincola il metodo
  ChatGPT, evita chiavi API nell'ambiente e verifica che il vincolo sia effettivo
  nella CLI installata. Nessun login, credenziale o chiamata AI remota eseguiti ora.
  Riferimento: [autenticazione Codex](https://learn.chatgpt.com/docs/auth).
- Limite del futuro ciclo automatico approvato: **una diagnosi, massimo due
  tentativi di correzione, ciascuno seguito da review**. Se non risolve, arresto e
  segnalazione; quota esaurita ferma la fase AI senza retry ripetuti, altri modelli
  o passaggio ad API a pagamento. Il limite si riferisce alla pipeline futura,
  non al numero di fix-round necessari nella review degli otto piani esecutivi.
  Nessun permesso di pubblicazione automatica.
- Scope delle correzioni automatiche approvato: **soli difetti frontend** (layout,
  navigazione e componenti), in branch isolato con review. Non cambiare contenuti,
  design approvato, test/assertion, fixture-oracle o immagini di riferimento. API,
  autenticazione/sicurezza, dati, infrastruttura e dipendenze richiedono diagnosi e
  autorizzazione distinta di Davide. Prima di QA07 trasformare questo scope in
  allowlist positiva di file frontend; il vecchio default generico src/custom non
  costituisce permesso su tutto il progetto. Dubbi sulla classificazione -> NEEDS_HUMAN.
- Provisioning isolato approvato per i relativi piani, **non adesso**: utente
  dedicato `portfolio-qa` senza privilegi amministrativi o accesso Docker;
  Node, browser Playwright, CLI Codex e strumento backup; nuovi servizi isolati
  previsti dai piani. Nessuna porta pubblica o modifica ai servizi esistenti.
  Eventuali pacchetti di sistema vanno presentati prima dell'installazione;
  nessun aggiornamento generale automatico. Restano vincolanti i gate di backup,
  recovery, isolamento e verifica previsti dai piani. Nessuna installazione eseguita.
- Destinazione backup approvata: nuovo bucket R2 **`vps-portfolio-qa-backups`**,
  nello stesso account Cloudflare delle foto ma separato da foto e messaggi,
  privato e senza URL pubblico o dominio. Creazione autorizzata al relativo piano,
  dopo verifica della quota disponibile e degli altri prerequisiti backup;
  nessun bucket o credenziale creati ora. Se il nome risulta occupato o la verifica
  quota non consente di rispettare il budget concordato, fermarsi e chiedere una
  decisione: non riusare un bucket esistente né cambiare nome/account implicitamente.
- Avvio iniziale approvato: **su richiesta autenticata via SSH/Tailscale**,
  anche dal telefono. Dopo il lancio il job deve proseguire sulla VPS senza sessione
  SSH o Mac acceso; indipendenza da provare nel pilot, non già verificata.
  Nessun timer periodico, webhook GitHub o esecuzione automatica a ogni push.
  La conferma non autorizza nuove porte, dashboard o bot di comando.
- Consegna confermata il **12 ottobre 2026**: risultati in documenti Markdown
  in una sottodirectory dedicata sulla VPS. Percorso previsto dal piano QA05:
  `/var/lib/portfolio-qa/runs/<UUID>/report.md`, con manifest e screenshot/trace
  separati quando necessari; non convertire gli allegati binari in Markdown.
  Davide consulta via SSH/SFTP su Tailscale oppure chiede a Codex di recuperare
  i report, quando il relativo ambiente ha accesso alla VPS. Nessuna notifica push,
  dashboard pubblica o nuova porta. Permessi readonly di consultazione da provare
  nel pilot; nessuna directory remota creata durante la raccolta delle scelte.
- Scelte iniziali chiuse: avviare QA01 e proseguire con un Luna 6 per piano e review
  Codex prima del successivo. Accesso alla console di recovery confermato da Davide;
  backup VPS, quota/chiave, auth, isolamento e accettazione visuale rimangono gate
  da soddisfare nei relativi piani, non implicitamente verificati.

## Aggiornamento operativo read-only

[Metadati Restic per il bootstrap](../operations/qa-restic-installation-preflight.md):
versioni, archivi e binari verificati; bootstrap Node/Restic concluso il 12 ottobre,
servizi preesistenti invariati. Helper, libreria S3 e credenziali restano da
predisporre prima dell'export; non confonderlo con il runner QA05.
Aggiornamento successivo: controller/SDK autorizzati e installati inattivi, con
dry-run bloccato e controllo permessi/servizi in seconda sessione; credenziali,
quota e copia/restore R2 restano mancanti a quel checkpoint. Aggiornamento dopo
login: margine account osservato e bucket dedicato privato creato; accesso S3
ristretto, configurazione privata, prima copia/restore restano mancanti.

[Preflight del 12 ottobre](../qa/2026-10-12-vps-preflight-readonly.md): accesso
Tailscale e backup locale fresco osservati; restic non nel PATH amministrativo,
backup esterno/chiave non verificati e riavvio non eseguito. La disponibilità
della console è confermata dall'utente, non una prova di restore completa.

## Ledger iniziale

Alla stesura tutti i piani erano PLANNED; nessun implementatore era stato avviato.
Ogni implementazione aggiungerà una riga con piano, commit, test, review, gate e next.
Punto di partenza: G-PLAN confermato; QA01 è il primo piano senza prerequisiti live.
12 ottobre: scelte iniziali chiuse, QA01 pronto per il primo implementatore.

| Piano | Stato | Evidenza / review | Gate / next |
| --- | --- | --- | --- |
| QA01 | REVIEWED_LOCAL | Luna `5228dbf..a28ca04`; review Codex: 43 test mirati PASS, WebKit 16 pagine PASS, Chrome opt-in footer/readiness PASS. [Dettagli](../qa/2026-10-11-qa01-review.md) | Vecchio core FAIL conservato, cache Chromium assente, nessuna prova Linux/VPS; QA02 può iniziare |
| QA02 | REVIEWED_LOCAL | Luna `5c50417..3908a11`; core PASS su `5c50417` con Chrome opt-in; 20 candidate e diff sintetico; re-review Codex 28 test mirati PASS. [Dettagli](../qa/2026-10-11-qa02-review.md) | Nessuna baseline prodotto approvata; trust Mac same-UID non è enforcement Linux. QA03 può iniziare |
| QA03 | REVIEWED_LOCAL | Luna `fd06d07..97813d0`; browser HTTPS 4/4 PASS su `d1224c8`, FAIL storici conservati. Review Codex: 69 test mirati PASS su `97813d0`, adapter rivalida il report storico. [Dettagli](../qa/2026-10-11-qa03-review.md) | Ripresa dopo limite quota; log/export, output esterni e falsi PASS corretti. Nessun nuovo core/browser o prova Linux/live. G-VISUAL e gate umani aperti. QA04 locale può iniziare; remoto resta condizionato. |
| QA04 | TASK1–4_REVIEWED_LOCAL / CONTROLLER_INSTALLED_INACTIVE / REMOTE_BLOCKED | Task4 Luna `bae25fd`; review Codex: 15 file/96 PASS (6,83 s), payload/Git byte-match. Controller e 26 dipendenze installati inattivi, seconda sessione SSH17:50:46UTC. Dopo login: margine account osservato, bucket backup privato creato e vuoto. [Report](../qa/2026-10-11-qa04-review.md), [runbook](../operations/qa-vps-maintenance.md). | Selezione giornaliera, credenziali S3 ristrette/configurazione e R2 restore reali aperti. Nessun servizio/timer/reboot. Backup rinviato: non blocca il pilot temporaneo QA05; QA06 mock indipendente autorizzato. |
| QA05 | TASK0_REVIEWED / UNIT_BUILD_PASS_HISTORICAL / CDP_NATIVE_SECURITY_PASS / CHROMIUM_SITE_PASS / ROLLBACK_PASS / PERMANENT_BLOCKED | Storico `cd0552a`: unit1400PASS/3skip, buildPASS. [Task2 CDP/kernel](../qa/2026-10-15-qa05-cdp-task2-review.md) `d3d8553`:394QA PASS e1570test progetto PASS/3skip locali. Nuovo [pilot nativo](../qa/2026-10-15-qa05-cdp-native-pilot.md) `f118f5d`: una canary, gate sicurezza completi,16casi sito Chromium PASS/axe0, rollback esatto116. Vecchi esiti conservati. | Autorizzazione del singolo run esaurita. Nessuna nuova canary/suite implicita; gate evidence invariato. R2 rinviato per il pilot, necessario per permanente. WebKit/footer/readiness/Worker/visual e core aggiornato VPS ancora aperti; `completeCore:false`. |
| QA06 | TASK1_REVIEWED_LOCAL / REMOTE_BLOCKED | Luna `fddbfc8..a0e0610`; review Codex: 16 file/138 test PASS (7,16 s). [Report](../qa/2026-10-11-qa06-review.md) | Core/build NOT_RUN; Task2/G-AI bloccati da QA05. Nessun login/servizio/inferenza remoti; QA07 mock può procedere. |
| QA07 | TASK1_REVIEWED_LOCAL / REMOTE_BLOCKED | Luna `352ab39..21222a4`; review Codex: 19 file/168 test PASS (7,65 s). [Report](../qa/2026-10-11-qa07-review.md) | Core/build NOT_RUN; Task2 Git/delivery non avviato, live QA04/05/G-AI bloccati. QA08 mock indipendente può procedere. |
| QA08 | TASK1_REVIEWED_LOCAL / REMOTE_BLOCKED | Luna `04ce81a..d1df215`; review Codex: 23 file/197 test PASS (8,19 s). [Report](../qa/2026-10-11-qa08-review.md), [runbook](../operations/qa-unattended-runbook.md) | Nessun collaudo VPS/Mac-spento/telefono, notifica o timer. Task2 pilot bloccato da readiness QA04/QA05. |

## Checkpoint operativo — 12 ottobre, fine della coda locale indipendente

**Priorità aggiornata da Davide:** anticipare QA05 Task0 (pilot transitorio
isolato, test unitari e build reali) prima di completare QA04 R2. Il backup
resta aperto e necessario prima del runner permanente/unattended; questa
eccezione non chiude Q1 né autorizza pacchetti OS globali, timer o manutenzione.
Il bootstrap usa un archive del commit locale revisionato, senza push.

QA06/07/08 Task1 sono revisionati in mock; non chiudono i rispettivi piani live.
Il controller QA04 inattivo e SDK sono installati, non il runner QA05. Ultima
verifica SSH di quel checkpoint **19:08:12 UTC (21:08 Europe/Rome)**: Docker/Tailscale/backup locale
attivi, nessuna unità fallita; controller root-owned, `/etc/portfolio-qa` e unit
offsite service/timer assenti. Nessun push, merge, deploy sito o riavvio eseguito.

Storico: unit/build reali sullo SHA `cd0552a`;
[Task6](../qa/2026-10-14-qa05-observer-local-review.md) `7f69f1f` verificato
localmente,324QA PASS/zero skip anche nel preflight15ottobre. La
[terza canary](../qa/2026-10-15-qa05-third-canary.md) autorizzata è renderPASS,
ma l'osservatore non distingue i ruoli Chromium. Node e282campioni nella
finestra acquisiti; namespace separati provati, ruolo renderer no.
Gate sicurezza UNVERIFIED, sito NOT_RUN; policy rimossa e baseline116 esatta.
Rivalutare la fonte dei ruoli prima di altri tentativi: nessuna quarta canary
implicita. Il blocco è nell'osservatore, non un errore dimostrato del sito.
Il [piano CDP/kernel](../superpowers/plans/2026-10-15-qa05-cdp-process-roles.md)
è completato localmente: Task1 e Task2 implementati da un Luna6 alla volta,
review Codex e [verifiche Task2 indipendenti](../qa/2026-10-15-qa05-cdp-task2-review.md)
394QA PASS/zero skip e1570test progetto PASS/3skip preesistenti, commit `d3d8553`.
Ruoli CDP, identità kernel stabile e correlatore puro; argv non viene letto.
L'unico probe Chrome155 Mac resta OBSERVED, non prova Chromium153 Linux.
Quei risultati locali non autorizzavano da soli una nuova canary VPS.

**Checkpoint corrente15ottobre16:30UTC:** dopo autorizzazione esplicita separata,
il [pilot nativo CDP/kernel](../qa/2026-10-15-qa05-cdp-native-pilot.md) sullo SHA
`f118f5d` ha superato correlazione e controlli amministrativi indipendenti.
Evidence root0444 validata;16casi Chromium sintetici sito PASS, errori0/axe0.
Policy rimossa e baseline116esatta; due unit senza processi/cgroup residui,
servizi esistenti attivi e nessuna unit fallita. Report privato anche sulla VPS.
Il blocco renderer è chiuso per questo run, non retroattivamente per quelli
storici. Nessun'altra esecuzione autorizzata. Prossimo perimetro da concordare:
altre suite native/core aggiornato, prima del runner permanente e QA06–08live.
R2 è rimandato per il pilot; la coda seguente resta necessaria per l'attivazione
permanente, non per anticipare test. Nessuna equivalenza con accettazione umana.

Per l'attivazione permanente:

1. **Login/consumo verificati e bucket privato creato** il 12 ottobre:
   dashboard 7,86 MB totali / 0 USD; `vps-portfolio-qa-backups` Standard,
   vuoto, Public Access Disabled. Restano accesso S3 ristretto al solo bucket
   e inserimento credenziali da parte di Davide, senza valori in chat.
2. QA04 configurazione/init condizionale del repository nuovo, export e restore
   hash-match reali; completare selezione/refresh giornaliero prima del timer.
3. QA05 implementazione/provisioning/pilot e trasferimento SHA concordato, soltanto
   dopo readiness reale; Core/build/browser nello snapshot sintetico isolato.
4. QA06 Task2 auth/modello/sandbox reali; QA07 Task2 Git/delivery e wiring
   dell'inspector trusted prima di qualunque correzione reale. Non sono già svolti.
5. QA08 Task2 collaudo disconnessione/interruzioni/consultazione reale e baseline
   Linux approvate; nessuna equivalenza con accettazione umana del sito.

Passi manuali: [runbook backup](../operations/qa-vps-maintenance.md#prossimi-passaggi-operativi--checkpoint-del-12-ottobre).
Ultimi risultati:394QA locali PASS/zero skip e1570progetto PASS/3skip preesistenti;
pilot VPS16casi Chromium sito PASS. Sono prove distinte, non un core completo
verde sull'HEAD corrente della VPS; QA06–08 restano solo revisionati in mock.

QA01 distingue il vecchio FAIL del controllo Tab WebKit dalla causa diagnosticata
e dagli audit successivi. Ruling: Option-Tab solo su WebKit/darwin, senza ridurre
assertion o modificare UI, in base a prove su HTML neutro e route reale.
Le verifiche mirate non sono un core completo verde sull'HEAD più recente.

Promemoria da ripetere finché Davide dichiara chiusi i punti: design/contenuti;
dominio/rotte e privacy; prove reali; bucket privati, protezioni, eventuale migrazione
messaggi e staging da autorizzare/accettare. Nessun piano qui chiude H1–H5/C1–C5.
