# QA07 — Correzione isolata e review indipendente Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preparare una correzione circoscritta e revisionata dopo una diagnosi,
con arresto certo e conservazione del lavoro, senza pubblicazione automatica.

**Architecture:** Macchina a stati del coordinatore; clone QA indipendente, branch
`codex/qa-fix-<UUID>`, implementatore Luna e review separata con contesto ridotto.
Test/runner/baseline e risultato atteso non sono modificabili per rendere verde il job.

**Tech Stack:** Node/Vitest, Git, pipeline QA01–03, CLI approvata QA06.

**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../../qa/2026-10-11-autonomous-qa-contracts.md). Dipende da QA06; remoto G-FIX.

## Global Constraints

- Vietati auto-skip, weakening delle assertion, baseline visive auto-approvate, segreti nei prompt/log, retry indefiniti e merge/deploy.
- Un solo job alla volta; un implementatore Luna 6 alla volta e review indipendente.
- Nessun privilegio di scrittura su GitHub al test runner.
- Scope approvato dopo la stesura: soli difetti frontend (layout/navigazione/componenti),
  nessun cambiamento a contenuti/design approvato, test o baseline. API, autenticazione,
  sicurezza, dati, infrastruttura, nuove dipendenze, ref pubblici e file fuori allowedPaths richiedono
  decisione distinta. No modifiche ai vecchi clone VPS o checkout Desktop.

## Review Focus

1. Cambio test/baseline/runner/policy, symlink o file fuori scope: REJECTED prima della QA.
2. QA verde ma candidateSha/reviewSha diverse: nessuna accettazione.
3. Retry, review negativa o dipendenza umana: arresto e artefatti recuperabili.
4. Regression test RED per syntax/import missing: non prova del difetto.
5. Branch/patch solo sulla VPS: non eliminati senza consegna verificata.

## Task 1 — State machine testata con implementatore/reviewer finti

Chiarimenti di esecuzione Codex: Task1 solo locale/mock, indipendente da attivazione
VPS, nessun subprocess AI reale. Usare configurazione Vitest standalone QA; core/build
è un gate di integrazione distinto. Consuma la policy digest-bound e il risultato
QA06, non permette di imporre un modello/timeout tramite risposta dell'implementatore.
Gli adapter possono produrre solo evidenze sintetiche nei test: senza adapter o
attestazione RED protetta già approvata ritorna NEEDS_HUMAN, non prova a crearla.
Una path allowlist non dimostra semanticamente l'assenza di modifiche a contenuti,
design o sicurezza: la review resta obbligatoria e un dubbio su questi ambiti deve
fermare l'accettazione. Non usare regex su sorgente come certificazione di sicurezza.

**Files:** creare `ops/qa/agent/{fix-loop,patch-policy,review}.js`, relativi test,
`ops/qa/agent/prompts/{fix,review}.md`, `ops/qa/agent/review.schema.json`.

**Interfaces:** `runFixLoop` e risultato dei contratti;
`validatePatch({changedPaths,policy,baseSha,candidateSha})` -> elenco rilievi;
`runIndependentReview({baseSha,candidateSha,diff,qaManifest,policy,execImpl})`
-> `{status:'APPROVED'|'REJECTED'|'UNVERIFIED',candidateSha,findings:string[]}`.

- [ ] RED: patch fuori scope, SHA non corrispondente, review REJECTED e limit attempts.

```js
import { expect, test } from 'vitest';
import { validatePatch } from './patch-policy.js';
test('agent cannot rewrite the oracle', () => {
  const findings=validatePatch({changedPaths:['tests/e2e/visual.spec.js','scripts/qa/pipeline/run.js'],
    policy:{allowedPaths:['src/styles/','custom/ui/']},baseSha:'a'.repeat(40),candidateSha:'b'.repeat(40)});
  expect(findings.length).toBeGreaterThan(0);
});
```

- [ ] Implementare stati PREPARE -> RED_CHECK -> IMPLEMENT -> SCOPE_CHECK -> QA ->
  REVIEW -> ACCEPTED/REJECTED/NEEDS_HUMAN. Massimo 2 tentativi approvati, nessun retry
  automatico della diagnosi. Policy, timeout e budget mancanti -> NEEDS_HUMAN.
