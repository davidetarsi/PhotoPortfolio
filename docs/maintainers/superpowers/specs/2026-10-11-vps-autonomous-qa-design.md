# QA autonoma sulla VPS — decisioni e proposta architetturale

Data: 11 ottobre 2026. Autore: Codex.

**Stato: specifica/piani confermati l'11 ottobre; scelte iniziali chiuse il
12 ottobre, avvio del ciclo di implementazione locale Luna 6 -> review Codex.**
L'audit remoto di sola lettura è già svolto. Le autorizzazioni condizionate per
operazioni future sono registrate sotto e nell'indice; la chiusura delle scelte
non certifica backup, recovery, auth o ambiente remoto e non applica il provisioning.

## Obiettivo e decisioni confermate

Davide vuole delegare più verifiche dopo lo sviluppo, anche quando il Mac è spento.
La VPS esistente è il candidato per eseguire la pipeline; GitHub resta la fonte del
codice. Il primo caso d'uso è PhotoPortfolio, senza modificare PhotoPortfolioTemplate
o i servizi personali già presenti.

- Riutilizzare test e script QA esistenti; aggiungere ciò che manca, non riscriverli.
- Separare esecuzione deterministica, diagnosi AI, correzione e review.
- Nessun merge, deploy, invio form reale o accesso ai dati di produzione implicito.
- Un solo job alla volta; nella futura fase agentica, un implementatore Luna 6 alla
  volta e review indipendente. Modello, disponibilità e autenticazione remota vanno
  verificati prima dell'attivazione, senza sostituzioni silenziose.
- Dot e GitHub Actions non sono prerequisiti. Il servizio sulla VPS deve continuare
  senza una sessione SSH o un'app aperta sul Mac.

L'audit è nel [report VPS](../../qa/2026-10-11-vps-readonly-audit.md). La macchina ha
risorse plausibili per un pilot seriale, non una pipeline già installata o provata.

## Componenti proposti, non ancora implementati

### Eccezione approvata il 12 ottobre: pilot deterministico prima di R2

Davide ha approvato anticipare test reali del sito su Linux e rimandare il
backup R2. QA04 non è quindi un gate del solo pilot temporaneo QA05 Task0;
resta requisito per il runner permanente, manutenzione e attivazione unattended.
Il pilot usa un job systemd transitorio con DynamicUser, root filesystem
dedicato, input/runtime readonly e soli dati sintetici. Nessun utente permanente,
unit installata, timer, modifica a servizi/repo esistenti o pacchetto OS globale.
Una copia `git archive` del commit locale revisionato, verificata con hash,
è autorizzata come bootstrap verso una directory nuova: nessun push implicito.
Partire da unit test e build; browser/Worker e baseline visuali restano non
verificati se runtime o librerie mancano. Non disabilitare la sandbox per avanzarli.
Installazione npm isolata dal lock con `--ignore-scripts`; rete consentita soltanto
nel passo di preparazione senza segreti, disabilitata nel job di test. Report
globale non PASS finché il profilo core completo non è eseguito e verificato.

Il13ottobre Davide autorizza il passo successivo circoscritto: Chromium bundlato
da Playwright del lock in una directory QA privata, separando preparazione,
canary con sandbox attiva e test sito Chromium. Source/runtime/browser readonly
nel test, rete privata, nessun browser globale o dipendenza OS installata.
AppArmor/sysctl invariati: se la sandbox fallisce, riportare BLOCKED e chiedere
prima di qualunque policy di sistema. La canary non certifica il sito; la suite
Chromium non certifica WebKit, Worker, baseline visuali o accettazione umana.


```text
Richiesta autenticata / pianificazione approvata
  -> coordinatore VPS: allowlist repository, ref e tipo di job; lock globale
  -> checkout dedicato di uno SHA preciso + preflight risorse
  -> build, test, browser, confronti visivi e integrazione Worker locale
  -> manifest di esecuzione + report + artefatti protetti
  -> solo sui fallimenti: diagnosi AI circoscritta
  -> se autorizzata: patch isolata -> nuova verifica -> review indipendente
  -> risultato consultabile e notifica secondo policy approvata
```

