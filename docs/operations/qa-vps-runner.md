# Runner QA VPS — fondamenta locali

Stato al 18 ottobre 2026: `provision-plan.js` e `prepare-job.js` sono implementati con fixture locali e revisionati da Codex; [verifica mirata: 66 test passati](../qa/2026-10-18-qa-runner-p2-local-review.md). P2 resta aperto. Questi moduli non installano né avviano un runner e non sono un entrypoint privilegiato o un sandbox.

## Piano descrittivo

`buildProvisionPlan({ approval, readiness, runtimeManifest, now })` in `ops/qa/provision-plan.js` accetta un runtime esatto `{schemaVersion:1,node:{version,sha256}}`, con semver numerico completo e SHA-256 esadecimale minuscolo. Restituisce `{schemaVersion:1,operations,planDigest,blockers,executable:false}`. Il digest stabile copre solo versione schema, descrittori e runtime; non cambia con approval, readiness o orario. I descrittori riportano directory, identità, fasi, isolamento e limiti come dati, non come comandi installabili.

L'approval deve passare `validOperationalApproval`; readiness deve rispettare lo schema esatto prodotto da `evaluateReadiness`, essere PASS, senza ragioni, coerente per recovery e manutenzione, e avere `checkedAt` non futuro e non più vecchio di cinque minuti. L'evidenza offsite deve contenere timestamp e SHA, non essere futura e non superare 24 ore; modalità di manutenzione con reboot richiedono anche `postBootVerified`. Il digest approvato deve coincidere con quello candidato. Questi controlli aggiungono motivi di blocco e non trasformano mai il piano in autorizzazione: ownership nativa e gate remoto restano sempre non verificati e `executable` resta `false`. Il chiamante fidato fornisce le evidenze; questo modulo non legge policy o autorizzazioni dal filesystem o dall'ambiente.

## Preparazione di una run

`prepareJob({ request, sourceRoot, workspaceRoot, policy })` in `ops/qa/prepare-job.js` accetta una request con sole chiavi `{schemaVersion,runId,sha,profile}` e riusa `validateRequest`. La policy ha forma esatta `{sourceRoot,workspaceRoot,approvedShas,profiles}` e i suoi percorsi devono corrispondere agli argomenti. La policy di produzione e la sua ownership non sono implementate qui.

Le radici esistono già, sono directory canoniche non symlink, possedute dall'UID effettivo e non scrivibili da gruppo/altri. Devono essere disgiunte. Il modulo verifica il commit autorizzato e legge esclusivamente blob Git immutabili con `/usr/bin/git`, argomenti fissi e ambiente ristretto. Non usa checkout, working tree, hook, shell o codice del progetto. Rifiuta symlink, gitlink, percorsi non sicuri e collisioni `.qa-control`; applica limiti di 10.000 file, 8 MiB per blob e 100 MiB complessivi. La directory `<workspaceRoot>/<runId>` viene allocata una sola volta in modo esclusivo (0700); file normali ed eseguibili sono scritti esclusivamente con modalità 0600 e 0700. Un errore dopo l'allocazione lascia la directory parziale in quarantena, che non può essere riutilizzata o cancellata automaticamente.

Il risultato è `{root,sha,requestPath}`; `requestPath` indica una copia informativa in `.qa-control/request.json`, non policy autorevole. Non vengono creati `.git`, risultati finali o dipendenze, e non si eseguono installazione o suite. L'integrazione successiva deve valutare esplicitamente i prerequisiti Git di QX: questo snapshot senza `.git` non li soddisfa.

Le fixture locali non provano ownership root, readiness, isolamento, disconnessione o recovery reali sulla VPS. Nessun esito qui dichiara completati test core/browser o accettazione remota.

## Gate della successiva fetta P2

La prossima integrazione deve mantenere un controller indipendente, root-owned, con lock globale, request autorevole e stato RUNNING root-owned. Ogni job usa un filesystem root per-job; il suo output pipeline è una nuova directory annidata nel workspace, conservando containment ed esclusività di `runPipeline`. Dopo che il job è quieto, il controller esterno valida e sigilla gli artefatti regolari nella directory finale root-owned `/var/lib/portfolio-qa/runs/<UUID>`. Deve poter finalizzare anche dopo kill o reboot usando le prove d'identità QA08. Il job non può scrivere manifest e lock finali del controller, né leggere altri job, backup o segreti.

Sono ancora da implementare: lifecycle del servizio, lock e recupero operativi, sealing dei risultati, CLI trusted `--request`, policy persistente root-owned e integrazione source-SHA/QX. L'attivazione permanente resta subordinata a QA04 e al packet privilegiato revisionato; non installare basandosi sul solo digest candidato.
