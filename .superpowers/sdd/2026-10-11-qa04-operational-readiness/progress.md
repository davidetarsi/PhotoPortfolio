# SDD ledger — plan: docs/superpowers/plans/2026-10-11-qa04-operational-readiness.md

Preflight Codex, 12 ottobre. QA03 review ancora pending: non avviare QA04
prima della sua accettazione locale. Metodo utente: un Luna 6 per piano,
review Codex, niente reviewer aggiuntivo/subagent dell'implementatore.

| Task/interfaccia | Verifica | Esito |
| --- | --- | --- |
| 1 | evaluateReadiness / buildResticArgs / operational-check | Contratti nominati nel file comune; schema rigoroso, dry-run senza processo/network reale. Il test 48h distingue vecchio backup da timer verde |
| 2 | Export cifrato + restore/hash + maintenance | Consuma policy/argv Task1; apply precondizionato, no riavvio/retention reale/upgrade implicito |
| 1 -> 2 | Gate, digest, registro fidato e root ownership | La policy in repo non dà authority; inject test solo esplicito, filesystem verificato nelle entrypoint operative |
| 2 -> QA07/08 | exportArtifact e retention | Delivery amministrativo soltanto; budget/remoto/chiave non controllati dai job |

Ruling: backend R2 privato è già scelto nell'indice, che aggiorna il divieto
iniziale di sceglierlo per conto dell'utente; questo non dà credenziali o prova
quota. Implementare parti locali/dry-run e registrare blocchi remoti, non
creare bucket o installare restic adesso. Costo se errato: preparazione da
rivedere prima del pilot; nessuna infrastruttura modificata.

Ruling: usare un config Vitest QA04 standalone, senza caricare vite.config.js,
wrangler.json o env personali del checkout. Costo: un file config dedicato;
mitigazione: test unit indipendenti ed explicit include ops/qa/**/*.test.js.

Vincoli già approvati: remote budget complessivo 1 GB decimale condiviso tra
backup VPS e risultati QA; backup VPS 30 giorni, risultati PASS 7 giorni,
altri esiti 30 giorni; patch non consegnate e ultimo backup valido protetti.
Superamento budget -> stop export, mai auto-prune/delete per recuperare spazio.
Riferimento canonico: docs/roadmaps/2026-10-11-autonomous-qa-execution-index.md.
Console Netcup confermata da Davide, ma backup/accesso ristretto/chiave/prova
restore e preflight prima di manutenzione ancora aperti.

Implementatore: /root/qa04_luna, gpt-6-luna medium. Base 4a15d2a;
snapshot verificato/committato da Codex: 7611d90. Nessun altro agente avviato.

Task 1: local implementation reviewed; standalone QA test suite 9 file/33 PASS
eseguita da Codex in 1,20 secondi, senza config/env personali. Il contatore
precedente 32/32 non viene attribuito alla versione corretta successivamente.

Task 2: PARTIAL_LOCAL / REMOTE_BLOCKED. Simulazione di transazione verificata;
apply e CLI servizio rimangono bloccati. Non chiudere il task: mancano probe
R2/serializzazione, executor/file checks reali, restore e bootstrap offsite.

Ruling: copia offsite necessaria per manutenzione, non per il bootstrap che la
produce. Costo se errato: rivalutazione del primo export prima dell'attivazione;
mitigazione: nessun apply disponibile, CLI exit2 e policy/digest verificati.

Ruling: quotaVerified booleano non certifica il budget fisico condiviso; apply
rimane BLOCKED finché esiste solo un calcolo locale, non un probe fidato. Costo:
attivazione rimandata; nessuna esposizione economica per il codice locale.

Fix di review: NDJSON summary backup; snapshots JSON/tag per dataset; restored
path conserva albero; artifactSha256 nel risultato; runtime timeout Type=exec.
Due tentativi di salvataggio documentale dell'implementatore falliti con 429 del
servizio autorizzazione strumenti, poi stop. Account ordinaryUsageAllowed:true,
nessun modello/API fallback. Root ha verificato e salvato il proprio checkpoint;
report finale/TDD dettagliato dell'implementatore non completato né inventato.

Next: ripresa esplicitamente richiesta da Davide; Task 3 aggiunto nel piano
88ce520 per i gap tecnici, stesso implementatore e review Codex. QA05 non avviato.
Password di recupero generata/salvata nel gestore secondo conferma di Davide;
copia operativa/server e bootstrap reale ancora da fare. Mai chiedere il valore.

| Interfaccia della ripresa | Preflight | Esito |
| --- | --- | --- |
| Task3 probe -> budget | Liste intere dello stesso bucket, nessuna prefix nascosta; ogni multipart blocca | Ruling conservativo, non conteggiare parti sconosciute come zero; nessun ListParts/abort necessario |
| Task2 -> Task3 transaction | envelope invariato, SIMULATED non cambia in prova live | Reuse builder/exec/readiness; apply solo owner context, no fallback dei gate |
| Task3 lock -> export | lock esclusivo detenuto durante pre/post probe e restore | Evita TOCTOU tra export controllati; non garantisce hardcap provider o scritture esterne |
| Task3 -> service | default dry-run, contesto fisso e programma effettivo | Missing metadata/runtime/permissions blocca, nessuna installazione implicita |

Ruling: usare SDK S3 già presente invece di aggiungere una libreria o firmare
richieste a mano; costo se errato: correggere il factory senza alterare il sito.
Ruling: multipart presenti -> BLOCKED; costo: intervento manuale per caricamenti
incompleti, ma nessuna sottostima o cancellazione automatica di parti utili.
Ruling: stima upload 2x size + 64 MiB overhead; costo: blocchi conservativi prima
del limite. Nessuna promessa di tetto economico o fisico vincolante Cloudflare.
Task 3: implementation completed locally on base `28f09c2`; 13 QA files / 71 tests
PASS in 4.32s with `./node_modules/.bin/vitest run --config
vitest.qa.config.js ops/qa --maxWorkers=1`. Review Codex pending; remote remains
BLOCKED. Detailed evidence: `task-3-report.md` and `docs/qa/2026-10-11-qa04-review.md`.

Task 3 RED/GREEN evidence: new probe, lock, transaction, and native-context tests
were first run against absent modules (expected import/test failure), then passed
after implementation. Builder traversal cases failed before the canonical-path
guard and passed after it. Codex review added six findings; regression initially
failed 3/34 and passed after correction. Final aggregate ran once after changes. No R2 API,
SSH, credential file, actual archive, real subprocess, install, timer, or service
was accessed or executed. Tests use synthetic clients/FS/credentials and one
harmless owned Node child for bounded SIGTERM/SIGKILL verification.

Ruling from self-review: transaction enforces root-owned approval mode, fixed
archive roots and canonical paths, actual R2 pre/post measurements, 2x archive
estimate plus 67,108,864-byte overhead, and no prune/delete/retry. CLI `apply`
cannot get past native context on this Mac; no simulated boolean/job payload can
forge its WeakSet authority. Template timer records approved 05:00 Europe/Rome
after 04:30 but contains no `OnCalendar`; nothing is installable/enabled before
isolated bootstrap and service collaudo. Overall state: Task1/2/3 implemented
locally, review pending, remote blocked, Q1 open; QA05 not started.
