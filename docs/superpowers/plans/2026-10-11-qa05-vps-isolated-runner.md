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
- G-VPS/G-CODE e readiness QA04 prima di apply permanente. Eccezione Task0
  temporanea approvata il 12 ottobre, senza backup offsite. Vietato usare `--no-sandbox`.

## Task 0 — Pilot temporaneo approvato, unit e build reali prima del backup

**Files:** creare `ops/qa/pilot/{sandbox,runner}.js` e i rispettivi test.
Nessuna modifica al prodotto, ai moduli QA01 o al provisioning permanente.
**Interfaces:** `buildPilotArgv({mode,runId,sha,stageRoot})` produce array argv di
`/usr/bin/systemd-run`, senza eseguirlo. `preparePilot` e `runPilot` sono funzioni
del runner non privilegiato; CLI `--mode prepare|run --run-id UUID --sha SHA`.
Input readonly `/input`; runtime readonly `/runtime`; state deterministico
`/var/lib/portfolio-qa-pilot-<UUID>`. Consuma `suiteDescriptors`, `runChild`,
`suiteAdapter`, `normalizeUnitReport`, `createManifest/recordSuite/finalizeManifest`
e `writeReport` esistenti. Report dettagliato dell'implementatore nel ledger ignorato.

- [ ] RED: argomenti non stringa, UUID/SHA invalidi, modalità arbitraria, path
  stageRoot con traversal/spazi/symlink-path non canonico; nessun argv prodotto.
  Stage ammesso `/var/tmp/portfolio-qa-pilot.` + esattamente 8 caratteri alfanumerici.
- [ ] Builder con unit `portfolio-qa-pilot-<UUID>-prepare|run`, Type=exec,
  DynamicUser=yes, User=qa-pilot, RootDirectory=<stageRoot>/root,
  StateDirectory=portfolio-qa-pilot-<UUID>, StateDirectoryMode=0700,
  UMask=0077, NoNewPrivileges=yes, CapabilityBoundingSet vuoto,
  ProtectSystem=strict, ProtectHome=yes, PrivateTmp=yes, PrivateDevices=yes,
  ProtectProc=invisible, ProcSubset=pid, MountAPIVFS=yes, KillMode=control-group,
  MemoryHigh=2G/MemoryMax=3G, CPUQuota=200%, TasksMax=256, RuntimeMaxSec=20min,
  TimeoutStopSec=10s, Restart=no, StandardOutput=null/StandardError=null.
  Non usare `--collect`: il controller raccoglie metadati finali prima del GC.
  BindReadOnlyPaths solo /usr, /bin, /lib, /lib64, runtime Node e stage/source:/input.
  Preparazione aggiunge solo /etc/ssl/certs e /etc/resolv.conf e rete esterna;
  run ha PrivateNetwork=yes e nessun file host /etc, home, /srv, /data o socket.
  Il builder non eredita env e non accetta comandi, uid o mount dal job.
- [ ] Il runner rifiuta uid0 nel CLI e verifica argv, state non symlink,
  directory nuova per snapshot, source readonly e assenza di .git, node_modules,
  .env reali, .dev.vars, .npmrc e file credential. Copia solo snapshot sorgente
  già revisionato; input con symlink/file speciali fallisce, mai seguili.
  Genera wrangler.json soltanto da wrangler.example.json nel snapshot nuovo:
  valori R2/Access fittizi, nessun dominio/dato reale. Non modificare i sorgenti.
  `npm ci --ignore-scripts --no-audit --no-fund`, cache nella propria state,
  due percorsi config npm nuovi/assenti distinti. Niente browser download/apt.
  Env dei child whitelist PATH=/runtime/bin:/usr/bin:/bin, HOME e TMPDIR nella
  propria state, PUBLIC_SITE_ORIGIN=https://qa.invalid, ALLOW_PLACEHOLDER_CSP=1,
  CI=1; nessuna eredità da process.env o credential di altri utenti.
- [ ] `runPilot` esegue serialmente SOLO unit descriptor (maxWorkers=1) e build
  di QA01 in snapshot, timeout invariati salvo massimo job 20min. Unità usa la
  stessa allowlist skip di QA01. Report/artefatti/log privati dentro state;
  riusare adapter e report, non inventare conteggi. Quattro suite browser/footer/
  readiness richieste dal core sono BLOCKED con motivo esplicito: runtime browser
  non predisposto in questo pilot; Worker/visual NOT_RUN. Non ridurre requiredSuites
  e non dichiarare PASS globale anche con unit/build verdi. Nessuna inferenza AI.
- [ ] Test reali filesystem temporanei, env minimizzato, source vietato/symlink,
  output nuovo e niente overwrite; test stub child per unit FAIL/PASS/report assente,
  timeout e build FAIL, schema del manifest e mancata certificazione browser.
  RED/GREEN del focus, poi `node node_modules/vitest/vitest.mjs run --config
  vitest.qa.config.js`; commit esatto dei quattro file, niente scratch forzato.
- [ ] Codex revisiona; solo poi bootstrap amministrativo temporaneo: nuovo stage
  da mktemp, archive/hash Git verificati, source sigillato root-owned e mount
  readonly. Usare esclusivamente argv revisionato, non eval/shell del job.
  Testare come DynamicUser isolamento da /home,/root,/srv/claude,/data e socket
  con controlli di visibilità, non lettura dei segreti; rete esterna bloccata nel
  job e uid/cgroup osservati. Seconda sessione verifica servizi preesistenti.
  Salvare risultati reali + SHA + stato systemd, lasciando FAIL/BLOCKED reali.
  Se preparazione manca di OS dependency: fermarsi, niente installazione globale.
  Nessuna cancellazione automatica di state/stage o unità altrui, nessun reboot.


