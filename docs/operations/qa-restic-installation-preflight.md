# Restic QA — metadati per il bootstrap, non installazione eseguita

Codex, 12 ottobre 2026. Target VPS Ubuntu x86_64 osservato nel preflight.
Versione proposta dal piano QA04: **0.19.1**, non un upgrade automatico dei servizi.

Fonte: [release ufficiale](https://github.com/restic/restic/releases/tag/v0.19.1),
[metadati release](https://api.github.com/repos/restic/restic/releases/tags/v0.19.1).
Metadati letti da Codex; nessun programma scaricato, estratto, installato o eseguito.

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

Dipendenza di bootstrap da rendere esplicita: il programma QA amministrativo usa
Node e la libreria S3 già nel lock, ma il nuovo runtime indipendente non è ancora
predisposto sulla VPS. Non eseguire il programma dalla home/runtime di Claude per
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
o una sostituzione di `/usr/bin/node`. Nessun archivio scaricato in questa verifica.

Orario export approvato: 05:00 Europe/Rome, dopo backup locale 04:30. Attivazione
soltanto dopo collaudo; job QA sempre on-demand. La manutenzione/reboot richiede
la copia offsite già verificata, mentre il bootstrap produce quella prima prova.
