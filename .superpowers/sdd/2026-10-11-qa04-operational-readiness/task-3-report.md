# QA04 Task 3 — report implementazione locale

Data: 12 ottobre 2026. Base del worktree: `28f09c2`. Stato: implementazione
locale completata, review Codex pending; `REMOTE_BLOCKED`, Q1 aperto, QA05 non
avviato.

## Esito

Probe R2 read-only con SDK già presente, paginazione completa senza prefix,
conteggio safe integer, multipart fail-closed, timeout globale e massimo 100
richieste. Errori sono categorie sanificate. Lock export esclusivo O_EXCL/O_NOFOLLOW
0600, no-steal/no-retry e rimozione condizionata a identità inode. Transaction sotto
lock verifica metadata root/0600, path dedicato e SHA, freschezza <=24h, gzip/tar,
summary NDJSON Restic, selezione snapshot taggata, restore nell'albero originale,
confronto SHA e probe post-export. Il preflight usa metadata R2 misurati da poco e
stima `current + 2*archive + 67,108,864 <= 1,000,000,000`; blocca prima dello spawn
se probe/evidenza/budget non sono validi. Mai prune, delete, multipart abort o retry.

Native context legge soltanto file amministrativi fissi, root-owned e privati;
controlla digest del programma realmente eseguito, packet/registry/request/digest,
runtime Restic 0.19.1 e metadati del password file senza leggerne il contenuto.
Factory S3 esplicita con `maxAttempts:1`; executor shell=false, argv fissi, output
limitato e stderr scartato. Solo il context generato dal loader root-only è
accettato per apply; dry-run predefinito non apre client, segreti o processi.
`exportArtifact` restituisce `artifactSha256`. Service e template non sono stati
installati o invocati; timer privo di `OnCalendar`, con orario approvato 05:00
Europe/Rome annotato ma non attivabile finché bootstrap/collaudo non passano.

## Prove

- RED/GREEN: i test nuovi di R2 probe, lock, transaction e native context sono
  stati prima eseguiti contro moduli mancanti, poi resi verdi via implementazione.
- RED/GREEN: test di path traversal/non canonico del builder; fallivano prima
  della guardia di canonicalizzazione, passano dopo.
- Review Codex ha portato 6 finding in una fix wave: restore usa il path assoluto
  relativo alla root filesystem; cleanup è UUID/run-marker bound; tar usa argv
  valido; approval condivisa completa prima del client; executor ha allowlist
  backup/snapshots/restore e process group TERM→KILL bounded; signal già cancellato
  non invia richieste e il lock rifiuta symlink in ogni antenato. La regressione
  iniziale ha fallito 3/34 casi (path restore e alias del temp path); corretti e
  verdi nella suite finale.
- Suite QA04 aggregata, eseguita una sola volta dopo tutte le modifiche:
  `./node_modules/.bin/vitest run --config vitest.qa.config.js ops/qa --maxWorkers=1`
  — 13 file PASS, 71 test PASS, 4.32s.
- `git diff --check`: eseguito, nessun errore.

I test coprono paginazione e multipart mock, errori SDK/timeout/limite, path e
approval negativi, budget preflight, serializzazione, nonzero/timeout Restic,
restore/hash, program identity/digest/owner, CLI dry-run e rifiuto non-root.
Client/FS/credenziali sono sintetici. Un singolo processo Node innocuo creato dal
test verifica la terminazione bounded del runner; nessun Restic/tar/gzip operativo,
rete o processo di servizio è stato eseguito.

## Limiti e gate

Probe con SDK mock non dimostra quota, ACL o dati effettivi del bucket. Restic
0.19.1/Node 24.21.0 hanno bootstrap futuro autorizzato solo dopo review codice e
nuovo preflight: non installati né eseguiti qui. Non sono stati letti secret o
password reali. L'apply rimane bloccato finché il contesto root-owned non esiste,
il probe reale non riesce e credenziali ristrette/quota/custodia/copia offsite
verificata non risultano provate. La stima 2x+64 MiB è conservativa, non un hard
cap del provider o garanzia di costo. Nessun servizio/timer installato, abilitato
o lanciato; nessun accesso remoto, riavvio, push o modifica prodotto.

Prossimi passi: review Codex del diff; poi bootstrap isolato autorizzato solo dopo
nuovo preflight; pilot e prova della copia offsite; nessuna QA05 prima dei relativi
gate. Report canonico: `docs/qa/2026-10-11-qa04-review.md`.