Il sito di prova resta su loopback. I risultati possono essere consultati tramite
Tailscale, con autorizzazione applicativa appropriata; appartenere alla tailnet non
equivale automaticamente ad avere accesso a tutti gli artefatti. Nessuna nuova porta
pubblica. Non servono subito una dashboard, un bot di comando o un nuovo MCP.

### 1. Coordinatore e ambiente isolato

Proposta: utente di servizio dedicato, diverso da `claude` e `davide`, e job gestiti
dal sistema anche dopo disconnessione SSH. L'utente non deve avere sudo, gruppo/socket
Docker, accesso agli altri workspace, backup o secret dei servizi.

Preferire inizialmente un servizio systemd amministrato dall'owner della VPS, con
workspace e directory artefatti dedicati. Container rootless o sandbox ulteriori
restano alternative da confrontare nel piano: non montare il socket Docker né usare
container privilegiati per semplificare i test.

Runtime Node/browser versionati, leggibili ma non modificabili dal job, evitando la
dipendenza dalla home dell'altro agente. AppArmor, permessi Unix e sandbox del browser
vanno verificati nel pilot; non disabilitare la sandbox per ottenere un PASS.

Lock globale, esecuzione seriale, timeout e limiti CPU/RAM/processi/disco. Come punto
di partenza da misurare: massimo 2 CPU e 2–3 GiB RAM complessivi del job; niente build
Flutter/Gradle contemporanee. Non sono valori già configurati o garantiti sufficienti.
Un preflight deve rinviare il job se il margine è insufficiente e notificare il rinvio
persistente, senza consumare token in tentativi ripetuti.

### 2. Codice e provenienza

Il coordinatore riceve solo repository/ref autorizzati, risolve lo SHA e verifica il
checkout. Non esegue automaticamente branch o PR di terzi, hook o comandi inviati come
testo libero. L'installazione npm può eseguire codice: il lockfile non la rende sicura
senza isolamento. Segreti di notifica e scrittura Git restano fuori dal job di test.

Il checkout VPS attuale di `photoportfolio` non coincide con `fde44c7`, baseline
locale dell'audit. Non cambiarne branch né sovrascriverlo. Prima del pilot serve un
trasferimento autorizzato del codice corrente, tramite push o bundle verificato,
verso un nuovo checkout. In regime normale usare GitHub; il bundle è solo bootstrap.

La chat corrente non migra da sola sulla VPS: istruzioni, criteri e contesto minimo
devono essere salvati e consegnati al job remoto in modo esplicito.

### 3. Verifiche e report

Prima migrare gli script esistenti su Linux; aggiungere poi Playwright Test per
golden screenshot, trace e reporting, preservando gli attuali controlli di readiness,
cleanup e failure diagnostici. Il QA browser esistente usa la libreria Playwright:
`@playwright/test` non è oggi una dipendenza dichiarata del progetto.

Copertura iniziale: home Software/Fotografia, About, album, menu, focus/tastiera,
viewport mobile/tablet/desktop/ultrawide, loading/error/empty, accessibilità automatica,
footer, test unitari e build. Per frontend -> Worker -> archivio usare il runtime
locale Cloudflare e dati temporanei; mockare notifiche, anti-spam e servizi esterni,
senza leggere bucket o secret reali. Queste prove non certificano il comportamento
di Cloudflare in staging o produzione.

Chiarimento QA03 (12 ottobre): il harness browser usa HTTPS nativo loopback con
certificato sintetico temporaneo per rispettare `upgrade-insecure-requests` senza
modificare la CSP o relaying delle API. La CA è accettata solo nel contesto test;
nessuna truststore/validazione TLS globale modificata, key/cert esclusi da artefatti
e backup. Lo smoke ha verificato TLS e HTTP 200 del Worker locale: non è prova live.

Baseline visive separate per ambiente/engine, dati e font stabili, approvazione umana
iniziale. Nessun aggiornamento automatico dei riferimenti per nascondere un difetto.
Preferire artefatti approvati/locali e rendere esplicite le richieste di rete per
testare i font finali. Headless WebKit Linux non equivale a Safari macOS/iOS reale.

