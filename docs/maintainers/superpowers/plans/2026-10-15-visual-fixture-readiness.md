# Visual fixture readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Un Luna6 medium, review Codex; nessun altro agente. Steps use checkbox syntax.

**Goal:** Correggere il test di timeout del runner visuale senza indebolire il runner reale.

**Architecture:** Separare la disponibilità del listener sintetico dalla deadline del processo sotto test. La fixture possiede il figlio, attende bounded il segnale di porta, poi lo consegna al vero `runChild` tramite lo spawn hook già esistente. Cleanup dei soli processi posseduti anche negli errori di setup.

**Tech Stack:** Node child_process/net, JavaScript ESM, Vitest; dipendenze esistenti.

**Spec:** [Problema aperto osservato e perimetro](../../qa/2026-10-15-qa05-cdp-task1-review.md). Davide autorizza ora la correzione del test. Il report precedente è storico, non riscriverne i risultati.

**Stato finale:** IMPLEMENTED / CODE_REVIEWED_LOCAL / PROJECT_TESTS_PASS.
Commit codice `f878a9f`; verifica Codex180file/1532PASS/3skip preesistenti,
zeroFAIL. [Report finale](../../qa/2026-10-15-visual-fixture-readiness.md).
Task2 CDP/VPS non avviati. Precisazione rispetto alla sequenza pianificata:
il RED prima del fix è quello originale; i nuovi negativi di setup sono stati
aggiunti insieme all'helper e visti soltanto GREEN, non RED separatamente.

## Global Constraints

- Solo locale, worktree personale `personal-autonomous-prep`, branch `codex/personal-autonomous-prep-2026-10-05`; base `a584985`. Nessun SSH, VPS, browser reale, rete remota, installazione, push/deploy, AppArmor, R2 o Task2 CDP.
- Modificare soltanto `scripts/qa/visual/run.test.js`; se necessario un helper test-only adiacente, senza cambiare runner, timeout di produzione, filtri env, gate o codice CDP. Segnalare prima se serve ampliare questo perimetro.
- Preservare i test reali di cancellazione e timeout: processo di test irraggiungibile dopo cleanup, server estraneo ancora raggiungibile, report UNVERIFIED per tutti i casi. Nessuno skip nuovo, niente retry o semplice aumento della deadline per far passare il test.
- Ambiente del figlio sintetico ristretto come prima; mai segreti/log env, PID globali, pkill o terminazione di gruppi non posseduti.
- Un Luna implementa; Codex revisiona e verifica. Conservare scratch/report ignorati; commit intended dopo GREEN, niente push.

## Review Focus

1. Startup lento rispetto a100ms: la deadline verificata parte solo dopo disponibilità reale.
2. Figlio che esce prima della porta: errore di setup finito, non Promise.all appesa.
3. Figlio vivo ma senza porta: timeout startup bounded e cleanup, senza leak.
4. SIGTERM ignorato: il test continua a verificare la terminazione forzata del proprio gruppo, non un mock.
5. Fallimento runVisual/onReady/setup: chiusura del figlio e server estraneo preservato; timer/listener rimossi.

### Task 1: rendere deterministica la fixture visuale

**Files:** modify `scripts/qa/visual/run.test.js`; optional helper test-only adiacente. Codex aggiorna poi report e link di stato.

**Consumes:** `runVisual`, `runChild` e relativo spawn hook esistenti; nessuna nuova API runtime. **Produces:** fixture pronta prima del budget100ms, con startup/cleanup bounded e regressioni di setup.

- [x] Step1 — Riprodurre e diagnosticare prima del fix. Eseguire:
  `node node_modules/vitest/vitest.mjs run scripts/qa/visual/run.test.js --maxWorkers=1 -t 'visual subprocess timeout kills its process group and reports UNVERIFIED'`.
  Osservare il RED15s. Strumentare solo fixture/scratch per distinguere tempo di spawn, stdout porta, exit/close: verificare se il figlio è terminato prima della porta. Non stampare env o argomenti di processi esterni.
- [x] Step2 — Regressioni della fixture per uscita prima della porta e assenza di segnale, con il vero processo sintetico; startup deliberatamente oltre100ms mantiene la verifica di timeout/cleanup. Deviazione documentata: questi negativi sono stati aggiunti insieme alla correzione e visti GREEN; il RED osservato prima dell'implementazione è il test originale, non questi due nuovi casi.
- [x] Step3 — Implementare la correzione minima nel codice test-only. Avviare il figlio con detached/stdio/env ristretti equivalenti allo spawn attuale; installare SIGTERM handler prima di segnalare porta. Attendere porta con limite startup5000ms distinto dal timeout100ms del runChild. Uscita/errore prima della porta devono rigettare subito. Una volta pronto, lo spawn hook del vero runChild restituisce quel figlio già posseduto; nessun secondo spawn. Garantire cleanup in finally anche se runVisual fallisce prima di adottarlo. Startup timeout deve terminare e attendere il figlio; non lasciare una promise ready irrisolta. I test possono usare un limite startup più breve per il caso volutamente senza porta. Gli errori di setup sono codici fissi del solo helper test.
- [x] Step4 — Verificare focused completo:
  `node node_modules/vitest/vitest.mjs run scripts/qa/visual/run.test.js --maxWorkers=1`.
  Confermare negativi setup, startup oltre100ms, cancellation/timeout reali e server estraneo preservato. Riportare RED/GREEN e diagnosi nel report ignorato, leggere il diff per self-review.
- [x] Step5 — Eseguire una volta su codice finale `npm test -- --maxWorkers=2`, poi `git diff --check`. Riportare gli skip preesistenti e ogni altro errore; non avviare nuove prove Chrome per questa verifica. Se Git indice è negato, lasciare a Codex il commit; niente workaround sui permessi.
- [x] Step6 — Review Codex spec/qualità, test indipendente, report finale e aggiornamento README/runbook/indice/piano CDP solo per chiudere il problema del test. Task2 e VPS restano non autorizzati. Commit intended, checkout pulito.
