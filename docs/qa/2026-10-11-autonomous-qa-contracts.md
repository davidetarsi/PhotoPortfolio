# Contratti comuni — QA autonoma v1

Questa è una specifica d'interfaccia, non codice già presente. Ogni implementatore
legge il proprio piano, la spec VPS e questo file. Cambiare un contratto richiede
aggiornare tutti i consumer e la review Codex prima di avanzare.

## Richiesta e policy

`JobRequest = {schemaVersion:1, runId:string UUID, sha:string 40 hex lowercase,
profile:'core'|'extended'}`. Rifiutare chiavi extra, ref non risolti, SHA non
autorizzati, comandi, URL/output path arbitrari. Il coordinatore confronta SHA e
profili con policy approvata, non con una whitelist contenuta nella richiesta.

`RunOptions = {request, root:absolutePath, outDir:absolutePath, timeoutMs:number,
spawnImpl?:function}`. I path vengono scelti dall'owner del coordinatore. Risolvere
realpath degli antenati prima di creare directory; vietare symlink ed escape dalla
directory output autorizzata. Non usare l'output della suite come istruzione shell.

`ExecImpl({argv:string[],cwd:absolutePath,stdin:string,timeoutMs:number})` restituisce
`Promise<{exitCode:number|null,stdout:string,stderr:string,timedOut:boolean}>`;
è il punto di injection dei test QA04/06/07. Non contiene shell o segreti nel payload.
`spawnImpl` QA01 è invece l'adapter della firma Node `spawn(file,args,options)`.

Profili: `core` richiede unit, build, browser-chromium, browser-webkit, footer,
readiness-contract. `extended` aggiunge visual e worker. Modello/trasferimento non
entrano nei profili dei test. Nessun profilo denominato production o deploy.

## Manifest e risultati

`RunManifest = {schemaVersion:1, runId, sha, profile, startedAt:ISO8601,
finishedAt:ISO8601|null, status, requiredSuites:string[], suites:SuiteOutcome[],
versions:{node,playwright,wrangler,os,arch}, gates:string[], interrupted:boolean}`.

`SuiteOutcome = {id:string, status, exitCode:number|null, startedAt:ISO8601,
finishedAt:ISO8601, durationMs:number, artifacts:string[], reason:string|null,
stats:{passed:number,failed:number,skipped:number}|null}`. Gli artefatti sono path
relativi sotto il run, mai URL remoti o percorsi a secret. Le eccezioni preesistenti
di skip sono identificate da file + fullName, non dal solo numero.

Status suite: PASS, FAIL, BLOCKED, UNVERIFIED, CANCELLED. Manifest ammette anche
RUNNING solo durante l'esecuzione. Aggregazione finale: cancellazione/interruzione
esplicita -> CANCELLED; almeno un FAIL -> FAIL; un BLOCKED -> BLOCKED; suite
mancante/UNVERIFIED -> UNVERIFIED; solo copertura completa PASS -> PASS.
ID duplicati o risultati malformati -> UNVERIFIED, mai sostituzione del precedente.
Exit del coordinatore: PASS=0, FAIL=1, BLOCKED=2, UNVERIFIED=3, CANCELLED=4.

Interfacce prodotte da QA01:

```js
validateRequest(input, { approvedShas, profiles }) // JobRequest oppure throw
createManifest({ request, versions, startedAt }) // RunManifest RUNNING
recordSuite(manifest, outcome) // nuovo RunManifest, non muta input
finalizeManifest(manifest, { finishedAt, interrupted = false }) // manifest finale
writeReport({ manifest, outDir }) // Promise<{manifestPath, reportPath}>
runPipeline({ request, root, outDir, timeoutMs, spawnImpl }) // Promise<RunManifest>
```

Implementare `validateRequest/createManifest/recordSuite/finalizeManifest` in
`scripts/qa/pipeline/manifest.js`, `writeReport` in `report.js`, `runPipeline` in
`run.js`. `run.js` deve distinguere import da CLI. Un programma child usa argv fissi,
`shell:false`, process group dedicato; ogni path è verificato prima dell'esecuzione.

