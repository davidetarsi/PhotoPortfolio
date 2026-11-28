# QA04 — Backup, recovery e gate operativi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendere verificabili i prerequisiti operativi e proteggere i risultati
indipendentemente dal Mac, senza autorizzare manutenzione per supposizione.

**Architecture:** Validator/dry-run locali e adapter restic S3-compatible/SFTP,
separati dal job QA. Le operazioni privilegiate richiedono policy operator-owned,
plan digest e destinazione registrata. Il backup notturno esistente non viene
riscritto; si esporta cifrato l'ultimo archivio già prodotto.

**Tech Stack:** Node/Vitest, SSH Tailscale, systemd; restic 0.19.1 come versione
proposta da approvare/verificare prima dell'installazione. Nessuna AI.

**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../../qa/2026-10-11-autonomous-qa-contracts.md),
[audit](../../qa/2026-10-11-vps-readonly-audit.md).

## Global Constraints

- Nessun merge, deploy, invio form reale o accesso ai dati di produzione implicito.
- La copia off-machine non può dipendere solo dal Mac acceso.
- La leggibilità gzip/tar dell'audit non prova il ripristino dei servizi o dei database.
- Prima di qualsiasi mutazione: G-VPS/G-BACKUP, documento VPS pertinente e nuovo
  preflight read-only; preservare SSH/Tailscale e recovery VNC. No secret nei report.
- Locale/mocked eseguibile; remoto bloccato senza backend, chiave, retention e
  autorizzazione. Non scegliere R2 né creare bucket per conto di Davide.

Chiarimenti di review Codex, 12 ottobre, coerenti con le decisioni nell'indice:

- Backend R2 privato già scelto dall'utente; il divieto iniziale vieta scelte nuove,
  non annulla quella confermata. Nessuna attivazione remota nel ciclo locale.
- Bootstrap dell'upload e manutenzione sono due gate distinti: la copia offsite
  verificata è prodotta dall'export/restore, quindi non può essere un suo prerequisito
  iniziale. Rimane obbligatoria prima di riavvio/provisioning live.
- Budget remoto totale `1_000_000_000` byte per backup VPS e risultati QA insieme.
  Un booleano quotaVerified non è misura del consumo. Senza probe budget reale,
  stima conservativa dell'upload/overhead e serializzazione verificata, l'apply
  export resta BLOCKED, anche con policy formalmente approvata. Questo prerequisito
  tecnico va completato prima del primo export, non sostituito con consenso umano.
- Il template service punta a una CLI implementata, mai a un modulo che termina
  exit 0 senza lavoro. Finché apply resta bloccato, la CLI termina exit 2 e spiega
  la categoria del blocco, senza dati privati. Timer non attivo e senza orario scelto.
- Config Vitest QA standalone, nessuna lettura config/env personali del checkout;
  clock invalido produce BLOCKED e antenati symlink rifiutati prima di mkdir.

## Review Focus

1. Backup vecchio/solo locale: BLOCKED anche se timer dice success.
2. S3/SFTP non registrato, path symlink o archivio scelto male: rifiuto prima del processo.
3. Password/chiavi o dati dell'archivio: mai stdout, report o cartella agenti.
4. Riavvio senza recovery/copia verificata: non eseguito.
5. Defer manutenzione o restore tar riuscito: non riportati come kernel aggiornato/restore completo.

## Task 1 — Validazione e simulazione senza accessi remoti

**Files:** creare `ops/qa/{readiness,backup-args,operational-check}.js`,
`ops/qa/{readiness,backup-args,operational-check}.test.js`,
`docs/operations/qa-vps-maintenance.md`.

**Interfaces:** `evaluateReadiness` e `buildResticArgs` dai contratti;
CLI `node ops/qa/operational-check.js --mode dry-run --evidence FILE --out DIR`.
`operation` ammette init, backup, backup-artifact, snapshots, check, restore, retention-preview;
restore richiede snapshot ID verificato e target sotto root temporanea amministrativa.
Il builder riceve anche `snapshotId`, `restoreTarget` e `retentionDays` quando richiesti.
`destination = {id,backend,repository,passwordFile,knownHostsFile}` deriva da registro
fidato, non da JobRequest. Nei test usare `.invalid` e stub exec, niente rete.

