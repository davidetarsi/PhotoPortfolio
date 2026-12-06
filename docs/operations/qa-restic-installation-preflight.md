# Strumenti QA — preflight e bootstrap isolato verificato

Codex, 12 ottobre 2026. Target VPS Ubuntu x86_64 osservato nel preflight.
Versione proposta dal piano QA04: **0.19.1**, non un upgrade automatico dei servizi.

Fonte: [release ufficiale](https://github.com/restic/restic/releases/tag/v0.19.1),
[metadati release](https://api.github.com/repos/restic/restic/releases/tags/v0.19.1).
Prima del bootstrap erano stati letti soltanto i metadati. Il bootstrap autorizzato
è stato successivamente eseguito il 12 ottobre; evidenza e limiti nella sezione finale.

| Campo | Valore verificato nei metadati ufficiali |
| --- | --- |
| Archivio Linux | restic_0.19.1_linux_amd64.bz2 |
| Byte archivio | 10107515 |
| SHA-256 archivio | f415415624dcc452f2a02b8c33641791a8c6d6d3b65bbb3543fcf9a25151585c |
| SHA-256 file SHA256SUMS | fb520966ee01d2a3d4219c66762c66efa56300833b6f639f36082b7462f91cb8 |
| SHA-256 file SHA256SUMS.asc | 649f3a48d322c3d7a457ef58e2dc4c5094b1f823192cdbac3f092ea23e194d9a |

URL archivio:
`https://github.com/restic/restic/releases/download/v0.19.1/restic_0.19.1_linux_amd64.bz2`.
Percorso finale previsto: `/opt/portfolio-qa/restic/0.19.1/restic`, root-owned,
non modificabile dagli utenti job/AI e senza sostituire altri binari.

Il checksum riportato è dell'archivio compresso, **non** del binario estratto.
Il digest del binario va calcolato dopo estrazione verificata e registrato nel
manifest amministrativo `/etc/portfolio-qa/restic-runtime.json`; non inventarlo
né copiare quello del bz2 in quel campo. Signature GPG non verificata da Codex:
metadati GitHub e hash non sono una certificazione completa della supply chain.

Prima del bootstrap: revisione di piano/versione/provenienza, gate operativi e
preflight VPS aggiornato, staging privato, verifica byte/digest prima di qualsiasi
esecuzione; nessun upgrade, sudo globale ai job o modifica servizi esistenti.
Nessun timer installato. Password recupero custodita dall'utente; copia protetta
VPS e credenziali ristrette R2 ancora da inserire senza chat/log/repo.

Dipendenza di bootstrap: il programma QA amministrativo usa Node e la libreria S3
già nel lock. Il runtime Node è ora predisposto, ma helper e dipendenze S3 non sono
stati installati sulla VPS. Non eseguire il programma dalla home/runtime di Claude per
aggirare l'isolamento; concordare il bootstrap dei soli strumenti necessari prima
della prima copia offsite, distinto dall'installazione del runner/servizi QA05.

Aggiornamento umano del 12 ottobre: Davide autorizza **soltanto** il bootstrap
isolato di Node 24.21.0 e Restic 0.19.1, dopo review del codice e nuovo preflight
VPS. Nessun runtime esistente modificato; nessun servizio, timer, upgrade o
riavvio. Questa eccezione permette predisporre i due strumenti prima della prima
copia offsite, non installare implicitamente runner, helper privilegiati o login AI.

Node verificato nel file checksum ufficiale:
`https://nodejs.org/dist/v24.21.0/SHASUMS256.txt`.
Archivio `node-v24.21.0-linux-x64.tar.xz`, SHA-256
`fd8e59d5a511510f6a298afb548f18c7d2b1be404d8b4a27d94fbe49f56cb2d6`.
URL `https://nodejs.org/dist/v24.21.0/node-v24.21.0-linux-x64.tar.xz`.
Destinazione prevista `/opt/portfolio-qa/runtime`, non un Node nella home Claude
o una sostituzione di `/usr/bin/node`. Il preflight dei metadati non aveva scaricato
archivi; il successivo bootstrap li ha scaricati e verificati.

Orario export approvato: 05:00 Europe/Rome, dopo backup locale 04:30. Attivazione
soltanto dopo collaudo; job QA sempre on-demand. La manutenzione/reboot richiede
la copia offsite già verificata; il bootstrap predispone i soli strumenti per il
successivo export/restore, che produrrà quella prima prova.

## Esito bootstrap — 12 ottobre 2026

Review locale del codice completata prima della mutazione. Nuovo preflight alle
16:16:07 UTC: target ancora assenti, nessuna unità fallita, Docker/Tailscale/backup
locale attivi, spazio e memoria adeguati. Archivi ufficiali scaricati nello staging
privato root `/var/tmp/portfolio-qa-bootstrap.7FJ7mg`, entrambi verificati con i
digest sopra prima dell'estrazione/esecuzione. Firma GPG non verificata.

| Strumento | Percorso verificato | SHA-256 del binario estratto |
| --- | --- | --- |
| Node 24.21.0 | `/opt/portfolio-qa/runtime/bin/node` | `7fde7b8afa198da66257f42ee2001d874c7355631e6d1579a5fb5ef1f246df4c` |
| Restic 0.19.1 | `/opt/portfolio-qa/restic/0.19.1/restic` | `20d4142678d0d95ec11a4759def1b73fd9190abc9ca19e4b62d067c0b387e639` |

Incidente rilevato e corretto: sulla VPS mancava `bzip2`. Una pipeline senza
`pipefail` ha inizialmente creato un file Restic vuoto; il controllo di dimensione,
hash e output effettivo della versione ha impedito di considerarlo valido.
L'archivio compresso è stato nuovamente verificato, poi decompresso usando il
modulo `bz2` del Python di sistema in modalità isolata, senza installare pacchetti.
Output nuovo creato in modo esclusivo, limitato a 100 MiB; soltanto il nostro
target vuoto già verificato è stato sostituito. Binario finale: 30.941.346 byte.
Per bootstrap futuri usare `set -euo pipefail`, verificare file non vuoto e versione
attesa, non affidarsi al solo exit code o a un messaggio finale dello script.

Nuova sessione SSH alle **16:39:13 UTC (18:39 Europe/Rome)**: versioni effettive
`v24.21.0` e `restic 0.19.1 compiled with go1.26.4 on linux/amd64`; binari e directory
root-owned 0755. Verificato che `claude` e `claudectl` non possano scrivere su target
o directory contenitrici. Docker, Tailscale e `vps-backup.timer` attivi; nessuna
unità fallita. `/etc/portfolio-qa` e le unità offsite service/timer ancora assenti.

Staging conservato privato, senza credenziali. Nessun helper, dipendenza S3,
credenziale, servizio, timer, upgrade o riavvio installato/eseguito. Nessuna copia
R2 o prova di restore offsite effettuata: il bootstrap predispone gli strumenti,
**non produce da solo quella prova**. Q1 e QA04 remoti rimangono aperti.