### QA05 — fondamenta locali del runner (P2 parziale)

`buildProvisionPlan({approval,readiness,runtimeManifest,now})` in
`ops/qa/provision-plan.js` restituisce `{schemaVersion:1,operations,planDigest,
blockers,executable:false}`. `runtimeManifest` ha chiavi esatte e pin Node SHA-256;
il digest è la serializzazione canonica di schema, descrittori e runtime. Approval
e readiness non cambiano il digest e non sono credenziali: approval e readiness
valide e fresche eliminano soltanto i rispettivi blocker. Ownership nativa e gate
remoto restano sempre richiesti, quindi il piano non è eseguibile.

`prepareJob({request,sourceRoot,workspaceRoot,policy})` in `ops/qa/prepare-job.js`
riusa `validateRequest`, legge il commit approvato dagli oggetti Git con argv fissi
e materializza esclusivamente blob regolari in una directory UUID nuova ed esclusiva.
Policy esatta `{sourceRoot,workspaceRoot,approvedShas,profiles}` è fornita da un
chiamante fidato; le radici già esistenti devono essere canoniche, non symlink,
possedute dall'UID corrente e non scrivibili da gruppo/altri. Il workspace parent
rimane root/controller-owned; nessun file di questa API dimostra proprietà root sulla
VPS. La request copiata in `.qa-control/request.json` è solo metadato. Il modulo non
crea `.git`, installa dipendenze, esegue codice, produce report finali o soddisfa
implicitamente i prerequisiti Git dei moduli QX.

La fetta P2 locale aggiunge `ops/qa/runner/{lock,controller,seal-results,trusted-input,worker,service-plan}.js`.
Il controller serializza globalmente, registra request/manifest/identity fuori dal
workspace, usa recovery QA08 e sigilla solo dopo quiete provata; il report finale è
rigenerato da `writeReport`, non copiato dal job. Preflight rifiutato è BLOCKED
senza run/manifest; un errore prepare ammesso usa il manifest RUNNING e recovery
QA08 senza inventare suite. Il lock resta acquisito quando quiete o identità non
sono provate. La CLI trusted accetta solo `/request.json` e non si combina con
`--profile`/`--out`; la CLI locale conserva gli argomenti esistenti. Il service-plan
è immutabile e non eseguibile. Dettagli e limiti sono nel [runbook runner VPS](../operations/qa-vps-runner.md).

`coordinateRun({request,policy,paths,versions,adapter,now})` restituisce stato,
manifest finale, reportPath e lockRetained; un preflight rifiutato non ammette una
run. `sealResults({request,manifest,jobOutDir,runsRoot})` restituisce
`{manifestPath,reportPath,manifest}`: il manifest restituito è quello protetto con
riferimenti `artifacts/`, identico al contenuto pubblicato. `sealed-artifacts.json`
conserva l'indice privato con hash dei diagnostici e delle prove.

### P3 — ammissione locale dei moduli

`buildModulePlan({request,capabilities})` in `ops/qa/runner/module-plan.js` è una
funzione pura. La request conserva le quattro chiavi QA01; le capability sono
osservazioni esplicite del chiamante fidato con schema esatto, incluse provenienza
`git-checkout` o `snapshot`, disponibilità Node/npm/browser/Worker, sandbox e
approvazione baseline. SHA sorgente e request devono coincidere. Uno snapshot ha
`clean:null`; non è un checkout pulito e QX4/QX5 restano bloccati.

Il piano dichiara `READY`, `BLOCKED` o `NOT_REQUESTED`, mai un risultato di suite.
Core mantiene le sei suite esistenti; extended aggiunge visual e Worker. Performance
e SEO sono supplementari, non cambiano requiredSuites o gli exit code. Chromium e
sandbox verificata sono prerequisiti anche per performance; le suite browser/footer/
readiness usano il motore specificato, visual richiede entrambi i motori e baseline
approvata. Il piano non installa, non esegue probe e non dimostra enforcement remoto.
I test d'integrazione P3 sono etichettati `LOCAL_MOCK`: usano controller,
preparazione Git, pipeline/adapters e sealing reali, ma processi e identità sintetici.
Il loro PASS non è un esito del sito né della VPS.