- [ ] Costruire allowlist positiva dei file frontend interessati dalla diagnosi,
  non interi src/custom. Verificare che non includa Worker, shared validation/security,
  configurazioni o dati; anche dentro un componente frontend, modifiche ai contratti
  di rete/sicurezza o al contenuto devono fermarsi per autorizzazione. Test esistenti, package/lock, ops,
  config QA, baseline, .git/hooks e file auth sono protetti. Nuovo test di regressione
  è soltanto proposto in directory candidate dal workflow, senza cambiare i test
  del progetto. Il suo uso come oracle richiede accettazione esplicita di Davide;
  la review AI da sola non approva un nuovo test o riscrive assertion. Senza tale
  accettazione usare solo riproduzioni/assertion protette già approvate.
- [ ] Prima del fix riprodurre il difetto con test candidato: verificare failure
  dell'assertion attesa su base, non crash/import. Poi lo stesso test + suite precedenti
  sul candidato. Test finto assert true, skip o baseline cambiata deve essere rifiutato.
  Il contratto sintetico RED_CHECK identifica stessa baseSha, oracleSha256, assertionId
  e failureKind:'assertion' con oracleApproved:true; oracleApproved è attestazione
  del controller trusted iniettato nei test, mai campo fornito dall'implementatore.
  QA sul candidato riporta stesso oracle/hash/assertion più manifest completo e SHA.
  Questo è solo modello locale di interfaccia, non prova di approvazione umana reale.
- [ ] Review consuma solo diff/acceptance/evidenze e ha snapshot read-only, task nuovo
  senza conversazione dell'implementatore. Reviewer/model da policy approvata, non
  dall'implementatore. Se indisponibile -> UNVERIFIED, non self-approval.
- [ ] Nei test stub, con candidato non PASS o SHA diversa la review non può produrre
  ACCEPTED; con review negativa il successivo tentativo riprende lo stesso problema
  e include rilievi. Due tentativi esauriti -> NEEDS_HUMAN, niente terzo job.
- [ ] `npm exec -- vitest run ops/qa/agent --maxWorkers=1`, suite core/build;
  nessuna chiamata AI. Commit locale, ledger, review Codex.

## Task 2 — Git, evidenze e percorso remoto autorizzato

**Files:** creare `ops/qa/agent/{workspace,delivery}.js`, relativi test;
`docs/operations/qa-fix-delivery.md`, report `docs/qa/2026-10-11-qa07-review.md`.

**Interfaces:** `createFixWorkspace({baseSha,worktreeRoot,runId})` ->
`{root,branch,baseSha}`; `prepareDelivery({root,baseSha,candidateSha,outDir})`
-> `{bundlePath,bundleSha256,diffPath}`. Niente funzione push/merge nel pacchetto.

- [ ] Test con repository temporaneo: base immutata, branch nel clone indipendente,
  nessuna modifica al Git common dir di altri progetti. SHA/path non validi -> reject.
  Evitare worktree condiviso con un repo usato da Claude sulla VPS.
- [ ] Conservare diff, report, eventuale commit candidato e bundle verificato. Non
  cancellare il clone finché consegna/copia off-machine non sono verificate; retention
  protegge run con lavoro non consegnato. Un bundle copiato sulla stessa VPS non è
  protezione contro perdita del server: agganciare il backend approvato in QA04.
- [ ] Attivazione reale solo G-AI/G-FIX e branch/SHA autorizzati. Servizio AI con write
  soltanto nella copia di fix, runner/reviewer fuori dalla sua portata; niente secret Git.
- [ ] Provare un difetto sintetico in copia di prova, non in source/prod: mostrare
  RED base, GREEN candidato, QA completa con SHA e review. Lo stato ACCEPTED significa
  patch proposta e revisionata, mai sito live cambiato o branch remoto pubblicato.
- [ ] Se l'owner in futuro autorizza push/PR, preparare un piano distinto per il
  componente di pubblicazione e protezioni lato server. Una deploy key non limita
  da sola il push al solo branch desiderato: non farne una falsa garanzia.
- [ ] Codex verifica diff-policy, massimo tentativi, RED reale e bundle recuperabile;
  report/commit/ledger. Se l'attivazione non è autorizzata, registrare solo GREEN mock.

L'implementatore di questo piano crea il coordinatore; non riceve automaticamente
l'autorità di far correggere o pubblicare il sito alla futura pipeline.