- [ ] Scrivere RED per backup con 48h, `recoveryConfirmed:false`, hash discordante,
  destinazione non registrata, `archivePath:'/etc/shadow'` e retention che tenta prune.

```js
import { expect, test } from 'vitest';
import { evaluateReadiness } from './readiness.js';
test('stale offsite backup blocks application', () => {
  const result=evaluateReadiness({approval:{schemaVersion:1,approvalId:'test-only',approvedBy:'test-owner',approvedAt:'2026-10-11T00:00:00Z',planDigest:'a'.repeat(64),recoveryConfirmed:true,maintenanceMode:'defer',maintenanceReason:'test-only acceptance',packageNames:[],offsite:{backend:'s3',registeredDestinationId:'test-only',retentionDays:7},sourceTransfer:'bundle'},
    evidence:{offsiteVerifiedAt:'2026-10-09T00:00:00Z',archiveSha256:'b'.repeat(64),recoveryConfirmed:true,maintenanceAccepted:true,postBootVerified:false},now:new Date('2026-10-11T00:00:00Z')});
  expect(result.status).toBe('BLOCKED');
  expect(result.reasons).toContain('OFFSITE_STALE');
});
```

- [ ] `npm exec -- vitest run ops/qa/readiness.test.js --maxWorkers=1`: RED, poi
  implementare schema rigoroso, gate, timestamp e hash. Input malformato non produce
  PASS o avvia processi. La policy operativa include una motivazione non vuota se defer.
- [ ] Adapter genera argv senza shell: restic `--repo REPOSITORY --password-file
  PROTECTED_FILE backup --tag portfolio-qa-vps -- VALIDATED_ARCHIVE`; per SFTP usare
  host key vincolata e BatchMode, nessun StrictHostKeyChecking=no. I segreti vengono
  forniti dall'owner in credential store root-only, non letti dall'agente di sviluppo.
- [ ] Restore selezionato sotto `/var/lib/portfolio-qa-admin/restore/<uuid>` e SHA
  dell'archivio concorde. Retention produce soltanto `forget --dry-run` con tag isolato
  e policy approvata; `prune`, forget reale e unlock non sono autorizzati dal piano.
- [ ] Mockare restic successo/nonzero/timeout e verificare che errori/report contengano
  solo categoria, snapshot ID e hash, non credential path/value o contenuto tar.
  Testare che una policy presa dal repo non soddisfi ownership operativa.

## Task 2 — Applicazione remota condizionale e evidenza

**Files:** creare `ops/qa/admin/{export-backup,maintenance-plan}.js`, relativi test;
template `ops/qa/systemd/portfolio-qa-offsite.{service,timer}`. Pianificare la copia
root-owned solo dopo i gate; non modificare il progetto VPS locale durante QA locale.

**Interfaces:** `exportBackup({registeredDestination,approval,execImpl})` ->
`{snapshotId,archiveSha256,offsiteVerifiedAt,status}`;
`exportArtifact({artifactPath,sha256,approval,execImpl})` ->
`{snapshotId,artifactSha256,offsiteVerifiedAt,status}` per bundle del delivery root;
`prepareMaintenance({approval,observedPackages})` -> `{argvs,requiresReboot,planDigest}`.
Default dry-run; apply richiede digest approvato e proprietà root del packet/programma.

- [ ] Implementare test RED che vietano apply con packet modificato, backend sconosciuto,
  assenza recovery e lista pacchetti diversa da quella approvata. Nessun comando
  `apt full-upgrade` o riavvio contenuto in un messaggio libero.
- [ ] Dopo G-VPS/G-BACKUP, aggiornare metadata read-only via `ssh -T -o BatchMode=yes
  -o ConnectTimeout=10 -o StrictHostKeyChecking=yes vps`; non aprire porte. Registrare
  prova umana VNC senza screenshot/token della console in repo.
