# Runner QA VPS — fondamenta locali

Stato al 18 ottobre 2026: fondamenta/controller locali revisionati da Codex: [prima fetta, 66 test](../qa/2026-10-18-qa-runner-p2-local-review.md); [controller, 126 test](../qa/2026-10-18-qa-runner-p2-controller-review.md). I conteggi si sovrappongono e non vanno sommati. Anche il binding nativo locale è revisionato come candidato ([report Task 2](../../.superpowers/sdd/2026-10-18-qa-runner-p2-native/task-2-report.md), [review tecnica](../qa/2026-10-18-qa-runner-p2-native-review.md)). Nessun modulo permanente è stato installato o avviato sulla VPS. P2 operativo resta aperto.

## Piano descrittivo

`buildProvisionPlan({ approval, readiness, runtimeManifest, now })` in `ops/qa/provision-plan.js` accetta un runtime esatto `{schemaVersion:1,node:{version,sha256}}`, con semver numerico completo e SHA-256 esadecimale minuscolo. Restituisce `{schemaVersion:1,operations,planDigest,blockers,executable:false}`. Il digest stabile copre solo versione schema, descrittori e runtime; non cambia con approval, readiness o orario. I descrittori riportano directory, identità, fasi, isolamento e limiti come dati, non come comandi installabili.

L'approval deve passare `validOperationalApproval`; readiness deve rispettare lo schema esatto prodotto da `evaluateReadiness`, essere PASS, senza ragioni, coerente per recovery e manutenzione, e avere `checkedAt` non futuro e non più vecchio di cinque minuti. L'evidenza offsite deve contenere timestamp e SHA, non essere futura e non superare 24 ore; modalità di manutenzione con reboot richiedono anche `postBootVerified`. Il digest approvato deve coincidere con quello candidato. Questi controlli aggiungono motivi di blocco e non trasformano mai il piano in autorizzazione: ownership nativa e gate remoto restano sempre non verificati e `executable` resta `false`. Il chiamante fidato fornisce le evidenze; questo modulo non legge policy o autorizzazioni dal filesystem o dall'ambiente.

## Preparazione di una run

`prepareJob({ request, sourceRoot, workspaceRoot, policy })` in `ops/qa/prepare-job.js` accetta una request con sole chiavi `{schemaVersion,runId,sha,profile}` e riusa `validateRequest`. La policy ha forma esatta `{sourceRoot,workspaceRoot,approvedShas,profiles}` e i suoi percorsi devono corrispondere agli argomenti. La policy di produzione e la sua ownership non sono implementate qui.

Le radici esistono già, sono directory canoniche non symlink, possedute dall'UID effettivo e non scrivibili da gruppo/altri. Devono essere disgiunte. Il modulo verifica il commit autorizzato e legge esclusivamente blob Git immutabili con `/usr/bin/git`, argomenti fissi e ambiente ristretto. Non usa checkout, working tree, hook, shell o codice del progetto. Rifiuta symlink, gitlink, percorsi non sicuri e collisioni `.qa-control`; applica limiti di 10.000 file, 8 MiB per blob e 100 MiB complessivi. La directory `<workspaceRoot>/<runId>` viene allocata una sola volta in modo esclusivo (0700); file normali ed eseguibili sono scritti esclusivamente con modalità 0600 e 0700. Un errore dopo l'allocazione lascia la directory parziale in quarantena, che non può essere riutilizzata o cancellata automaticamente.

Il risultato è `{root,sha,requestPath}`; `requestPath` indica una copia informativa in `.qa-control/request.json`, non policy autorevole. Non vengono creati `.git`, risultati finali o dipendenze, e non si eseguono installazione o suite. L'integrazione successiva deve valutare esplicitamente i prerequisiti Git di QX: questo snapshot senza `.git` non li soddisfa.

Le fixture locali non provano ownership root, readiness, isolamento, disconnessione o recovery reali sulla VPS. Nessun esito qui dichiara completati test core/browser o accettazione remota.