## Task 0B — Chromium privato e canary sandbox, approvato13ottobre

Estensione circoscritta del pilot, non provisioning permanente. Un Luna6,
Codex review prima di ogni esecuzione reale; download del solo Chromium bundlato
previsto da Playwright nel lock, non Chrome globale. Browser/site test dopo
canary sandbox PASS; AppArmor o libreria mancante => BLOCKED, niente bypass.

**Files:** creare `ops/qa/pilot/chromium.js`, `chromium.test.js`; modificare
soltanto `sandbox.js`, `sandbox.test.js` per le tre modalità fisse aggiuntive.
Nessun prodotto/dependency/schema, runner unit/build o policy OS modificato.
**Interfaces:** `prepareChromium`, `canaryChromium`, `runChromium` e CLI
`--mode prepare-chromium|canary-chromium|run-chromium --run-id UUID --sha SHA`;
`buildPilotArgv` resta producer di soli argv, non esegue processi.

- [ ] Reuse `preparePilot` per nuova snapshot/npm/fakeWrangler, nessun overwrite.
  Download via CLI Playwright installata dal lock, argv fisso `install chromium
  --no-remove --no-progress` (include headless shell per script esistenti).
  Mai `install-deps`, `--with-deps`, browser branded, update o npx remoto.
  PLAYWRIGHT_BROWSERS_PATH nella sola StateDirectory/browsers, HOME/TMPDIR/cache
  privati, env child allowlist+valori QA letterali; nessuna eredità env/overrideCDN.
  Log0600 e manifest wx con runID/SHA/versione Playwright/revisioni browsers.json;
  stato assente/fallito blocca gli stadi successivi. Download max10min.
- [ ] Builder usa identiche protezioni DynamicUser/RootDirectory, limiti e mount
  del Task0. Soltanto prepare-chromium ha resolver/cert pubblici e rete esterna.
  Canary/run hanno PrivateNetwork=yes, BindReadOnlyPaths aggiuntivo fisso
  `/var/lib/private/portfolio-qa-pilot-<UUID>/browsers:/browsers` e ReadOnlyPaths
  della copia state `/var/lib/portfolio-qa-pilot-<UUID>/browsers` (non solo alias).
  Environment fissa PLAYWRIGHT_BROWSERS_PATH=/browsers, HOME/TMPDIR propri.
  Dopo download Codex sigilla root-owned browser e sidecar prima della canary;
  nessun gruppo Docker/sudo, nessuna modifica a AppArmor/sysctl.
- [ ] Canary/run rifiutano uid0, source non valido, marker IDs/SHA/versione
  diversi, link/path traversal, binario mancante o W_OK sulle due copie browser.
  Reuse `probeIsolation`: source/protected-path checks prima dello spawn.
  Importare Playwright dalla snapshot, non dalla home utente o node_modules/input.
  Launch tramite `launchOptions({engine:'chromium',platform:'linux'})` condiviso,
  chromiumSandbox deve essere true; niente --no-sandbox/ignoreDefaultArgs,
  esecutablePath arbitrario, proxy, argomenti o ambienti dal job.
  Canary timeout10s su una pagina statica sintetica senza HTTP esterno, titolo
  e heading verificati; screenshot/report/log privati wx, browser chiuso in finally.
  Errori bootstrap/sandbox in report BLOCKED con categoria e log diagnostico;
  non chiamarli bug del sito. Versione/browser path/digest osservati registrati:
  digest è inventario misurato, non firma/checksum ufficiale del vendor.
- [ ] Solo dopo canary PASS dello stesso SHA/run: `runChromium` avvia via runChild
  script QA esistente `scripts/qa/public-pages-browser.js --engine chromium --out
  <state>/chromium-site`, env BROWSERS_PATH=/browsers e QA_BROWSER_CHANNEL vuoto.
  Nessun form reale/API/R2/dati produzione: fixture script e loopback nella rete
  privata; log e report0600, seriale, timeout10min. Adapter browser QA01 invariato
  valida il report; assente/malformed non PASS. Questo stadio attesta soltanto
  Chromium/site, non unit/build/WebKit/footer/readiness/Worker o baseline approvate.
  Gli ultimi rimangono NOT_RUN/BLOCKED nel riepilogo parziale, non PASS globale.
- [ ] RED/GREEN per modalità/request nonstringa/extrafields; Download scoped e
  flags vietati; marker mismatch/overwrite/symlink; source/protected path/UID0;
  browser writable => zero launch; sandboxtrue/assertions page; failure=>BLOCKED,
  canaryfailed=>zero sitechild; report siteassente=>UNVERIFIED. Test FS temporanei
  e adapter fake; focus+aggregata QA, commit esatto dei4file, scratch ignorato.
- [ ] Codex review, preflight fresco, source archive SHA/hash controllati meno
  wrangler.json; nuovo UUID/stage. Esecuzioni prepare/canary/site separati, source
  e browser readonly; categoria errore reali conservata. Stop su security gate,
  no loop di retry per AppArmor, nessuna installazione OS. Solo dopo canary PASS
  reale procedere ai test sito; conservare report e artefatti privati.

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