- [ ] Se restic manca, presentare versione/provenienza/hash verificato e piano di
  installazione all'owner; installare solo con conferma. Registrare repository S3 o
  SFTP dedicato già scelto; inizializzazione solo se vuoto e autorizzata, non su errore auth.
- [ ] Validare archive name nel solo `/var/backups/vps`, proprietario root, no symlink,
  gzip/tar leggibili; upload restic cifrato, restore dell'archivio in target dedicato,
  confronto SHA. Questa prova non ripristina Coolify/SQLite e non lo deve dichiarare.
- [ ] Per QA07, aggiungere adapter exportArtifact: il coordinatore copia il solo
  bundle verificato sotto `/var/lib/portfolio-qa-admin/delivery/<UUID>`, root-owned,
  controlla symlink/digest, poi export cifrato e restore/hash. Non concedere al job
  accesso al backend/chiave, non eseguire archivi o importare bundle nel sistema.
- [ ] Servizio export separato dal job QA, configurazione root-only, credenziali non
  condivise. Timer dopo backup notturno, orario/timezone da approvazione operativa;
  niente export automatico prima di tale approvazione. Perda rete -> errore bounded,
  ultimo snapshot valido conservato. Mai avviare manualmente il backup che ferma container.
- [ ] Maintenance: se `reboot`, nessun upgrade implicito; se selected-packages,
  simulare `apt-get --simulate install --only-upgrade` per i nomi approvati e far
  rivedere gli impatti. L'esecuzione privilegiata e il reboot richiedono conferma
  distinta, due accessi SSH verificati, backup e recovery. In caso defer registrare
  rischio e prossima revisione, senza dire che il kernel è stato aggiornato.
- [ ] Dopo reboot autorizzato: nuove sessioni SSH, UFW/DOCKER-USER v4/v6, servizi,
  kernel, backup timer e listener; nessun fix automatico firewall se divergono.
  Senza raggiungibilità, usare recovery approvato, non un nuovo SSH pubblico.
- [ ] Test locali, `git diff --check`, report `docs/qa/2026-10-11-qa04-review.md`, commit
  e ledger. Senza decisioni marcare REVIEWED_LOCAL_REMOTE_BLOCKED, non Q1 completato.

## Task 3 — Completare il probe R2 e la transazione amministrativa

Ripresa del 12 ottobre: Task 1 e simulazione Task 2 sono già presenti e verificati;
non reimplementarli. Questo task colma i gap del checkpoint `7611d90`, senza
installazioni, accessi remoti o dati reali nella fase di sviluppo.

**Files:** creare `ops/qa/admin/{r2-usage,export-lock,export-transaction,native-context}.js`
e relativi test; modificare `export-backup.js`, `offsite-service.js`, `apply-guard.js`,
`backup-args.js` e i test coinvolti. Aggiornare runbook e report canonico QA04.
Non aggiungere dipendenze: `@aws-sdk/client-s3` è già nel lock del progetto.

**Interfaces:**

- `measureR2Usage({client,bucket,now,signal,maxRequests=100})` ->
  `{status:'PASS'|'BLOCKED',currentBytes:number|null,measuredAt:string|null,reason:string|null}`.
- `withExportLock({lockPath,runId},callback)` -> risultato callback; un lock
  occupato blocca senza retry/steal e senza chiamare il callback.
- `runExportTransaction({kind,archivePath,sha256,destination,client,execImpl,fsImpl,now})`
  -> stesso envelope exportBackup/exportArtifact; funzioni iniettate sono solo
  oggetti del controller amministrativo, mai dati serializzabili di JobRequest.
- `loadNativeContext()` -> contesto ottenuto dai soli file amministrativi fissi,
  oppure errore categorizzato. La CLI non accetta endpoint, file o comandi liberi.
  `runOffsiteService(args)` diventa async; aggiornare i suoi test/consumer.

### Probe e budget

- [ ] RED: simulare due pagine ListObjectsV2 con Sizes 120 e 80, più una pagina
  ListMultipartUploads vuota; deve tornare currentBytes 200. Nessuna rete:

