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

Un restore drill completo su host separato resta una decisione esplicita: non
eseguirlo sulla VPS in uso o includerlo nel significato del PASS di export.
Fonti: [restic repository](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html),
[restore](https://restic.readthedocs.io/en/stable/050_restore.html).
