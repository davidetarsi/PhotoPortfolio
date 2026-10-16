# QA05 portable unit/build — fixture corrette

## Esito

`RUN_COMPLETED / GLOBAL_BLOCKED / POSTFLIGHT_QUIET` sul candidato `2f6432a357b026479a55d2f7f7ffbc560742e845`. Dopo la precedente interruzione, la conferma umana del 16 ottobre ha autorizzato il seguito esclusivamente via SSH. Prepare PASS e un solo run sono stati eseguiti; nessun retry.

## Identità preparata

- Run ID: `63a75fbf-14a8-4de9-b18a-4ed63c449ec2`.
- Stage previsto: `/var/tmp/portfolio-qa-pilot.27VivnZ5`.
- Upload effettivo e conservato, sigillato: `/var/tmp/qa05-upload.P7mK4dQx`.
- Archivio Git: 750 file, 10,407,769 byte; SHA-256 `f264ab1105a7b01be6d429cfe385cf9921db97a403300d0638985ea9aaf2021a`.

## Preflight e stato VPS osservato

Due sessioni SSH read-only il `2026-10-16` alle `11:57:52Z` e `11:58:00Z` hanno verificato host `vps-agent`, utente `davide`, Docker e Tailscale `active`, RAM disponibile ~5.83 GB e ~5.79 GB, filesystem `/` con ~115.37 GB disponibili. Node era `v24.21.0`; SHA del binario `7fde7b8afa198da66257f42ee2001d874c7355631e6d1579a5fb5ef1f246df4c`; runtime e binario `root:root 755`.

Dopo la conferma umana del 16 ottobre, il preflight è stato ripetuto in due sessioni read-only alle `12:04:10Z` e `12:04:25Z`: identità, risorse e servizi erano conformi, Node aveva la stessa versione e SHA; non risultavano QA attivi. La vecchia unit failed/transient è rimasta intatta e i nuovi stage/state erano assenti.

Non risultavano unit QA attive. Era presente soltanto l’unit failed/transient del pilot precedente, con PID zero e cgroup vuoto; è rimasta intatta. I nuovi target stage e state risultavano assenti al preflight. Nessuna credenziale è stata letta.

## Artefatti trasferiti e sigillati

Gli hash sotto sono stati verificati sulla VPS prima e dopo il sealing. La directory è `root:root 0700`; l’operatore `root:root 0500`; manifest, archivio e packet `root:root 0400`.

| Artefatto | SHA-256 |
|---|---|
| `admin-prepare.mjs` | `fddcf788c8df5eab47155c86a4818f272c90102e04dcc43a5f5aeee062971552` |
| `manifest.json` | `4afe439b53810c7455de4cb2c3bc68b538321a378fcaa65fdca41b8015bd25c4` |
| `candidate-source.tar.gz` | `f264ab1105a7b01be6d429cfe385cf9921db97a403300d0638985ea9aaf2021a` |
| `prepare.argv.json` | `69e8ad9a319fe5e43e63a9b50cd074c5ee3ecb4998b5914b4480d44d43caaab0` |
| `run.argv.json` | `d0eb9c61fb26b8cec806ea5586aec49e96a22d8f5890b7fd26f9113f566befab` |

Durante il sealing, `chown` senza `sudo` è fallito per l’utente `davide`; il successivo controllo ha confermato hash invariati e proprietà ancora `davide:davide`. Il sealing pianificato è poi riuscito con `sudo -n` sui soli cinque file e sulla directory upload prevista.

## Esecuzione e risultati

Un primo tentativo di prepare locale, privo del prefisso SSH, è stato respinto dall’auto-review. Dopo la conferma umana successiva, il prepare remoto è stato eseguito una volta; `pilot-prepare.json` riporta `PASS` e SHA/run ID esatti. Il run remoto è stato eseguito una volta e ha terminato con exit 2 in 5m26.632s. Launcher: unit `exit-code`, `ExecMainStatus=2`, `MainPID=0`, cgroup assente (`ENOENT`), postflight quiet.