```js
const responses = [
  {IsTruncated:true,NextContinuationToken:'page-2',Contents:[{Key:'data/a',Size:120}]},
  {IsTruncated:false,Contents:[{Key:'data/b',Size:80}]},
  {IsTruncated:false,Uploads:[]},
];
const client = {send: async () => responses.shift()};
const result = await measureR2Usage({client,bucket:'vps-portfolio-qa-backups',now:new Date('2026-10-12T12:00:00Z')});
expect(result).toMatchObject({status:'PASS',currentBytes:200});
```

- [ ] Usare ListObjectsV2Command e ListMultipartUploadsCommand della libreria già
  installata, nessun ListBuckets/GetObject di foto o altri bucket. Bucket esatto
  `vps-portfolio-qa-backups`, niente Prefix/Delimiter che nasconda dati. Sommare
  tutti gli oggetti (inclusi pack, indici e metadati Restic) con safe integer.
  Pagine troncate richiedono token successivo nuovo/non vuoto; token ripetuto,
  size mancante/negativa/frazionaria, key duplicata, shape malformata -> BLOCKED.
- [ ] Se esiste anche un solo multipart upload, BLOCKED senza upload, abort o
  cancellazioni automatiche. Non trattare le parti incomplete come zero byte.
  L'assenza deve provenire da risposta completa, non da errore/auth denied.
- [ ] Max 100 richieste complessive, timeout totale 60 secondi, AbortSignal,
  nessun retry SDK (`maxAttempts:1` nel factory nativo). Errori espongono soltanto
  categorie: nessun key, endpoint con firme, header o messaggio SDK nei report.
  Nel test simulare timeout/auth error/limite senza chiamare Internet.
- [ ] L'evidenza budget viene costruita dal controller usando il probe appena
  eseguito, non dal job o da un booleano quotaVerified: `currentBytes` misurati,
  `estimatedUploadBytes = archiveSize * 2`, `overheadBytes = 67_108_864`,
  `budgetBytes = 1_000_000_000`, source `account-usage-review`. Stima conservativa
  da documentare, non tetto tecnico Cloudflare o promessa di costo zero.
- [ ] RED per budget oltre limite e prova mancante: zero backup exec. Dopo
  l'export misurare di nuovo sotto lo stesso lock; superamento/multipart/errore
  -> BLOCKED conservando snapshotId quando noto, mai cancellare il lavoro.

### Lock, file e transazione

- [ ] Lock esclusivo globale `/var/lib/portfolio-qa-admin/export.lock` con creazione
  O_EXCL/O_NOFOLLOW 0600, parent amministrativo non symlink; runId UUID. Due
  export concorrenti -> un solo callback; se lock esiste, bloccare. In finally
  rimuovere soltanto il lock creato con identità/inode verificati, non un lock
  sostituito. Un lock stale richiede intervento/recovery separato, niente steal.
  Test reale su directory temporanea privata, nessun /var/lib reale su Mac.
- [ ] Backup solo nel root `/var/backups/vps`, artefatto solo sotto
  `/var/lib/portfolio-qa-admin/delivery/<UUID>`. File regolare root-owned 0600,
  antenati non symlink/non scrivibili dal job; SHA sorgente concorde, dimensione
  e mtime <= 24h controllati prima di upload. Gzip/tar -t con argv fissi e output
  scartato. Test FS/exec sintetici; non leggere archivi reali per fare GREEN.
- [ ] Correggere RED del builder: passwordFile e knownHostsFile contenenti `..`
  o percorsi non canonici devono fallire, non solo passare regex di prefisso.
- [ ] Backup NDJSON -> una summary valida con snapshotId esplicito -> snapshots
  JSON con tag giusto -> restore sotto UUID amministrativo nuovo -> SHA del file
  nel suo albero originale. Ripristino in directory nuova e contenuta, rifiutare
  symlink della destinazione/file ripristinato, non importare/eseguire l'archivio.
  Cleanup solo directory posseduta da quel run; su errore preservare diagnosi
  protetta senza includere dati d'archivio nei report/backup QA.
