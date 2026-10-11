# QA05 — Runner isolato e persistente sulla VPS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eseguire QA su Linux dopo disconnessione Mac, senza privilegi o workspace
condivisi con gli agenti/servizi esistenti.

**Architecture:** Utente `portfolio-qa`, controller e runtime root-owned, job systemd
con request operator-owned, checkout nuovo per run, network namespace privato e
limiti cgroup. La preparazione delle dipendenze è un passo separato senza secret;
il test runner non ha rete esterna, credenziali Git o socket Docker.

**Tech Stack:** Ubuntu 24.04 x64, Node 24.21.0 proposto/versionato, Playwright 1.63.0
dal lock, systemd. Non si riutilizza `/home/claude/node` per il nuovo utente.

**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../../qa/2026-10-11-autonomous-qa-contracts.md). Dipende da QA01–04.

## Global Constraints

- Nessun merge, deploy, invio form reale o accesso ai dati di produzione implicito.
- Il servizio sulla VPS deve continuare senza una sessione SSH o un'app aperta sul Mac.
- L'utente non deve avere sudo, gruppo/socket Docker, accesso agli altri workspace, backup o secret dei servizi.
- Un solo job alla volta. Nessuna modifica ai clone `photoportfolio`/`PhotoPortfolioTemplate`.
- G-VPS/G-CODE e readiness QA04 prima di apply. Vietato usare `--no-sandbox`.

## Review Focus

1. SHA/request non autorizzati e symlink: rifiuto prima di creare/eseguire il job.
2. npm hooks o credenziali ereditate: preparazione isolata, niente secret nel test job.
3. Secondo job, pressione RAM/build Dart: nessuna concorrenza o OOM silenzioso.
4. Disconnessione, timeout, child superstiti: cgroup terminato e report finale.
5. AppArmor/user namespace incompatibile: BLOCKED, non sandbox disabilitata.

## Task 1 — Pacchetto locale e policy di provisioning

**Files:** creare `ops/qa/{prepare-job,provision-plan}.js` e rispettivi test;
`ops/qa/systemd/{portfolio-qa@.service,portfolio-qa-prepare@.service}`;
`docs/operations/qa-vps-runner.md`. Modificare CLI `scripts/qa/pipeline/run.js` per
`--request FILE` con policy trusted, conservando la CLI locale QA01.

**Interfaces:** `buildProvisionPlan({approval,readiness,runtimeManifest})` ->
`{operations,planDigest}`; `prepareJob({request,sourceRoot,workspaceRoot,policy})`
-> `{root,sha,requestPath}`. Il runtimeManifest registra versione, URL ufficiale,
digest verificato e revisione browser; il valore non viene inventato nel piano.

- [ ] Test RED per request con sha `';reboot'`, UUID invalido, symlink verso home,
  source SHA diverso, readiness BLOCKED e tentativo di usare utente `claude`.

```js
import { expect, test } from 'vitest';
import { validateRequest } from '../../scripts/qa/pipeline/manifest.js';
test('remote request cannot inject shell or choose arbitrary SHA', () => {
  expect(() => validateRequest({schemaVersion:1,runId:'00000000-0000-4000-8000-000000000001',sha:';reboot',profile:'core'},
    {approvedShas:['a'.repeat(40)],profiles:['core','extended']})).toThrow();
});
```

- [ ] Implementare provisioning dry-run con root-owned `/opt/portfolio-qa/controller`
  e runtime; requests readonly al job in `/var/lib/portfolio-qa/requests`; workspace
  `/srv/portfolio-qa/workspaces/<UUID>`; risultati `/var/lib/portfolio-qa/runs/<UUID>`;
  cache `/var/cache/portfolio-qa`. Non assegnare ownership dei parent al job.
- [ ] Il controller/lock/allowlist sono fuori dal checkout del job. La richiesta non
  sceglie argv; i descriptor e il SHA approvato vengono verificati prima dello spawn.
  Lock globale del coordinatore: un altro run va BLOCKED/queued, non sovrapposto.
- [ ] Template del servizio di test, con stdout/errore privati e finalizzazione del
  manifest anche se systemd lo termina (coordinatore esterno, non solo finally Node):

