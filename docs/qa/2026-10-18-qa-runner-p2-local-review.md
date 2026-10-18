# P2 — review delle fondamenta locali

18 ottobre 2026. Piano: [P2 local foundation](../superpowers/plans/2026-10-18-qa-runner-p2-local-foundation.md).
Implementazione e test: un solo agente GPT-6 Luna; piano e review: Codex.

## Esito e limiti

La fetta locale è approvata per il branch di sviluppo: nessun rilievo bloccante
residuo nel perimetro verificato. **P2 non è concluso e nessun runner permanente
è stato installato o avviato.** Nessun SSH, modifica VPS, push o deploy.

- `buildProvisionPlan` produce descrittori deterministici e immutabili, digest e
  motivi di blocco; restituisce sempre `executable:false`. Un oggetto di readiness
  o approval non prova ownership nativa né autorizza installazioni.
- `prepareJob` materializza soltanto blob del commit approvato in una directory
  UUID esclusiva. Non copia il working tree, non esegue codice del progetto e
  non eredita configurazione/credenziali Git dall'ambiente.
- Verificati nel codice/test: chiavi proprie e profili ammessi, percorsi e modi,
  symlink/gitlink/traversal, collisioni, serialità per UUID, limiti 10000 file /
  8MiB per file / 100MiB totali, rifiuto di recuperi promisor e quarantena di una
  preparazione parziale. La futura serialità globale fra UUID diversi non è
  implementata da questi moduli.

## Evidenza esaminata

Luna ha eseguito il seguente comando finale sul worktree dedicato:

```text
npx vitest run ops/qa/provision-plan.test.js ops/qa/prepare-job.test.js scripts/qa/pipeline/manifest.test.js scripts/qa/pipeline/run.test.js ops/qa/recover.test.js
```

Output: **5 file, 66 test passati, 0 falliti, exit0**, ore 15:44:23 locali.
Codex ha letto sorgenti/diff/test e report del run e verificato SHA-256 dei quattro
file codice/test contro quelli acquisiti da Luna dopo il run. Non ha duplicato
l'esecuzione dei test. I soli aggiornamenti successivi sono documentali.

La review ha fatto correggere: gate provati con asserzioni specifiche; parent
workspace controller-owned; readiness PASS incoerente; mutabilità dopo il digest;
Git lazy fetch; fixture stdin difettosa; request con campi ereditati; copertura
specifica dei limiti. Nessuna modifica a suite, allowlist, baseline o contratti
preesistenti di output e recovery.

Evidenze private conservate in `.superpowers/sdd/2026-10-18-qa-runner-p2-local-foundation/`:
`implementation-report.md` contiene RED/GREEN, output finale ed hash; `progress.md`
contiene i passaggi di review. Non sono pubblicati né cancellati.

## Prossimo perimetro P2

Controller esterno, lock globale, lifecycle del servizio, CLI trusted, isolamento
effettivo e sealing dei risultati; integrazione source-SHA/QX prima di dichiarare
pronti i test che richiedono Git. L'output pipeline resta un nuovo percorso interno
al workspace; la copia finale protetta appartiene al controller, non al job.

Restano i gate QA04 backup/restore e packet privilegiato prima dell'attivazione
permanente. P1 corrente unit/build PASS non spiega l'exit1 storico, ancora UNKNOWN.
P3 core/extended e P4 disconnessione rimangono da collaudare: questi 66 test non li
sostituiscono e non costituiscono accettazione del sito.
