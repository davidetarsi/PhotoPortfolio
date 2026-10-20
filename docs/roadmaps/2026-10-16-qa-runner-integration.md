# QA VPS — dal pilot all'integrazione dei moduli

Roadmap operativa approvata da Davide il 16 ottobre 2026. Fonte tecnica:
[QA01–QA08](2026-10-11-autonomous-qa-execution-index.md),
[spec VPS](../superpowers/specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../qa/2026-10-11-autonomous-qa-contracts.md) e
[moduli QX implementati](2026-10-15-quality-coverage-index.md).
Questa roadmap riordina il lavoro esistente; non sostituisce i vincoli di sicurezza.

## Punto di ripresa esplicito — 19 ottobre

- **P3 locale terminato**, commit `c88816a`. I suoi test sono conformance con fixture, non un collaudo remoto; distinguerli dal successivo pilot operativo.
- **Codice P2 nativo revisionato:** [piano](../superpowers/plans/2026-10-18-qa-runner-p2-native.md) e [review](../qa/2026-10-18-qa-runner-p2-native-review.md). Task1 observer/comando/barriera e Task2 contesto/adapter/entrypoint/template sono candidati locali, non installati. Ultimo covering38 test/5file, adapter9 riconfermati dopo correzione umask; conteggi sovrapposti.
- **P3 remoto — singolo pilot completato, non core completo:** consenso specifico agli11file ricevuto, trasferimento riuscito; prepare e canary/isolamento PASS, sito FAIL con4errori (3clic ostruiti dal banner preview e1timeout ripristino scroll Fotografia). Esito nativo UNVERIFIED, rollback/postflight PASS;22artefatti raccolti e hash revisionati. [Report finale](../qa/2026-10-19-qa-runner-p3-chromium-pilot.md). Nessun retry, test in background, fix sito o attivazione permanente; autorizzazione single-run consumata. [Piano](../superpowers/plans/2026-10-18-qa-runner-p3-chromium-pilot.md).
- **Blocco operativo verificato in sola lettura:** systemd255/cgroup2 e runtime esistono, ma account `portfolio-qa`, controller/unità e directory permanenti non sono predisposti. QA04 offsite/restore/readiness non è dimostrato. Nessuna installazione è avvenuta con questo preflight.
- **Dopo P2:** packet concreto di installazione/verifica e chiusura QA04; poi P3 reale (core/extended/QX secondo i prerequisiti) e P4 disconnessione. Un pilot temporaneo già autorizzato può essere valutato separatamente; non diventa un runner permanente senza QA04.
- Le attese tecniche non sono nuovi compiti umani: il controller prosegue il codice consentito. Si ferma solo al gate operativo effettivo, indicando la singola azione/autorizzazione mancante. Il registro finale della sessione aggiorna cosa è stato realmente consegnato.
- [Checkpoint P3](../qa/2026-10-18-qa-runner-p3-preflight.md): Task1/Task2 del pilot conclusi con esito parziale negativo del sito. Non ripetere trasferimento/seal/canary: seguire diagnosi preview/scroll e gate permanenti P2/QA04; altri moduli P3 e P4 restano da collaudare.

## Metodo e obiettivo

### Riparazione locale20ottobre — non sostituisce il pilot Linux

Il [piano locale preview/scroll](../superpowers/plans/2026-10-20-qa-preview-navigation-scroll.md)
ha consegnato il fix del banner (incluso il caso dopo scroll) e la regressione
browser opt-in revisionata. Chrome locale: smoke20pagine PASS, negativo conservato,
build PASS. Il timeout fotografico Linux non è riprodotto e restaUNKNOWN;
il primo `npm test` completo era FAIL sul test limite10001file, che passava15/15 in isolamento.
Non sono stati indeboliti timeout o assert. Vedi
[review e limiti delle evidenze](../qa/2026-10-20-qa-preview-remediation-review.md).
Nessuna nuova VPS autorizzata o eseguita; P2/P3/P4 aperti come sopra.

Il [successivo piano sul test instabile](../superpowers/plans/2026-10-20-qa-seal-inventory-test-stability.md)
è implementato e revisionato: fixture reale10001file preparata in batch di massimo32,
senza cambiare produzione, limiti, timeout o worker. Due full `npm test` consecutivi
PASS:1859test passati/4skip ciascuno; focused15/15. La preparazione misurata costa
circa56%in meno, non è prova di stabilità assoluta sotto qualsiasi carico.
[Review e log](../qa/2026-10-20-qa-seal-inventory-stability-review.md).
Il timeout scroll Linux rimane aperto e non viene chiuso dal verde locale.

Consegna report chiusa il20ottobre: consenso specifico ricevuto; Luna ha copiato
il solo Markdown nella evidence privata VPS con rilettura SHA256/size e permessi
0600 concordanti. JSON/screenshot e manifest invariati. Vedi
[ricevuta di consegna](../qa/2026-10-20-qa-runner-p3-report-delivery.md).