```ini
[Unit]
Description=Portfolio QA job %i
After=network-online.target
[Service]
Type=exec
User=portfolio-qa
Group=portfolio-qa
WorkingDirectory=/srv/portfolio-qa/workspaces/%i
ExecStart=/opt/portfolio-qa/runtime/bin/node /opt/portfolio-qa/controller/scripts/qa/pipeline/run.js --request /var/lib/portfolio-qa/requests/%i.json --out /var/lib/portfolio-qa/runs/%i
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateNetwork=yes
ReadWritePaths=/srv/portfolio-qa/workspaces/%i /var/lib/portfolio-qa/runs/%i /var/cache/portfolio-qa
MemoryHigh=2G
MemoryMax=3G
CPUQuota=200%
TasksMax=256
RuntimeMaxSec=45min
TimeoutStopSec=10s
KillMode=control-group
Restart=no
UMask=0077
```

- [ ] Non usare unit Type=oneshot con RuntimeMaxSec come finta garanzia. Preparazione
  dependency in servizio distinto con stesso hardening, sola rete package manager
  approvata e nessun secret; `npm ci --ignore-scripts`. Se un binario non funziona,
  chiedere review dell'eventuale script necessario, mai consentire tutti gli hook.
- [ ] Testare argv/template, percorsi, flag, mutazioni request e lock con stub locali.
  Il servizio non è installato o abilitato da questi test.

## Task 2 — Bootstrap e pilot remoto, solo dopo i gate

**Files:** installazione dei soli template/script revisionati nel percorso dedicato;
report `docs/qa/2026-10-11-qa05-review.md`. Nessun file nei servizi Claude/Coolify.

**Interfaces:** launcher amministrativo `portfolio-qa-submit` accetta request ID
UUID registrato e avvia la unit fissa; non accetta comando, user, path o env arbitrari.
Stato letto da unit + manifest, non soltanto `active`.

- [ ] Se G-CODE sceglie bundle, creare bundle del branch/SHA autorizzati e verificarlo
  con `git bundle verify`/SHA prima del trasferimento; se GitHub, pubblicazione prima
  separatamente autorizzata. Clone nuovo; confrontare HEAD completo. Niente reset
  o switch nei vecchi repository e nessun push per iniziativa dell'implementatore.
- [ ] Dopo G-VPS creare utente senza shell/login SSH operativo, sudo o gruppo Docker;
  installare runtime verificato e browser della versione in lock sotto directory
  amministrative. Download da release/registry ufficiali con digest registrati;
  versioni non disponibili -> stop, non sostituzione implicita.
- [ ] Preparare il checkout senza `.env/.dev.vars/auth` e senza credenziali Cloudflare;
  generare solo config QA sintetica per build/Worker. Distinguere build di prova da
  deploy preflight: non compilare copiando segreti/config produzione.
- [ ] Verificare `systemd-analyze verify` delle unit; ownership e `test -r/-w` come
  portfolio-qa: altri workspace/home/backup/socket non accessibili, controller e
  request non scrivibili, solo proprio output scrivibile. Niente prove che leggono
  il contenuto di secret, neppure come canarino.
- [ ] Avviare Chromium sandbox e Workerd nel servizio; provare una richiesta esterna
  verso destinazione innocua approvata: deve fallire, loopback deve funzionare.
  Se AppArmor impedisce userns, proporre un profilo limitato al binario approvato
  all'owner; non disabilitare AppArmor o sandbox globalmente.
- [ ] Core profile seriale, misura picchi cgroup e log categoria OOM/timeout. Poi
  due submit simultanei: un solo job eseguito. Pressione risorse rinvia il secondo
  senza chiamare un modello. Disconnettere SSH, riconnettere e verificare lo stesso
  runId/SHA. Non serve spegnere il Mac tramite tool.
- [ ] Extended sullo stesso SHA: golden candidate Linux restano G-VISUAL; worker
  reale locale deve passare. In assenza baseline report UNVERIFIED, non GREEN globale.
- [ ] Codex verifica isolamento, sandbox, pid/cgroup cleanup, manifest e SHA; commit
  locale della documentazione/evidenza sanitizzata, ledger. Disabilitare solo i nuovi
  job in caso di rollback; non eliminare utenti/workspace/risultati automaticamente.

I cap 2–3 GiB/2 CPU sono iniziali: modifiche dopo misurazione richiedono review.
Nessuna credenziale di inferenza o di scrittura Git è necessaria per il runner.