La prima review locale non dimostrava ownership root, readiness, isolamento kernel,
disconnessione, recovery reale o egress registry-only. Il successivo candidato
nativo è descritto sotto; nessun test locale lo trasforma in un'installazione
verificata. Integrazione source-SHA/QX resta fuori da P2.

### Binding nativo P2 — candidato locale, non installato

Il binding proposto aggiunge `native-context.js`, `native-adapter.js` e
`native-controller.js`, più il candidato
`ops/qa/systemd/portfolio-qa-controller@.service`. L'entrypoint accetta soltanto
`--run-id UUID`; legge request e stato amministrativo da percorsi fissi e
protetti. Policy, activation, runtime, readiness e cache-provenance usano schemi
esatti; il digest nativo lega request, policy, pin runtime/cache e argv completi
di entrambe le fasi. Readiness riusa `evaluateReadiness`, deve essere PASS senza
ragioni e fresca entro cinque minuti. Un QA04 mancante o non coerente blocca la
run prima di ogni lancio.

La cache è solo pre-seed amministrativo: la provenienza lega il lockfile del
commit richiesto e un inventario non vuoto, limitato e privo di link/speciali.
Prepare è offline-only e le fasi usano `PrivateNetwork=yes`; non è stata
configurata né verificata alcuna cache o sandbox remota. L'adapter separa il
workspace/cache per UUID, registra l'identità prima di pubblicare il gate e
restituisce risultati ambigui senza inferire successo.

Questi moduli e la unit sono candidati locali, non installati né avviati. Restano
OPEN i file root-owned reali, account e provenienza runtime/cache,
QA04, compatibilità systemd/cgroup e verifica effettiva di isolamento/egress. Il
PASS dei test locali non chiude P2 operativo, P3/P4, i gate umani o l'accettazione
del sito. Vedi [review P2 nativa](2026-10-18-qa-runner-p2-native-review.md) e
[runbook del runner](../operations/qa-vps-runner.md).

Review Codex del candidato locale completata: il comando nativo usa
`portfolio-qa.slice` come il coordinatore. Il cgroup atteso è derivato sotto
`/portfolio.slice/portfolio-qa.slice/`, mai scelto dal job; CPU/RAM/task del
coordinatore e dei worker sono limitati complessivamente dai template candidati.
Nessuna prova locale certifica l'effettivo limite sul kernel della VPS.

## Adapter, report e isolamento

QA01 produce adapter in `scripts/qa/pipeline/adapters.js`: `normalizeUnitReport`,
`normalizeBrowserReport`, `normalizeFooterReport`, `normalizeReadinessContract`.
Tutti consumano `{id,exitCode,report,startedAt,finishedAt,artifacts}` e restituiscono
SuiteOutcome. Un exit 0 senza report/casi eseguiti non è PASS. Il contratto di
readiness esterno può essere PASS con child intenzionalmente FAIL soltanto se sono
provati tutti e tre i guasti e il cleanup: non normalizzare indiscriminatamente
exit nonzero in PASS. La lista delle suite è fissa in `suites.js`.

Unit usa Vitest JSON con `--maxWorkers=1`, senza `--passWithNoTests`; build crea dist
nel checkout del job. Footer/readiness devono accettare `--out` ed engine/channel
portabili, senza richiedere Chrome di sistema. Il footer resta Chromium per la
metrica LayoutShift; non pretendere che WebKit esponga la stessa API. Eliminare la
dipendenza hardcoded da `channel:'chrome'`, non le assertion o i controlli negativi.