Esiti: build `PASS`; unit `UNVERIFIED` con exit 1; pilot run e manifest core `BLOCKED`. Chromium, WebKit, footer e readiness-contract sono `BLOCKED` perché il runtime browser non era provisionato. Visual e Worker `NOT_RUN`.

Il JSON Vitest riporta 405 suite (403 passate, zero fallite, due pending) e 1697 test (1694 passati, zero falliti, tre pending/skipped); `success=true`. Nel JSON non è presente un contatore `unhandledErrors`, quindi l’assenza non è attestata da quel campo. Le assertion records sono coerenti con 1694 pass e 3 skip. L’adapter `normalizeUnitReport` (`adapters.js:31`) ignora `numPendingTestSuites`, quindi marca la suite `UNVERIFIED` per mismatch. Questo non chiarisce l’exit 1 del processo; la causa resta `UNKNOWN`. La scansione mirata di `qa/logs/unit.log` ha restituito solo righe riepilogative `failed: 0`, senza errori Vitest, unhandled o teardown pertinenti. Il log raw non è stato copiato.

Il JSON `pilot-run` riporta UID DynamicUser 62815 e accesso negato ai percorsi protetti verificati. Per `/root`, la metadata visibility via `lstat` era `true` nonostante accesso negato; non equivale a lettura dei contenuti. Cap unit effettivi non osservati durante il run: `UNVERIFIED`. Il launcher ha riportato runtime 5m26.632s, CPU 6m14.590s, memory peak 564 KiB, swap peak 0 B.

Il postflight del `2026-10-16 12:16:47Z` ha confermato Docker/Tailscale active, nessuna unit QA attiva, unit propria `loaded/failed` con PID zero e cgroup vuoto, fragment transient, e nessun file unit proprio sotto `/etc/systemd/system` o `/run/systemd/system`. Non sono stati eseguiti reset o cleanup.

I cinque JSON allowlistati sono in `.superpowers/sdd/2026-10-16-qa05-portable-unit-build-pilot/evidence/` con directory `0700`, file `0600` e hash locali coincidenti con quelli remoti:

| JSON | SHA-256 |
|---|---|
| `pilot-prepare.json` | `c0c4e6c43b4ed529b0f431a9323f35e0cbf3d84731ab41ad1bf6987f6d5487e0` |
| `pilot-run.json` | `c8b9cf2498de66f417752682483594bae7e79e929251b9bc7469e6fd18535f7c` |
| `qa-manifest.json` | `5fada5fb8124e9e38eb4b1c3d950359edd290097a2ae0ec35e380c66802e3bae` |
| `qa-unit.json` | `f2e749eb8a238dd5326267a0663fa1c65ec110893a220bc7647d973714cc3349` |
| `launcher-run.json` | `355346c029749e9bd593f7993963236d6045aa091daac5ef0795a647b98abe39` |

Il file `qa-unit.patch-normalized-invalid.json` è una copia non valida per hash, conservata separata e non usata come prova.

Il report dettagliato è in [task-2-report.md](../../.superpowers/sdd/2026-10-16-qa05-portable-unit-build-pilot/task-2-report.md).

## Confronto con la prova precedente

Il precedente pilot sul candidato `93a05af49cc8281149b99553c0e144fd2e44a706` ha avuto unit FAIL e build PASS, con esito complessivo FAIL per errori legati alle fixture temporanee Linux. Il nuovo candidato aveva superato localmente 24/24 test delle fixture prima del run VPS; la sua prova Linux corrente è distinta: build PASS, unit exit 1 `UNKNOWN` e classificazione `UNVERIFIED`, pilot globale BLOCKED.

Browser, Worker, verifica visuale, disconnessione e backup non sono stati provati. L’upload sigillato è stato conservato; nessun cleanup, reset dell’unit precedente, modifica permanente, commit o push è stato eseguito.