## P3 locale — admission e conformance

`ops/qa/runner/module-plan.js` costruisce una matrice descrittiva da capability
esplicite fornite dal controller. `READY` significa soltanto prerequisiti osservati
come disponibili; non avvia una suite e non è PASS. Capabilities assenti o malformed
sono rifiutate. L'esempio qui sotto è **interamente sintetico** e non descrive lo
stato VPS o del Mac:

```json
{
  "schemaVersion": 1,
  "source": { "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "kind": "snapshot", "clean": null },
  "node": true,
  "npm": true,
  "chromium": { "installed": false, "sandbox": "UNVERIFIED" },
  "webkit": { "installed": false, "sandbox": "UNVERIFIED" },
  "workerRuntime": false,
  "baselineApproved": false
}
```

Per questo esempio, QX4 performance e QX5 SEO sono `BLOCKED`: la snapshot preparata
non contiene `.git`, quindi non prova un checkout reale/pulito. Le suite browser e
footer/readiness sono bloccate dalle capability engine/sandbox; visual richiede
anche una baseline approvata. Nessun canary engine viene dedotto o avviato.

L'harness `ops/qa/runner/integration.test.js` esegue i veri confini locali
`coordinateRun` → `prepareJob` → `runPipeline`/adapters → `sealResults`, ma usa
report, child e osservazioni d'identità `LOCAL_MOCK`. Le fixture creano un Git
temporaneo con configurazione e hooks isolati. Il risultato dimostra solo la
conformance locale dei contratti; non è una prova del sito, dei browser, del runtime
Worker o della VPS. Core conserva le sei suite obbligatorie; extended aggiunge
visual e Worker. Performance e SEO restano supplementari e non alterano manifest,
requiredSuites o semantica exit.

Restano aperti: P2 operativo e binding/observer nativi; enforcement effettivo di
egress e sandbox; runtime/browser realmente installati e verificati; provenienza
Git per QX4/QX5; baseline visuale golden; backup/restore/readiness remoti; test di
disconnessione QA08; accettazione umana su device reali, Safari, VoiceOver e zoom
200%, oltre ai gate di design/contenuti, dominio/rotte/privacy e staging.

## Confine della fetta P2 locale

`ops/qa/runner/controller.js` coordina solo adapter fidati. Acquisisce lock globale senza TTL/takeover, conserva request e stato iniziale fuori dal workspace, usa `prepareJob`, richiede quiete con identità QA08 e passa i risultati attraverso `seal-results.js`, che ricrea report/manifest protetti. Preflight rifiutato è BLOCKED senza run o manifest; fallimento prepare dopo ammissione usa recovery QA08 con gate esplicito e nessun risultato suite inventato. Il lock resta trattenuto se non c'è prova positiva di quiete.

`trusted-input.js` accetta solo request JSON esatta, regolare, limitata, root-owned (UID testabile) e con file/antenati protetti. `worker.js` accetta soltanto una fase fissa, rifiuta UID 0, legge `/request.json` e usa `/workspace`; `run.js --request /request.json` non si combina con `--profile` o `--out`, mentre la CLI locale resta invariata. `service-plan.js` è descrittivo, profondamente immutabile e sempre `executable:false`.

NOW: entrypoint UUID-only, context protetto, adapter, barriera worker e template systemd/slice sono candidati locali revisionati. Prepare è offline-only; controller e worker condividono cap aggregati nel descrittore. NEXT: preflight e packet del pilot temporaneo P3 già previsto dalle eccezioni QA05; per la permanenza serve un packet esatto di installazione/verifica dopo QA04. BLOCKED permanente: account/runtime/cache/source effettivi, ownership, compatibilità systemd/cgroup, isolamento e assenza egress non sono verificati; nessuna unità permanente è stata installata o avviata. I test locali non chiudono P2 operativo o il percorso nativo end-to-end. L'integrazione source-SHA/QX resta separata; non installare basandosi sul solo digest candidato.
