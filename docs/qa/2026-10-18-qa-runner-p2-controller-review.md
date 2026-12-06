# P2 — review controller locale

Codex, 18 ottobre 2026. Implementazione: unico agente Luna 6 del punto P2.
Piano: [controller P2](../superpowers/plans/2026-10-18-qa-runner-p2-controller.md).

## Esito

Approvati nel perimetro locale: lock globale, controller a due fasi, recovery QA08,
lettura protetta delle richieste, worker a percorsi fissi, sealing e indice dei
diagnostici, CLI trusted e descrittori non eseguibili del servizio.

Verifica finale di Luna: **12 file, 126 test passati, exit0**; comando e output
nel report privato `.superpowers/sdd/2026-10-18-qa-runner-p2-controller/implementation-report.md`.
Codex ha letto diff/sorgenti/test ed evidenze e confrontato i 14 hash dei file
codice/test: tutti coincidenti con quelli successivi al run. Nessuna riesecuzione
duplicata da parte del controller; aggiornamenti finali soltanto documentali.

La review ha fatto correggere: release del lock su errore senza quiete; confronto
con l'identità salvata, non soltanto expected/observed fra loro; request autorevole
0444 montabile dal worker; runtime Node/npm dedicato; letture bounded/no-follow;
conservazione quality/diagnostici; rebase dei path e revalidazione del manifest;
allocazione dei buffer proporzionata ai file e inventario streaming; recovery
dei manifest assenti/malformati e timeout distinti dagli altri errori.

Decisione di rappresentazione: un errore di preparazione non inventa una suite
FAIL. Dopo ammissione viene conservato separatamente come errore di fase; QA08
produce CANCELLED solo con prova dead concorde, altrimenti UNVERIFIED. Il costo
di questa scelta è un'etichetta aggregata meno diretta: motivo/exit della fase
restano nel gate e nel phase-state per evitare ambiguità.

## Non consegnato né certificato

**P2 operativo resta aperto.** Mancano il binding nativo del controller e relativo
observer systemd/cgroup, l'enforcement registry-only e il packet root-owned di
attivazione/readiness. Nessuna unità installabile è stata emessa al posto di questi
componenti; service-plan restituisce sempre `executable:false`.

Nessun accesso VPS/installazione, prova kernel/sandbox/disconnessione, push o deploy.
QA04 backup/restore resta gate della permanenza. Pressione risorse e quiete reali
richiedono osservazioni native, non i fake dei test locali. P1 storico exit1 UNKNOWN
resta tracciato. P3 può iniziare sulle sole parti locali indipendenti; P4 remoto no.
