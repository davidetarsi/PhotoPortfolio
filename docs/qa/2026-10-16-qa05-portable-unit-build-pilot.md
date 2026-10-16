# QA05 portable unit/build — fixture corrette

## Esito

`NOT_RUN` sul candidato `2f6432a357b026479a55d2f7f7ffbc560742e845`. Il prepare e il run VPS non sono stati eseguiti; non esiste un esito unit/build Linux da attribuire al nuovo candidato. Una nuova conferma umana esplicita è necessaria prima di qualunque comando privilegiato remoto.

## Identità preparata

- Run ID: `63a75fbf-14a8-4de9-b18a-4ed63c449ec2`.
- Stage previsto: `/var/tmp/portfolio-qa-pilot.27VivnZ5`.
- Upload effettivo e conservato, sigillato: `/var/tmp/qa05-upload.P7mK4dQx`.
- Archivio Git: 750 file, 10,407,769 byte; SHA-256 `f264ab1105a7b01be6d429cfe385cf9921db97a403300d0638985ea9aaf2021a`.

## Preflight e stato VPS osservato

Due sessioni SSH read-only il `2026-10-16` alle `11:57:52Z` e `11:58:00Z` hanno verificato host `vps-agent`, utente `davide`, Docker e Tailscale `active`, RAM disponibile ~5.83 GB e ~5.79 GB, filesystem `/` con ~115.37 GB disponibili. Node era `v24.21.0`; SHA del binario `7fde7b8afa198da66257f42ee2001d874c7355631e6d1579a5fb5ef1f246df4c`; runtime e binario `root:root 755`.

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

## Perché il pilot si è fermato

Il successivo comando prepare è stato invocato per errore localmente sul Mac, omettendo `ssh vps`. L’auto-review ha rifiutato il comando perché avrebbe potuto creare stato o unità privilegiate locali e ha vietato workaround o esecuzione indiretta. Non è stato eseguito alcun tentativo successivo o bypass: prepare e run remoti non sono partiti.

Il report dettagliato è in [task-2-report.md](../../.superpowers/sdd/2026-10-16-qa05-portable-unit-build-pilot/task-2-report.md).

## Confronto con la prova precedente

Il precedente pilot sul candidato `93a05af49cc8281149b99553c0e144fd2e44a706` ha avuto unit FAIL e build PASS, con esito complessivo FAIL e failure legate alle fixture temporanee Linux, come documentato nel suo report. Dopo la correzione, il nuovo candidato ha superato localmente 24/24 test delle fixture. Questo risultato locale non sostituisce il run VPS: sul nuovo candidato l’esito Linux resta `NOT_RUN`.

Browser, Worker, verifica visuale, disconnessione e backup non sono stati provati. L’upload sigillato è stato conservato; nessun cleanup, reset dell’unit precedente, modifica permanente, commit o push è stato eseguito.
