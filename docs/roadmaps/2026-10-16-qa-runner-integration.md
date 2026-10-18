# QA VPS — dal pilot all'integrazione dei moduli

Roadmap operativa approvata da Davide il 16 ottobre 2026. Fonte tecnica:
[QA01–QA08](2026-10-11-autonomous-qa-execution-index.md),
[spec VPS](../superpowers/specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../qa/2026-10-11-autonomous-qa-contracts.md) e
[moduli QX implementati](2026-10-15-quality-coverage-index.md).
Questa roadmap riordina il lavoro esistente; non sostituisce i vincoli di sicurezza.

## Metodo e obiettivo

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
| P1 — Affidabilità unit/build | [Piano mirato](../superpowers/plans/2026-10-16-qa-runner-p1-unit-reliability.md): pending suite correttamente contate; diagnosi e correzione causale dell'exit1 | Test di regressione, exit reale coerente e prova Linux sul codice corretto. Un replay del JSON non sostituisce il processo reale. | IN CORSO: pilot Task6 ha exit2; payload non raccolti per timeout SSH, diagnosi non conclusiva |
| P2 — Runner minimo stabile | Completare QA05 Task1–2: request SHA/profile, preparazione isolata, launcher a comandi fissi, lock seriale, limiti e raccolta risultati. Recuperare contratto QA08 già implementato, non riscriverlo. | Codice locale sviluppabile dopo P1; installazione soltanto con QA04 e piano privilegiato revisionato. Richiesta non può scegliere shell/path/env/uid. | DA IMPLEMENTARE / GATE REMOTO |
| P3 — Integrazione e collaudo moduli | Prima core: unit, build, Chromium, WebKit, footer, readiness. Poi extended: Worker/R2 locale e visuale. Infine collegare QX: UX/a11y, responsive, performance e SEO tecnica, senza duplicare scheduler/report. | Runner locale revisionato per integrazione; runner remoto sicuro per prove reali. Esiti per modulo e SHA, errori/timeout/cleanup provati. Baseline assente = UNVERIFIED, non errore nascosto. | MODULI ESISTENTI, INTEGRAZIONE APERTA |
| P4 — Disconnessione e consegna | QA08 deterministico: avviare, disconnettere soltanto SSH di lancio, riconnettere allo stesso runId/SHA, recuperare report Markdown protetto e provare recovery/serialità. | P2 operativo + P3 core collaudato; core verde se il sito passa, altrimenti FAIL attendibile. Consultazione umana da telefono da confermare, non simulare. | DA COLLAUDARE |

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
  già pronto da accendere. Mancano prepare-job/provision-plan e unit/CLI trusted.
- QX0–QX6 implementati localmente; conservare rilievi browser, CLS e SEO e golden
  non approvati. La correttezza della suite e quella del sito sono criteri separati.

## Avanzamento al 18 ottobre

- Conteggio pending corretto e revisionato nel commit `7bb1f2f`; exit nonzero
  continua a escludere PASS.
- Close raw del processo conservato nei log privati (`e86ec4c`); reporter standard
  aggiunto al JSON (`fe5333b`) per rendere visibili anche gli errori non gestiti.
  Regressioni mirate: 5 file, 65 test passati; non sono un core completo.
- Causa dell'exit Linux storico ancora UNKNOWN: una fixture sintetica dimostra
  il limite del reporter JSON, non attribuisce la causa del vecchio run.
  [Report diagnostico](../qa/2026-10-16-qa-runner-p1-review.md).
- Il pacchetto revisionato del candidato immutabile `fe5333b` è stato usato per
  il singolo pilot temporaneo Task6. Prepare PASS; il run è terminato exit2.
  La raccolta si è bloccata sul timeout SSH e non consente di attribuire l'esito
  unit/build. Nessun runner permanente attivato né push/deploy eseguito.

## Pilot temporaneo Task6 — 18 ottobre

- Candidato `fe5333b`, UUID temporaneo autorizzato: prepare exit0 e marker PASS;
  un solo run è terminato con systemd `Result=exit-code`, status2. Il postflight
  ha confermato PID/cgroup assenti, cap osservati e servizi invariati. I picchi
  memoria disponibili non dimostrano né suggeriscono da soli una causa.
- Il trasferimento read-only dei sette file allowlistati è fallito al primo
  `ssh cat` per timeout di connessione. Nessun retry; payload non disponibili,
  quindi non si distingue core BLOCKED con unit/build verdi da errore unit/build.
  Causa dell'exit1 storico UNKNOWN; P1 resta aperto.
- La sola diagnosi di connettività read-only successiva risolve l'alias in
  `davide@100.80.199.6:22`, ma SSH continua a scadere. La lettura Tailscale locale
  filtrata non è disponibile/parsabile; nessun inventario peer mostrato. Recupero
  dei payload bloccato, senza nuovo run o mutazioni.
- Report versionato aggiornato: [diagnostica P1](../qa/2026-10-16-qa-runner-p1-review.md).
  Dettagli e hash nel report privato SDD `task-6-report.md`. Nessun runner
  permanente, fix, P2, cleanup o modifica servizi/policy.

## Cosa resta a Davide

Per la pipeline: creazione/custodia e inserimento sicuro delle chiavi R2, eventuali
permessi infrastrutturali non già approvati, accettazione dei riferimenti visivi e
conferma della consultazione reale da telefono. Non serve scegliere nuovamente
backend, budget, retention o modalità di avvio già approvati.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging.
