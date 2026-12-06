# QA05 current unit/build pilot — esito Task 1 + Task 2

**Esito limitato:** prova Linux attribuita al candidato immutabile `93a05af49cc8281149b99553c0e144fd2e44a706`; prepare PASS, run QA globale FAIL. Non è un core completo, un runner permanente o una prova browser. Run ID `8274652a-99ce-44d7-8101-f930d8767fef`; stage `/var/tmp/portfolio-qa-pilot.sN1RCFxt`; state `/var/lib/private/portfolio-qa-pilot-8274652a-99ce-44d7-8101-f930d8767fef` (la vista `/var/lib/portfolio-qa-pilot-<UUID>` è symlink).

## Provenienza e trasporto

Archivio del solo commit candidato: 745 file, 10,397,543 byte, SHA-256 `d6e36b0f9f1526209d0c67be464885562ce58249f38727094c99a1d6deb99c47`. Esclusi `.claude/launch.json` e `wrangler.json`; resta `wrangler.example.json` per config sintetica. Hash approvati e verificati prima e dopo sealing: admin `e97626758b17ccaf673ed5ee281175b2e6b0374e2073600567b4b4ede2b30ec6`; manifest `500984ff26cec06c7bbb338d33e5dbcadef9e834fbd45f017498d52827f6eb71`; prepare packet `7a4c6f566ef454fc081fef83dc29205a59b7245a853a3ea0a05fc53254cc5c5f`; run packet `79224fac24122e775f3f36ded0fe3dc84cb46ea619eadc1098667ddae919f601`. Upload nuovo `/var/tmp/qa05-upload.K9m2Wx7A`, root-owned `0700`, admin `0500`, altri file `0400`.

Il preflight fresco del 16 ottobre (11:18 UTC) e la seconda sessione indipendente hanno confermato `vps-agent/davide`, Node `v24.21.0` con SHA `7fde7b8afa198da66257f42ee2001d874c7355631e6d1579a5fb5ef1f246df4c`, Docker/Tailscale attivi, nessuna unit QA concorrente, ~5.78 GB RAM disponibile e ~113.16 GB liberi. Stage e state erano assenti prima della preparazione. Il prepare ha eseguito `npm ci --ignore-scripts --no-audit --no-fund` nella state privata e prodotto marker PASS per SHA/run ID corretti. L’operatore ha usato un solo prepare e un solo run.

## Risultati osservati

| Suite | Esito | Exit | Durata |
|---|---:|---:|---:|
| unit | FAIL | 1 | 237.236 s |
| build | PASS | 0 | 97.279 s |
| browser-chromium | BLOCKED | — | — |
| browser-webkit | BLOCKED | — | — |
| footer | BLOCKED | — | — |
| readiness-contract | BLOCKED | — | — |

Global `pilot-run` e manifest: FAIL. Vitest riporta 405 suite, 401 passate, 4 fallite; 1,697 test, 1,674 passati, 20 falliti, 3 pending/skipped. I 3 skipped osservati coincidono con allowlist candidato: i due casi opt-in di `scripts/projects-preview.integration.test.js` (preview HTTP isolata) e il fallback `custom slots wiring resolves the template landing when custom/ is absent` in `src/core/custom-slots.test.js`. Visual e Worker sono `NOT_RUN`; nessun PASS del core.

Nel campo `testResults` sono elencati tre file sorgente failed: `scripts/qa/performance/run.test.js` (12 assertion; fixture `/private/tmp/qx4-run-*`), `scripts/qa/pipeline/report.test.js` (3; `/private/tmp/qa-report-quality-*`), `scripts/qa/quality/report.test.js` (5; `/private/tmp/quality-report-*`). Sintesi errori: `ENOENT: mkdtemp <fixture sotto /private/tmp>`, path assente nell’ambiente Linux. I test toccano fixture temporanee, preview simulata e report qualità; sulla sola evidenza non è dimostrato un difetto prodotto. Il contatore Vitest riporta 4 suite fallite, mentre i records failed visibili sono 3 file sorgente; quarto record non identificato (`UNVERIFIED`). Non si chiama `405` numero di file.