Un agente **Luna 6 per punto**, uno alla volta; Codex scrive/aggiorna il piano e
revisiona codice/evidenze prima del punto successivo. Le correzioni tornano allo
stesso agente. Nessun reviewer aggiuntivo, né cambio modello implicito. Codex non
esegue le operazioni sulla VPS. Handoff brevi e letture selettive dei documenti.

Obiettivo: avvio autenticato di un commit autorizzato, test isolati, report privati
consultabili e lavoro che continua senza Mac/SSH. Nessun sito pubblicato, AI,
dashboard, nuovo endpoint pubblico, webhook o timer QA necessario per questa V1.
Una suite funzionante può segnalare difetti del sito: non si cambia il sito o il
test per far apparire verde il report.

## Sequenza e criteri di uscita

| Punto | Consegna e riferimento | Dipendenze / completamento | Stato |
| --- | --- | --- | --- |
| P1 — Affidabilità unit/build | [Piano mirato](../superpowers/plans/2026-10-16-qa-runner-p1-unit-reliability.md): pending suite correttamente contate; diagnosi e correzione causale dell'exit1 storico | Regressioni, unit/build Linux validate ed exit reale coerente; causa del vecchio exit1 chiarita/corretta. Un replay del JSON non sostituisce il processo reale. | IN CORSO: pilot corrente unit/build PASS; causa exit1 storico UNKNOWN |
| P2 — Runner minimo stabile | Fondamenta e controller locali revisionati ([126 test](../qa/2026-10-18-qa-runner-p2-controller-review.md)); binding nativo locale implementato e [review approvata sul candidato](../qa/2026-10-18-qa-runner-p2-native-review.md), commit `fe60264` e `6993982`. Task2 crea entrypoint, adapter e unit candidata; nessuna installazione. | Verifica locale non chiude P1 storico UNKNOWN, né dimostra ownership/readiness, isolamento, recovery o disconnessione reali. QA04 e packet nativo restano necessari. | CODICE LOCALE REVISIONATO / P2 OPERATIVO APERTO |
| P3 — Integrazione e collaudo moduli | [Piano locale](../superpowers/plans/2026-10-18-qa-runner-p3-local-integration.md), [review locale](../qa/2026-10-18-qa-runner-p3-local-review.md) e [pilot Chromium reale](../qa/2026-10-19-qa-runner-p3-chromium-pilot.md). | Canary/isolamento PASS, sito FAIL attendibile, rollback PASS. Binding permanente, altri runtime/moduli, provenienza Git QX4/QX5 e baseline golden restano necessari. | PILOT CHROMIUM PARZIALE FAIL; CORE/EXTENDED/QX COMPLETI APERTI |
| P4 — Disconnessione e consegna | QA08 deterministico: avviare, disconnettere soltanto SSH di lancio, riconnettere allo stesso runId/SHA, recuperare report Markdown protetto e provare recovery/serialità. | P2 operativo + prove P3 reali; core verde se il sito passa, altrimenti FAIL attendibile. Consultazione umana da telefono da confermare, non simulare. | NON ESEGUITO |

L'agente del punto prepara le sottofasi locali e remote con gate separati. Un
blocco umano non impedisce codice/test locali indipendenti; non permette però
installazioni o prove remote diverse da quelle approvate. Prima di ciascun punto
successivo Codex dettaglia il piano usando le interfacce effettivamente consegnate,
evitando quattro piani speculativi sulle parti ancora da implementare.

### Backup: dipendenza operativa, non modulo di test

QA04 resta prerequisito concordato per l'attivazione **permanente**: prima copia
cifrata esterna, ripristino del singolo archivio con hash e readiness recente.
Il bucket privato dedicato è stato creato; le credenziali S3 sono ancora da creare
e inserire privatamente da Davide, insieme alla copia operativa della password
Restic. Nessun segreto in chat o nei job di test. Verifica quota/budget prima upload.
Timer export giornaliero non necessario al primo collaudo manuale, né timer QA.

I pilot temporanei già autorizzati sono distinti: nuove prove remote richiedono
pacchetto/hash/target revisionati. Nessun sudo sul Mac, nessun SSH come root;
privilegi esclusivamente nel comando remoto approvato e per gli esatti target.
AppArmor, pacchetti OS, riavvii e nuove policy non sono autorizzati implicitamente.

## Stato iniziale verificato

- Ultimo pilot `2f6432a`: build PASS; 1694 assertion passate,0 fallite,3 skip
  allowlistati. Manifest BLOCKED: unit UNVERIFIED, exit1 non spiegato, quattro
  suite core non eseguite. [Evidenze](../qa/2026-10-16-qa05-portable-unit-build-pilot.md).
- `normalizeUnitReport` ignora2suite pending nel totale405=403passate+2pending.
  Correggerlo non autorizza a reinterpretare un exit1 come PASS.