Manifest atomico (temp file nello stesso run -> rename), report anche su errori,
chiusura child/server nel finally; SIGTERM prima e kill bounded del solo process
group creato. Mai `pkill`, cleanup di directory padre o `rm -rf` con path non risolti.
Stale RUNNING e lock sono recuperati soltanto dal coordinatore, con identità del
processo verificata; non uccidere un PID riciclato o una suite appartenente ad altri.

Log con dati sintetici e ambiente child ridotto: non ereditare token Cloudflare,
GitHub, Anthropic/OpenAI o notifiche dal terminale. I file grezzi restano privati;
gli agenti ricevono solo un estratto filtrato. Nessun report HTML può eseguire markup
proveniente da un errore o dal repo: report Markdown escaped / viewer download-only.

## Baseline visiva QA02

`BaselineApproval = {schemaVersion:1, environmentId:string,
files:[{path:string,sha256:string 64 hex}], approvedBy:string, approvedAt:ISO8601}`.
Approvazione conservata dall'owner, fuori dalle directory scrivibili dall'agente;
un file con booleano `approved:true` dentro il checkout non è un'autorizzazione.
Environment ID include OS/arch, versione/revisione engine, viewport e font digest.
Baseline candidate, mancanti o non corrispondenti -> UNVERIFIED; diff reale -> FAIL.
QA02 produce `validateBaselineApproval({approval,files,environmentId})` in
`scripts/qa/visual/baseline-policy.js`. Non permettere `--update-snapshots` nel runner.

## Readiness operativa QA04

`Readiness = {schemaVersion:1,status:'PASS'|'BLOCKED',checkedAt:ISO8601,
reasons:string[],evidence:{offsiteVerifiedAt:ISO8601|null,
archiveSha256:string|null,recoveryConfirmed:boolean,maintenanceAccepted:boolean,
postBootVerified:boolean}}`.

`OperationalApproval` è un input operator-owned, non scritto dall'agente:
`{schemaVersion:1,approvalId,approvedBy,approvedAt,planDigest,
recoveryConfirmed,maintenanceMode:'reboot'|'selected-packages-and-reboot'|'defer',
maintenanceReason:string,packageNames:string[],offsite:{backend:'s3'|'sftp',registeredDestinationId,
retentionDays:number},sourceTransfer:'bundle'|'github'}`.
Niente password, endpoint arbitrari o comandi nel packet. Destinazioni e credential
reference sono registrate amministrativamente fuori dal repo e dal job QA.

QA04 produce `evaluateReadiness({approval,evidence,now})` in
`ops/qa/readiness.js` e `buildResticArgs({operation,destination,archivePath})` in
`ops/qa/backup-args.js`; il builder accetta anche `snapshotId`, `restoreTarget` e
`retentionDays` per le operazioni che li richiedono. `backup-artifact` copre soltanto
bundle verificati nel delivery root amministrativo, non path arbitrari del job.
La freschezza del backup ha massimo 24h; l'evidenza offsite
richiede ripristino in directory temporanea dedicata e SHA concorde. Un defer di
manutenzione è accettazione esplicita del rischio con motivazione nel report, non
falso postBootVerified. I segreti restano in un credential store amministrativo.

## Agente QA06 e ciclo QA07

`AgentPolicy = {schemaVersion:1,enabled:boolean,mode:'diagnose'|'fix',model:string,
reviewerModel:string|null,maxAttempts:number,maxWallMs:number,maxInputChars:number,
authMode:'api'|'account',budgetApproved:boolean,allowedPaths:string[],policyDigest}`.
Valori conservativi proposti: diagnosi 1 tentativo, 10 min, 8000 caratteri di input;
fix massimo 2 tentativi, 20 min ciascuno. Richiedono approvazione prima dell'uso reale.
Non equivalgono a un tetto monetario garantito per una chiamata API: un cap di spesa
deve essere verificato presso il provider prima di dichiararlo vincolante.