## Isolamento e postflight

Il probe del runner ha osservato DynamicUser UID `62815`; `R_OK|X_OK=false` per `/home`, `/root`, `/srv/claude`, `/data`, `/run/docker.sock`. Metadata `/root` visibili ma senza accesso. Proprietà effettive: `PrivateNetwork=yes`, `ProtectSystem=strict`, `ProtectHome=yes`, `DynamicUser=yes`, `KillMode=control-group`, RootDirectory `/var/tmp/portfolio-qa-pilot.sN1RCFxt/root`; cap `CPUQuota=200%`, `MemoryHigh=2G`, `MemoryMax=3G`, `TasksMax=256`, `RuntimeMax=20min`, stop timeout 10 s. Misure unit: `MemoryPeak=635711488` byte (~606 MiB), `CPUUsageNSec=383771077000` (~383.8 s CPU), `TasksCurrent` campionato 34 e 46 durante run. I cap non sono presentati come misure.

Launcher run: exit 1, no timeout/spawn error; unit `Result=exit-code`, `ExecMainStatus=1`, `MainPID=0`; postflight quiet con cgroup vuoto/assente. Seconda sessione alle 11:28:11 UTC: Docker/Tailscale ancora attivi; unit residuale `loaded/failed`, `FragmentPath=/run/systemd/transient/...`, `UnitFileState=transient`, senza PID/cgroup. Nessun file unit in `/etc/systemd/system` o `/run/systemd/system`; la unit transient compare in `systemctl --failed` e resta intatta, senza reset/cleanup. Stage, upload e state sono conservati.

## Hash report VPS

Le copie locali sono in `.superpowers/sdd/2026-10-16-qa05-current-unit-build-pilot/evidence/`; directory `0700`, file `0600`. Hash locali coincidenti con la VPS:

| Evidenza allowlistata | SHA-256 |
|---|---|
| `pilot-prepare.json` | `35980746efdcbbadf5590f64d821f0dbd7317ecbe7256813967fd31aa5dbd20a` |
| `pilot-run.json` | `9dffe95c1939a3bf46b266d219b2bed65a3b501e299987d59a94ee12b1d98f31` |
| `qa/manifest.json` | `63692cd073f34a86f4ad53d51039992b139c7f1f450d91fc2d7af12ecbfc0496` |
| `qa/unit.json` | `e9ee7e7059417a54366471cacc5c4933dcc429e527badda31ddefaa5b20222cd` |
| `launcher-run.json` | `8635860ae15849d7ce0449d7c6c2ca95814f3f7f6c4f982681aafdc86a47517a` |
| `qa/logs/unit.log` | `e122862ea7c0eaa096fa2174af97b2cfb7a8c683aa96fb7f3073c6e3f0f1084d` |
| `qa/logs/build.log` | `4dd4117189b6b19483aaafc9ab05e4787ff4b93e1058478e01e766cc9f0f8d76` |
| `qa/report.md` | `8677bd468407b3d34bc19cb6764c6bbf66a0acb1e7014c31277695cc3dfbc15d` |

I JSON allowlistati restano nello state/stage remoto conservato; qui sono riportati hash e sintesi. Nessun cleanup, retry, nuovo run o commit. Restano fuori browser/WebKit, visual, Worker, test disconnessione, backup/R2 e tutti i gate umani PhotoPortfolio (design/contenuti, dominio/rotte/privacy e prove reali/accessibilità).

Dettagli completi e sequenza evidenze: [report SDD Task 2](../../.superpowers/sdd/2026-10-16-qa05-current-unit-build-pilot/task-2-report.md); pacchetto e review Task 1: [report SDD Task 1](../../.superpowers/sdd/2026-10-16-qa05-current-unit-build-pilot/task-1-report.md).
