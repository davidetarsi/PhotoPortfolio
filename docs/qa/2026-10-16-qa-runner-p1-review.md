# QA runner P1 — revisione diagnostica 2026-10-16

## Stato

Il conteggio `numPendingTestSuites` è ora normalizzato dall’adapter e coperto da regressioni. Il replay del secondo pilot con SHA verificato classifica il report con exit 1 come FAIL; con exit 0 sintetico i soli conteggi e skip autorizzati consentono PASS. Il replay sintetico non prova una nuova esecuzione Linux.

La causa dell’exit 1 del child Vitest nel pilot Linux resta **UNKNOWN**. Non dichiarare unit certificata né risolta. Task 3 aggiunge un observer di chiusura e registra `code`/`signal` separatamente nei log privati delle suite del pilot; i test coprono exit numerico, signal, close normale e stub legacy. Nessuna nuova osservazione Linux è stata eseguita.

La callback è sufficiente a distinguere un exit numerico da una chiusura con signal nella prossima esecuzione strumentata. Se il risultato fosse `code=1, signal=null`, questo chiarirebbe solo il tipo di chiusura, non la causa per cui Vitest è uscito con 1. L’unit resta non certificata e il pilot successivo deve essere pianificato e revisionato dal root.

Task 4 aggiunge `--reporter=default` accanto al reporter JSON nel solo descrittore unit. Una fixture Vitest sintetica dimostra che un’unhandled rejection può lasciare il JSON con `success=true` e assertion passate, mentre il processo esce 1 e il reporter standard mostra la diagnostica. L’adapter continua a classificare l’exit nonzero come FAIL. Questa prova locale non è attribuzione al run Linux: la causa resta **UNKNOWN**, unit non certificata.

## Evidenze

- Il JSON Linux byte-exact `qa-unit.json` ha SHA-256 `f2e749eb8a238dd5326267a0663fa1c65ec110893a220bc7647d973714cc3349`, `success=true`, suite `[405,403,0,2]`, assertion `[1697,1694,0,3]`, nessuna assertion fallita e nessun campo `unhandledErrors`.
- Il singolo log Linux letto riporta exit 1, `timedOut=false`, stderr vuoto. Il wrapper `runChild` mappa un eventuale `closeSignal` a exitCode 1 senza conservarlo; pertanto il log non prova un exit numerico 1.
- I riepiloghi JSON visual nello stdout del log provengono da chiamate intenzionali a `runVisual()` in test passati, non dalla CLI avviata all’import.
- L’unico run unit locale completo ha registrato `code=1, signal=null`, ma il report locale ha 5 suite e 14 assertion fallite in un ambiente macOS/Node 25.8.1, con divergenze legate anche al path `.codex`. Non spiega il run Linux.
- Il callback opzionale conserva il close raw senza aggiungere campi al risultato pubblico di `runChild`; i tre campi diagnostici sono confinati ai log `qa/logs/*.log` mode `0600`. Stub legacy producono close UNKNOWN (`false/null/null`). Un JSON unit PASS con exit normalizzato 1 resta FAIL per entrambi i raw close simulati.
- RED mirato prima del codice: `node node_modules/vitest/vitest.mjs run --config vite.config.js scripts/qa/pipeline/process.test.js ops/qa/pilot/runner.test.js --maxWorkers=1` — 9 falliti, 21 passati, come atteso per callback/log ancora assenti.
- GREEN mirato: `node node_modules/vitest/vitest.mjs run --config vite.config.js scripts/qa/pipeline/process.test.js ops/qa/pilot/runner.test.js scripts/qa/pipeline/manifest.test.js --maxWorkers=1` — 3 file, 59 test passati.
- RED Task4: `node node_modules/vitest/vitest.mjs run --config vite.config.js scripts/qa/pipeline/suites.test.js scripts/qa/pipeline/unit-reporters.test.js --maxWorkers=1` — 2 file, 2 falliti e 4 passati: flag standard assente e riepilogo unhandled non osservabile pur con JSON verde.
- GREEN Task4: `node node_modules/vitest/vitest.mjs run --config vite.config.js scripts/qa/pipeline/suites.test.js scripts/qa/pipeline/unit-reporters.test.js scripts/qa/pipeline/process.test.js ops/qa/pilot/runner.test.js scripts/qa/pipeline/manifest.test.js --maxWorkers=1` — 5 file, 65 test passati. La fixture sintetica osserva raw `code=1, signal=null`, JSON verde con 1 assertion passata/0 fallite, diagnostica standard e adapter FAIL; timeout child30s, timeout test wrapper40s.

Dettagli e limiti sono nei report privati SDD, ignorati da Git: `.superpowers/sdd/2026-10-16-qa-runner-p1-unit-reliability/task-2-report.md`, `.superpowers/sdd/2026-10-16-qa-runner-p1-unit-reliability/task-3-report.md` e `.superpowers/sdd/2026-10-16-qa-runner-p1-unit-reliability/task-4-report.md`. I log e JSON diagnostici grezzi restano in SDD privato con permessi limitati; questo report versionato contiene solo sintesi.