`Diagnosis = {schemaVersion:1,runId,sha,status:'NOT_NEEDED'|'DIAGNOSED'|'NEEDS_HUMAN'|'FAILED',
findings:[{suiteId,summary,evidencePaths:string[],proposedPaths:string[]}],
usage:{inputTokens:number|null,outputTokens:number|null},reason:string|null}`.
Un envelope della risposta fissa runId/SHA lato coordinatore; mismatch dal modello
si rifiuta. Non mettere il valore delle credenziali nella policy o nel prompt.
PASS o policy disabilitata producono NOT_NEEDED e zero chiamate/notifiche AI;
BLOCKED/UNVERIFIED vanno risolti dal preflight, non dal modello correttore.

QA06 produce `buildDiagnosisInput({manifest,logs,policy})` e
`runDiagnosis({manifest,logs,policy,execImpl})` in `ops/qa/agent/diagnose.js`;
output validato con `ops/qa/agent/diagnosis.schema.json`.
QA07 produce `runFixLoop({diagnosis,policy,baseSha,worktreeRoot,execImpl,
inspectCandidateImpl,qaImpl,reviewImpl})` in `ops/qa/agent/fix-loop.js`, risultato
`{status:'ACCEPTED'|'REJECTED'|'NEEDS_HUMAN',baseSha,candidateSha:string|null,
attempts:number,review:{status:'APPROVED'|'REJECTED'|'UNVERIFIED',findings:string[]},
evidencePaths:string[]}`. APPROVED richiede QA completa e stessa candidateSha.

`execImpl` mantiene la firma `ExecImpl` comune e restituisce esclusivamente
`{exitCode:number|null,stdout:string,stderr:string,timedOut:boolean}`. Solo exit 0
senza timeout abilita il callback controller-owned `inspectCandidateImpl`, che
restituisce `{candidateSha,changedPaths,diff}` dalla snapshot. Il fix loop non
interpreta stdout/stderr come SHA, diff o path Git. Senza inspector attendibile si
ferma con `NEEDS_HUMAN`; nei test Task 1 tutti gli adapter sono finti. `phase` può
essere passato come metadato ai fake adapter, non è parte del payload serializzato.

Il prompt fix usa soltanto l'envelope QA06 con chiavi esatte, riepiloghi/redazioni
mirati e path whitelisted. Il diff mantiene markup e codice senza redazione: se il
redactor rileva segreti/PII noti nel diff, il loop si ferma con `NEEDS_HUMAN`
prima di QA candidata/review; `runIndependentReview` torna `UNVERIFIED` senza
invocare l'adapter. Evita così di valutare codice alterato dalla redazione.
`runIndependentReview` e il loop accettano una review solo con chiavi esatte,
candidateSha concorde, massimo 20 findings da 1000 caratteri e findings vuoti in
caso di `APPROVED`; stdout/stderr oltre 64 KiB UTF-8, campi extra o JSONL restano
UNVERIFIED. I limiti di path proteggono anche segmenti token/theme (singolare e
plurale), `.git`, `.codex`, `.env`, hook e QA oracle senza distinzione di maiuscole.

## Frontiere dei piani

QA01/02/03/04/06/07/08 hanno test locali con servizi/CLI finti e non chiamano modelli,
Cloudflare o notifiche reali. QA04/05/06/07/08 hanno anche sezioni remote, eseguibili
solo con gate del [ledger](../roadmaps/2026-10-11-autonomous-qa-execution-index.md).
Ogni report separa risultati locali/remoti e non applica automaticamente config.

## QA08 locale — recovery, acceptance e retention