- Runtime Node/Chromium e componenti locali esistono; il runner permanente non è
  pronto da accendere. Le fondamenta `prepare-job`/`provision-plan` sono state
  revisionate; il controller locale è revisionato (126 test mirati). Il binding nativo,
  l'egress controllato e le prove VPS restano mancanti e non autorizzano avvio.
- QX0–QX6 implementati localmente; conservare rilievi browser, CLS e SEO e golden
  non approvati. La correttezza della suite e quella del sito sono criteri separati.
- P3 locale: `buildModulePlan` espone prerequisiti osservati senza esecuzione; il
  conformance harness usa child/identità finti e report sintetici. È evidenza
  `LOCAL_MOCK`, non certifica il sito o l'ambiente remoto. QX4/QX5 restano bloccati
  per la snapshot senza `.git`; P4 resta non eseguito. Vedi [review P3](../qa/2026-10-18-qa-runner-p3-local-review.md).

## Avanzamento al 18 ottobre

- Conteggio pending corretto e revisionato nel commit `7bb1f2f`; exit nonzero
  continua a escludere PASS.
- Close raw del processo conservato nei log privati (`e86ec4c`); reporter standard
  aggiunto al JSON (`fe5333b`) per rendere visibili anche gli errori non gestiti.
  Regressioni mirate: 5 file, 65 test passati; non sono un core completo.
- Causa dell'exit Linux storico ancora UNKNOWN: una fixture sintetica dimostra
  il limite del reporter JSON, non attribuisce la causa del vecchio run.
  [Report diagnostico](../qa/2026-10-16-qa-runner-p1-review.md).
- Il pacchetto revisionato del candidato immutabile `fe5333b` è stato usato nel
  singolo pilot temporaneo Task6. La raccolta Task7 ha recuperato i sette file:
  prepare PASS; unit PASS (1715 passate, 0 fallite, 3 skipped; raw close code0,
  signal null); build PASS. Chromium, WebKit, footer e readiness-contract sono
  BLOCKED perché il runtime browser non è provisionato; stato core BLOCKED e
  launcher exit2. Queste suite appartengono al gate P3, non ai criteri P1.
  Il pilot non spiega l'exit1 del vecchio run, che resta UNKNOWN. Nessun run
  aggiuntivo, runner permanente o push/deploy.

## Pilot temporaneo Task6 — 18 ottobre

- Candidato `fe5333b`, UUID temporaneo autorizzato: prepare exit0 e marker PASS;
  un solo run è terminato con systemd `Result=exit-code`, status2. Il postflight
  ha confermato PID/cgroup assenti, cap osservati e servizi invariati. I picchi
  memoria disponibili non dimostrano né suggeriscono da soli una causa.
- Il primo trasferimento dei sette file è fallito per timeout; il successivo
  recupero Task7 è riuscito in una directory nuova dopo verifica dei percorsi,
  file regolari/link count/hash e quiet. La vecchia copia vuota da 0 byte è stata
  preservata. I payload confermano unit/build PASS e quattro suite browser/core
  BLOCKED per runtime non provisionato; exit2 è coerente con lo stato BLOCKED.
- Unica diagnosi successiva: VPS raggiungibile; run finito 09:58:35Z
  (11:58:35 CEST), SSH alle 12:48:25 CEST con uptime circa 35 minuti, quindi boot
  stimato verso 12:13 CEST (~15 minuti dopo il run, precisione approssimativa).
  Davide riferisce di non aver riavviato la VPS e di aver ricevuto dal provider
  verso le 11:50 un'e-mail con avviso di riavvio imminente; attribuisce quindi
  il reboot al provider. E-mail non verificata autonomamente. L'orario stimato è
  coerente; il riavvio non viene attribuito ai test, senza inferire il motivo
  tecnico o escludere altre cause non analizzate. Docker e
  Tailscale VPS attivi; il client Tailscale Mac non ha restituito stato parsabile.
  Nessun journal o altra sorgente consultati. Causa exit1 storico UNKNOWN; P1
  resta aperto. Il log unit contiene l'output di una fixture del runner visual
  (50 skip in modalità compare), non una prova del modulo visual; le suite
  opzionali visual e worker risultano NOT_RUN.
- Report versionato aggiornato: [diagnostica P1](../qa/2026-10-16-qa-runner-p1-review.md).
  Esiti, hash e limiti nel report privato SDD `task-7-report.md`. Nessun fix,
  P2, runner permanente, cleanup o modifica a servizi/policy.

## Cosa resta a Davide

Per la pipeline: creazione/custodia e inserimento sicuro delle chiavi R2, eventuali
permessi infrastrutturali non già approvati, accettazione dei riferimenti visivi e
conferma della consultazione reale da telefono. Non serve scegliere nuovamente
backend, budget, retention o modalità di avvio già approvati.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging. Per l'esecuzione
P3 reale restano inoltre aperti binding/observer nativi, sandbox/runtime/egress,
provenienza Git QX4/QX5, golden visuale e readiness/restore remoto. P4 è da iniziare.