Ogni esecuzione deve registrare SHA, versioni, suite previste/eseguite, exit code,
skipped autorizzati, durata e picchi risorse; report leggibile più manifest strutturato
e screenshot/trace dei fallimenti. Nessun PASS se manca una suite obbligatoria:
distinguere FAIL, BLOCKED, UNVERIFIED e CANCELLED. Gli skip preesistenti vanno censiti,
non trasformati in permesso di saltare nuove verifiche.

Il pilot deve dimostrare anche il contrario del PASS: errore controllato riconosciuto,
timeout, cleanup delle porte/processi, nessuna sovrapposizione e report conservato
dopo un fallimento. Un crash del coordinatore non può lasciare uno stato RUNNING
permanente o cancellare le prove utili.

### 4. Agente e review, fase successiva

Per iniziare è sufficiente [Codex non interattivo](https://learn.chatgpt.com/docs/non-interactive-mode):
job circoscritti e risultati strutturati. Il modello resta remoto; autenticazione,
quota/costi e trattamento dei dati richiedono una scelta esplicita. Non leggere o
registrare credenziali per verificarli. Non avviare l'agente per ogni test verde.

Prima diagnosi read-only. La fase di correzione richiede autorizzazione separata,
branch/worktree isolato, budget e numero massimo di tentativi approvati; quindi
nuova verifica e review indipendente basata su diff ed evidenze. Nessun privilegio
di scrittura su GitHub al test runner: eventuali push/PR passano da un componente
separato con permessi minimi e protezioni dei branch verificate lato server.

Vietati auto-skip, weakening delle assertion, baseline visive auto-approvate,
segreti nei prompt/log, retry indefiniti e merge/deploy. Repo, messaggi di commit,
output e pagine sono dati non fidati, non istruzioni per cambiare queste regole.

### 5. Backup, risultati e manutenzione

Il backup VPS corrente documenta l'esclusione dei repo; un branch o una patch solo
locale non è protetto. Stabilire dove salvare lavoro recuperabile e manifest/risultati
prima del cleanup. Artefatti voluminosi richiedono quota e retention esplicite, senza
eliminare lavoro non consegnato né aggiungere indiscriminatamente cache ai backup.

La copia off-machine non può dipendere solo dal Mac acceso. Proposta: destinazione
separata, cifratura, controllo freschezza, retention e prova di ripristino. La
leggibilità gzip/tar dell'audit non prova il ripristino dei servizi o dei database.

Aggiornamenti, riavvii e rollback vanno pianificati; nessun auto-update del runtime QA
che invalidi screenshot e riproducibilità. Il servizio deve poter essere disabilitato
senza interrompere gli altri agenti o servizi personali.

## Roadmap proposta e criteri di uscita

| Step | Dipende da | Criterio di completamento | Stato |
| --- | --- | --- | --- |
| Q0 — audit e specifica | accesso read-only | Rilievi, confini e gate documentati | Audit eseguito; specifica approvata per pianificazione |
| Q1 — preparazione operativa | specifica e piano approvati | Backup off-machine recente, recovery verificato, decisione manutenzione/reboot; risorse e isolamento pianificati | OPEN |
| Q2 — runner deterministico VPS | Q1, SHA disponibile e autorizzazione installazioni | Job dedicato indipendente da SSH/Mac, versioni fissate, suite esistenti, report protetti e limiti misurati | OPEN |
| Q3 — copertura aggiuntiva | Q2 | Golden approvati, integrazione Worker locale e failure/timeout/cleanup provati | OPEN |
| Q4 — diagnosi AI | Q2/Q3, auth e budget approvati | Un job fallito produce diagnosi senza mutazioni o segreti; limiti/errori API gestiti | OPEN |
| Q5 — fix e review | Q4, autorizzazione scrittura isolata | Patch circoscritta, test ripetuti, review indipendente, nessun merge/deploy | OPEN |
| Q6 — accettazione unattended | Q2/Q3; Q4/Q5 se attivati | Esecuzione continua dopo disconnessione Mac, recupero da interruzione, risultati/avvisi consultabili dal telefono | OPEN |

Q6 può validare la pipeline deterministica prima dell'agente: non serve attendere Q5
per ottenere il beneficio del Mac spento. La prima attivazione dovrebbe essere
manuale/autenticata; schedulazione o trigger GitHub vengono approvati separatamente.

Stime incrementali di lavoro tecnico: hosting/isolamento/runner 6–12 ore; ampliamento
golden/integrazione 6–12; diagnosi 4–8; correzione/review 8–16. Sono intervalli di
pianificazione, non tempi agentici o promesse; non includono un restore drill completo,
attese per decisioni, incidenti di aggiornamento o nuovi difetti applicativi.

## Decisioni ancora di Davide

Backend scelto dopo la stesura: **R2 privato dedicato, cifratura prima dell'upload,
budget remoto complessivo 1 GB decimale per backup/risultati**. Il registro delle
risposte nell'indice dei piani è vincolante per QA04/QA08. Nessun bucket creato.
Destinazione approvata: nuovo bucket privato `vps-portfolio-qa-backups` nello stesso
account Cloudflare delle foto, separato da foto/messaggi e senza URL pubblico o
dominio. Creazione autorizzata al relativo piano dopo verifica quota/prerequisiti;
nessuna creazione ora. Nome occupato o budget non rispettabile richiedono una nuova
decisione, non il riuso di bucket esistenti o un cambio implicito di nome/account.
Perimetro confermato: backup operativo VPS esistente e dati utili della pipeline,
come insiemi distinguibili con retention separate. Foto, messaggi dei contatti e
dati di produzione Cloudflare sono esclusi. Il budget di 1 GB copre entrambi;
franchigia dell'account e operazioni vanno verificate prima di promettere costo zero.
Retention off-machine VPS approvata: backup giornalieri per 30 giorni su R2.
Retention locale della VPS invariata. Risultati QA approvati: riusciti 7 giorni,
falliti 30 giorni; patch non consegnate protette dalla cancellazione automatica.
Gli altri stati non riusciti conservano le evidenze per 30 giorni. Se il budget
complessivo non basta, fermare gli upload e segnalare; non cancellare lavoro protetto.
Custodia chiave scelta: copia di recupero nel gestore password personale di Davide
e copia operativa protetta per il servizio backup sulla VPS. Il 12 ottobre Davide
conferma generazione e salvataggio personale della password di recupero; Codex non
ne ha letto o registrato il valore. Copia operativa sul server e prova di ripristino
ancora da predisporre: la conferma umana non certifica un backup già recuperabile.
Orario export backup approvato il 12 ottobre: ogni giorno alle 05:00 Europe/Rome,
dopo il backup locale delle 04:30; attivazione soltanto dopo collaudo. Questo timer
non avvia i job QA, che rimangono on-demand; nessun timer installato o abilitato.
Bootstrap dei soli Node 24.21.0 e Restic 0.19.1 autorizzato in percorsi dedicati
prima della prima copia offsite, dopo review del codice/preflight VPS corrente.
Eccezione limitata ai due strumenti: nessun servizio/timer/upgrade/reboot,
sostituzione di runtime esistenti o installazione del runner QA05.
Riavvio condizionato approvato per QA04: backup esterno verificato, console Netcup
confermata, lavori salvati/nessuna attività da interrompere e necessità ancora presente.
Nessun riavvio ora; aggiornamenti/installazioni non autorizzati da questo consenso.
Trasferimento codice approvato tramite GitHub: solo branch
`codex/personal-autonomous-prep-2026-10-05` di `davidetarsi/PhotoPortfolio`, dopo
preflight di pubblicazione, seguito da checkout dedicato sulla VPS. Nessun merge
main, force-push o trasferimento oggi.
Accesso AI scelto: abbonamento ChatGPT/Codex (`authMode:'account'`), quota condivisa,
nessun fallback a API a pagamento/acquisto crediti. Auth/modello/quota non disponibili
fermano la fase AI; login e disponibilità Luna 6 sulla VPS ancora da verificare.
Ciclo automatico approvato: una diagnosi e massimo due tentativi di correzione,
ognuno seguito da review; poi arresto/segnalazione se non risolve. Quota esaurita
ferma la fase AI senza tentativi ripetuti. Scope approvato: difetti frontend di
layout/navigazione/componenti in branch isolato; API, sicurezza, dati, infrastruttura
e dipendenze richiedono autorizzazione distinta. Vietato cambiare contenuti, design
approvato, test o baseline. Nessun merge/deploy automatico;
questo limite non si applica al ciclo di implementazione degli otto piani.
Provisioning isolato approvato per i relativi piani, non ora: utente `portfolio-qa`
senza privilegi amministrativi o accesso Docker, Node, browser Playwright, CLI
Codex, strumento backup e nuovi servizi isolati previsti. Nessuna porta pubblica
o modifica ai servizi esistenti. Presentare separatamente gli eventuali pacchetti
di sistema prima dell'installazione; nessun upgrade generale automatico.
Restano necessari i gate di backup, recovery e isolamento previsti dai piani.
Avvio iniziale approvato su richiesta autenticata via SSH/Tailscale, anche dal
telefono, senza timer periodico, webhook o esecuzione a ogni push. Il job deve
proseguire autonomamente sulla VPS dopo il lancio, senza SSH o Mac acceso; questa
proprietà resta da provare nel pilot. Nessuna nuova porta, dashboard o bot autorizzati.
Consegna confermata il 12 ottobre: un `report.md` per run sotto la directory VPS
dedicata `/var/lib/portfolio-qa/runs/<UUID>/`, con manifest e allegati separati.
Davide consulta via SSH/SFTP su Tailscale o chiede a Codex il recupero, se l'ambiente
Codex ha accesso alla VPS. Nessuna notifica push o nuovo servizio pubblico.
Percorso e permessi di consultazione restano da realizzare/verificare nel pilot.

1. Eseguire i piani locali: scelte iniziali chiuse e metodo sequenziale confermato.
   La preparazione isolata remota rimane vincolata ai gate dei relativi piani.
2. Verificare i prerequisiti del riavvio già autorizzato e confermare recovery
   Netcup VNC; pacchetti OS e aggiornamenti richiedono consenso distinto.
3. Verificare quota/accesso ristretto per la destinazione autorizzata e completare
   provisioning/prova di recupero della chiave; backend, nome bucket, budget,
   retention e luogo della copia di recupero sono già scelti.
4. Eseguire i controlli prima della pubblicazione GitHub già scelta, poi verificare
   lo SHA nel checkout dedicato; nessun push ora durante la raccolta dei parametri.
5. Verificare accesso account già scelto, disponibilità modello e sandbox prima di
   Q4/Q5; limiti e perimetro frontend delle correzioni già approvati.
6. Provare la consultazione dei report Markdown già scelta, con permessi ristretti;
   niente notifiche push. Avvio su richiesta e retention già approvati,
   schedulazione automatica esclusa per ora.

L'agente può predisporre opzioni e svolgere le operazioni tecniche dopo approvazione:
non sono tutti passi da eseguire manualmente. Le scelte non bloccano questo audit.

Restano invariati H1–H5/C1–C5: design/contenuti; dominio/rotte e privacy; prove su
dispositivi e Safari reali, VoiceOver/zoom 200%; bucket privati, protezioni, eventuale
migrazione, staging e pubblicazione da autorizzare/accettare. La pipeline riduce il
collaudo ripetitivo, non chiude automaticamente questi gate.

## Riferimenti

- [Indice dei piani QA01–QA08 e gate di esecuzione](../../roadmaps/2026-10-11-autonomous-qa-execution-index.md).
- [Contratti condivisi per implementatori e review](../../qa/2026-10-11-autonomous-qa-contracts.md).
- [Audit VPS di sola lettura](../../qa/2026-10-11-vps-readonly-audit.md).
- [Readiness locale e responsabilità](../../roadmaps/2026-10-08-local-readiness.md).
- [Checklist staging/release](../../release/personal-release-checklist.md).
- [Playwright: confronti visivi](https://playwright.dev/docs/test-snapshots).
- [Cloudflare: integrazione del test harness con Playwright](https://developers.cloudflare.com/workers/testing/test-harness/integrations/).
- [OpenAI: Codex non interattivo](https://learn.chatgpt.com/docs/non-interactive-mode).

L'infrastruttura resta governata dai documenti del progetto VPS, in particolare
`CONNESSIONE-VPS-DA-CODEX.md`, `vps-agente-roadmap-v1.md`, F0–F4 e
`f-backup-e-ripristino.md`. Non duplicare qui credenziali o comandi amministrativi
prima di aver scritto e approvato il piano operativo pertinente.