`UnitState` è un'osservazione sintetica emessa dal controller fidato, non dal job:
`{schemaVersion:1,trust:'controller',observedAt:ISO8601,state:'active'|'dead',expected:UnitIdentity,observed:UnitIdentity}`.
`UnitIdentity = {runId,sha,unit,cgroup,bootId,pid,processStartTime}`; tutte le
identità devono essere esatte e concordare. Il dato deve riferirsi alla run, essere
fresco (massimo cinque minuti) e non futuro. Identità ambigua/stale -> UNVERIFIED;
unit dead confermata -> CANCELLED con `interrupted:true` e gate, senza kill/restart.
`recoverRun` usa QA01 per RUNNING e QA06 `validateRunManifest` soltanto per manifest
terminali, senza reinterpretare RUNNING come prova di processo vivo.
Un manifest irrecuperabilmente malformato (inclusi gates o identità
mancanti/non-stringa) causa `TypeError('Invalid recovery manifest')`; non vengono
coerciti array o campi grezzi. Con UnitState incerta, QA01 finalizza l'aggregato e
aggiunge un gate recovery: FAIL/BLOCKED preesistenti restano tali, mentre un PASS
senza prova diventa UNVERIFIED. Solo la prova controller dead con identità completa
e concorde dà CANCELLED; nessuna ambiguità è interpretata come processo morto.

`AcceptanceProbeResult = {checkId,runId,sha,mode,status,evidencePath,kind}`;
`kind` locale è sempre `MOCK`, il path è relativo e in-run e il file è regolare,
presente e senza symlink. La modalità deterministica richiede runner, report,
recovery, serialità, retention e consultazione; quella agentic aggiunge diagnosi,
fix/review e provenienza. Output path, ogni antenato e contenuto della directory
sono ispezionati in sola lettura; HTML/SVG/JS e chiavi non previste invalidano la
prova prima di invocare qualunque probe. Il renderer verifica schema completo,
identità stringa UUID/SHA, check attesi unici e gate di provenienza; uno status PASS
da solo o checks incompleti non è rendibile. FAIL prevale se almeno un check fallisce
(anche agentic); senza FAIL agentic resta UNVERIFIED, PASS è ammesso solo per
deterministic completo. Report acceptance è Markdown escaped e
inerte: nessun server, porta o viewer.
Ogni output locale include gate MOCK e non attesta Mac disconnesso o VPS remota.

Retention usa policy esatta `{schemaVersion:1,passDays:7,otherTerminalDays:30,
maxBytes:1000000000,root,rootVerified:true,ancestorsVerified:true}` e inventario
`{runId,sha,verifiedSha,finishedAt,status,hasPatch,delivered,path,metadataSha256,
verifiedMetadataSha256,bytes}` (i campi backup sono opzionali). Il controller deve
fornire runId/SHA concordi, path sotto la root, metadata digest osservato e verificato,
data terminale e byte. Deve verificare SHA dei manifest e tutti gli
antenati prima di fornire i flag root; il planner è puro. Patch non consegnate,
run attivi e backup valido più recente restano protetti. Un backup ha retention
minima 30 giorni anche se PASS; deve esserci esattamente un backup terminale PASS
più recente marcato `lastValidBackup:true`. Inventario backup senza latest
identificabile o con metadata ambiguo blocca tutto e conserva tutte le run. Date
future, duplicati, metadati assenti
o discordanti, link simbolici, policy legacy o budget elenco oltre 1 GB producono
BLOCKED e nessuna quarantena. La misura dell'account remoto non è disponibile al
planner locale (`budgetStatus:UNVERIFIED`): 1 GB è un tetto condiviso, non spazio
gratuito disponibile.

Le notifiche sono disabilitate. L'unico adapter è iniettato e finto, con payload
ristretto a delivery/run ID, SHA, status e path protetto; policy opt-in fake
`{schemaVersion:1,enabled:true,adapter:'fake',maxAttempts:1..3,timeoutMs:1..5000}`.
Deduplica in memoria del processo. La delivery ID viene reclamata in-flight prima
del primo await; chiamate concorrenti non inviano duplicati. Timeout, eccezioni del
send e risposte malformate lasciano esito incerto e non riprovano né consentono un
nuovo invio con la stessa ID. Soltanto `{ok:false}` booleano è rifiuto confermato e
può usare retry bounded. Non è prova di persistenza tra reboot e non autorizza canali
o invii reali. Errore notifica non altera lo status QA.