- [ ] L'esito PASS richiede source/restore hash uguali, post-budget verificato,
  timestamp reale e snapshot id. Simulazione resta SIMULATED con verifiedAt null;
  non può soddisfare readiness operativa. Provare nonzero, timeout, JSON incompleto,
  summary dry_run/multipla, snapshot mancante, mismatch e fallimento post-probe.

### Factory nativo e CLI fail-closed

- [ ] Loader solo per processo amministrativo root, default non attivato. File
  fissi root-only sotto `/etc/portfolio-qa`: `offsite-approval.json`,
  `offsite-registry.json`, `offsite-request.json`, `r2-credentials.json`.
  Nessun file personale (.env, auth.json, .aws) o secret di altri servizi.
  Request amministrativo: `{schemaVersion:1,kind:'backup'|'artifact',archivePath,sha256}`,
  chiavi extra rifiutate. Destinazione del registro coincide con quella dell'approval.
- [ ] Credenziali lette soltanto dal programma nativo, non dall'implementatore;
  test con fixture/mock. SDK S3Client con endpoint R2 registrato, region auto,
  forcePathStyle true, credentials esplicite, maxAttempts 1; mai credential chain
  automatica. Controllare file password tramite metadati, non leggerne il valore.
- [ ] Executor nativo accetta soltanto argv Restic costruiti dal builder e gzip/tar
  di verifica. Restic fisso `/opt/portfolio-qa/restic/0.19.1/restic`, versione/hash
  da manifest operator-owned `/etc/portfolio-qa/restic-runtime.json`, non dati
  della request. Nessuna shell, exec bounded, ambiente minimo con sole credenziali
  R2 protette necessarie; segreti non passati in argv, prompt o payload pubblico.
  Missing runtime/registry/permissions -> BLOCKED, non installare in automatico.
- [ ] CLI default dry-run non esegue rete/processi/credential loading. Apply legge
  il solo contesto fisso e passa l'authorization/root-owned del programma realmente
  eseguito; nessun bypass per utenti test. Approval digest collega kind, source
  SHA/path e destinazione; bootstrap manuale non richiede offsite precedente,
  artefatti/manutenzione sì. Il timer resta non installato, senza cadenza; export
  manuale amministrativo non equivale a schedulazione giornaliera implementata.
  Aggiornamento umano: orario backup export 05:00 Europe/Rome approvato, dopo
  backup locale 04:30. Il template può documentare/riportare questo calendario,
  ma resta non installato/abilitato prima del collaudo. Test QA sempre on-demand.
- [ ] Test CLI default/invalid flags/non-root/missing runtime -> exit 2 e zero
  client/exec. Test transazione positiva con stub e FS sintetico -> envelope valido;
  nessun run reale, credenziale, chiamata R2, installazione o riavvio per questo task.

### Verifica e documentazione

- [ ] Eseguire RED/GREEN dei file cambiati con vitest.qa.config.js; suite QA04
  aggregata una sola volta finale. Non full browser/core/build checkout.
- [ ] Report completo e checkpoint aggiornati, risultati locali/remoti separati;
  se codice pronto ma bootstrap/live non provato, REVIEWED_LOCAL_REMOTE_BLOCKED,
  mai Q1 completato. Registrare orario/timer e installazione ancora pendenti.
- [ ] `git diff --check`, commit exact files quando verde, scratch ignorata;
  review Codex prima di QA05. Se tool reviewer torna 429, fermare dopo il primo
  nuovo errore, conservare lavoro e segnalare: nessun modello/API alternativo.

