# Runner visuale — correzione della fixture di avvio

## Perimetro

Davide ha autorizzato la correzione del test visuale rimasto rosso dopo il [Task1 CDP](2026-10-15-qa05-cdp-task1-review.md). [Piano esecutivo](../superpowers/plans/2026-10-15-visual-fixture-readiness.md). Un Luna6 medium implementa, Codex revisiona; repository personale e worktree `personal-autonomous-prep`, base `a584985`. Nessuna autorizzazione per Task2 CDP, VPS, nuova canary o pubblicazione.

## Causa osservata

Il vecchio helper `runWithOwnedListener` aspettava sia il risultato del runner sia il segnale `OWNED_PORT` con `Promise.all`. Il processo aveva però un budget di100ms comprensivo dell'avvio. Nei casi falliti la strumentazione ha osservato uscita e chiusura del figlio con `SIGTERM`, senza segnale porta: la promise di readiness non reagiva a exit/error e il test restava appeso fino al limite Vitest di15s. Sono stati osservati anche passaggi del test originale: il problema era sensibile ai tempi di avvio.

Questo è un difetto della fixture di test, non una prova di errore nel sito o della sicurezza VPS. I precedenti risultati rossi restano nel report storico; questa nota registra l'intervento successivo.

## Correzione e review

Modificato soltanto `scripts/qa/visual/run.test.js`. Nessuna API o modifica runtime.

Il processo sintetico ora si avvia nell'hook `runChildImpl` esistente con ambiente filtrato. Il test aspetta la porta per un massimo di5000ms e consegna lo stesso figlio già pronto al vero `runChild`: il suo budget di100ms non include più l'avvio. Il percorso reale `runVisual` → `runPlaywright` → `runChild`, incluso `runner.log`, resta coperto.

Uscita/errore prima della porta rigettano la readiness; il timeout startup pulisce il solo gruppo posseduto. Cleanup bounded: SIGTERM con attesa100ms, poi SIGKILL e attesa massima1000ms. Timer e listener di readiness sono rimossi; il finally gestisce anche gli errori dopo l'avvio.

Durante la review Codex ha fatto preservare il percorso reale del runner, limitare anche l'attesa finale di cleanup e verificare l'effettivo evento `close` nei negativi. Rimosse soglie fragili di1500ms; il caso senza porta accetta SIGTERM o SIGKILL, perché il primo segnale può precedere l'installazione del handler. I casi con porta pronta continuano invece a ignorare SIGTERM ed esercitare la terminazione forzata. Tutte le correzioni sono state fatte dallo stesso Luna.

## Verifiche

| Verifica | Esito |
|---|---|
| RED prima del fix | Timeout originale15s riprodotto, con metadati del solo figlio sintetico |
| Luna, file visuale completo | 15/15 PASS |
| Luna, suite generale finale | 180 file,1532 PASS,3 skip esistenti,zero FAIL |
| Codex, review spec e qualità | Accettata, solo file test modificato |
| Codex, suite generale indipendente | 180 file,1532 PASS,3 skip esistenti,zero FAIL;54,69s,exit0 |

Regressioni: figlio che esce prima della porta (exit17 e close), figlio senza porta (timeout e close), startup deliberatamente175ms contro budget runner100ms, cancellazione e timeout reali. Nei due test del runner la porta del figlio deve essere chiusa mentre il server estraneo resta raggiungibile.

I tre skip sono invariati: landing template se esiste `custom/` e due test HTTP preview opt-in non abilitati. Il report ignorato di dettaglio è `.superpowers/sdd/2026-10-15-visual-fixture-readiness/task-1-report.md`. Una verifica generale intermedia è stata interrotta prima di correzioni finali e non viene contata come PASS.

Precisazione sul test-first: il RED riprodotto prima della correzione è il test originale di timeout. I due nuovi negativi di setup sono stati aggiunti insieme al nuovo helper e verificati GREEN; non sono stati osservati RED separatamente. Non attribuire loro un ciclo RED/GREEN che non è stato eseguito.

**Stato finale:** problema della fixture chiuso, review spec/qualità e suite generale indipendente verdi. Codice committato in `f878a9f`; nessun push. Il test resta di integrazione del runner con processo sintetico: i messaggi UNVERIFIED emessi dai casi negativi sono risultati attesi, non una certificazione visuale del sito.

## Limiti invariati

Nessuna nuova prova Chrome reale, SSH, installazione, modifica al runner operativo o ai suoi gate. Il risultato di questo lavoro non certifica rendering, screenshot, Safari/dispositivi reali, isolamento Linux o prontezza del runner permanente. Task2 CDP e tutte le attività VPS richiedono ancora autorizzazione separata.

Gate umani ancora aperti: design/contenuti; dominio/rotte e privacy; prove reali sui dispositivi; bucket/protezioni, eventuale migrazione e staging.