Fonti verificate per la ripresa:
[SDK R2](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/),
[operazioni S3 compatibili](https://developers.cloudflare.com/r2/api/s3/api/),
[JSON/NDJSON Restic](https://restic.readthedocs.io/en/stable/075_scripting.html).

## Task 4 — Pacchetto minimo del programma e installazione inattiva

Ripresa autorizzata da Davide: installare programma di backup revisionato e sue
dipendenze, **senza credenziali, servizi, timer o riavvio**. Node/Restic già installati
e verificati. Non ripetere Task1–3. Codex esegue il deployment soltanto dopo review
del pacchetto prodotto da Luna e nuovo preflight; Luna non accede alla VPS.

**Files:** creare `ops/qa/admin/package-controller.js` e relativo test;
aggiornare `docs/operations/qa-vps-maintenance.md` e report canonico QA04.
Non modificare package.json/package-lock.json del sito né il comportamento export.

**Interfaces:** `buildControllerPackage({lock,sourceFiles,sourceSha})` produce
`{packageJson,packageLock,manifest}`. `sourceFiles` associa i soli percorsi consentiti
ai byte del codice revisionato; manifest registra schemaVersion, sourceSha e hash
per ogni file del payload. CLI `--source-sha SHA --out DIRECTORY` genera il payload
in directory nuova esclusiva, senza rete/processi/lettura di configurazione privata.

- [ ] RED: source SHA invalido, file extra/.env/symlink, dipendenza non risolta,
  registry non ufficiale, integrity assente, link/workspace e lifecycle hook
  dichiarato dal lock -> rifiuto, mai payload parziale dichiarato valido.
- [ ] Proiettare la chiusura delle dipendenze di `@aws-sdk/client-s3` dalla versione
  **3.1083.0 già nel package-lock.json v3**. Conservare esattamente versioni,
  risoluzioni e integrity degli entry selezionati; risolvere dipendenze/peer rispetto
  al percorso npm originale, inclusi eventuali nested. Non aggiornare lock o risolvere
  versioni nuove. Manifest principale type:module, private:true, una sola dependency
  esatta SDK S3; niente scripts. Rifiutare vincoli non risolvibili, binari nativi,
  URL fuori `https://registry.npmjs.org/` e integrità diverse da SHA512.
- [ ] Payload codice consentito: `ops/qa/backup-args.js`; sotto `ops/qa/admin/`
  soltanto `approval.js`, `apply-guard.js`, `exec-restic.js`, `export-backup.js`,
  `export-lock.js`, `export-transaction.js`, `native-context.js`, `offsite-service.js`,
  `r2-usage.js`, `remote-budget.js`. Nessun test, app, contenuto, env, credential,
  node_modules macOS, systemd o archivio VPS nel payload. Copia i byte, non le symlink.
- [ ] Test positivi su lock sintetico con nested/peer e lock reale: tutto il grafo
  richiesto incluso, tutte le versioni/integrity conservate, Vite/React/Playwright/
  Wrangler esclusi. FS test directory temporanea owned, rifiuto directory già presente,
  CLI default senza argomenti non genera file. Comando:
  `node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js ops/qa/admin/package-controller.test.js`.
- [ ] Suite QA aggregata finale, diff-check e commit esatti; report scratch ignorato,
  canonical report con stato locale e deployment ancora non eseguito da Luna.
- [ ] Dopo review, Codex prepara archivio dal payload non segreto con elenco esplicito,
  checksum trasporto e installazione in target **nuovo**
  `/opt/portfolio-qa/backup-controller`. Target occupato/symlink -> stop, non overwrite.
  Scaricare/installare su staging solo il grafo proiettato con Node dedicato e
  `npm ci --ignore-scripts --omit=dev --no-audit --no-fund`, credenziali assenti,
  configurazione npm isolata dal profilo personale e ambiente ridotto.
- [ ] Verificare hash codice/manifest, versioni dependency installate corrispondenti
  al lock, directory/binari root-owned e non scrivibili da claude/claudectl.
  CLI root dry-run deve stampare BLOCKED/REMOTE_GATES_UNVERIFIED e terminare exit2,
  senza tentare accesso R2 o caricare credenziali. Seconda sessione: servizi esistenti
  invariati e nuove unit/config credential assenti. Documentare prova, non Q1 PASS.

La selezione giornaliera resta residuo tecnico separato di QA04; il pacchetto
statico manuale non abilita né dichiara pronta la schedulazione.

Un restore drill completo su host separato resta una decisione esplicita: non
eseguirlo sulla VPS in uso o includerlo nel significato del PASS di export.
Fonti: [restic repository](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html),
[restore](https://restic.readthedocs.io/en/stable/050_restore.html).
