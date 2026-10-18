# P3 — review locale di admission e conformance

18 ottobre 2026. Implementazione nel worktree `codex/personal-autonomous-prep-2026-10-05`.
Ambito: `LOCAL_ADMISSION_AND_CONFORMANCE`; non sono state eseguite suite sul sito,
browser, runtime Worker o VPS. Il report tecnico completo, con RED/GREEN, output,
exit code e SHA-256, è nel ledger privato
`.superpowers/sdd/2026-10-18-qa-runner-p3-local-integration/implementation-report.md`.

## Verifica e review Codex

Luna ha verificato 5 file runner (55 test) e 3 file pipeline (56 test), entrambi
con exit0: 111 test distinti. Le successive correzioni al solo test d'integrazione
sono state verificate rieseguendo i suoi 11 casi; non si sommano ai 111 precedenti.
Nessuna build o suite completa eseguita per P3.

Codex ha controllato sorgenti, diff, test ed evidenze. La review ha richiesto
prerequisiti Chromium per performance, isolamento dell'ambiente Git della fixture,
timeout ordinari non fragili, elenco esatto dei descriptor eseguiti e test negativi
del terminale con schema coerente. Report mancante resta UNVERIFIED; il lock può
essere rilasciato solo dopo quiete confermata, senza trasformare l'esito in PASS.

**Esito: approvato nel solo perimetro locale.** Ultimo run d'integrazione: 11/11,
exit0, ore 19:10:43. Codex ha confrontato i tre hash finali di sorgente/test con
il report: coincidenti. Le successive modifiche sono soltanto documentali.
La conferma di consegna del terminale avviene dopo validazione e scrittura: un
errore nella fixture non può far passare il test di rifiuto SHA/profilo.

## Consegnato localmente

- `buildModulePlan` valida request/capability esatte e SHA concorde; restituisce
  solo `READY`, `BLOCKED` o `NOT_REQUESTED`. Core resta sulle sei suite, extended
  aggiunge visual e Worker; performance/SEO sono supplementari. Runtime browser,
  sandbox, baseline, Worker e provenienza Git sono prerequisiti espliciti.
- Il conformance harness usa `coordinateRun`, `prepareJob`, `runPipeline`, i suite
  descriptor/adapters e `sealResults` reali. Git fixture, report child e identità
  sono sintetici, isolati e marcati `LOCAL_MOCK`. La fixture Git disabilita config
  global/system, ereditarietà Git e hook; i fake child non espongono PID OS e
  terminano localmente.
- I casi coprono core/extended, FAIL, report mancante, timeout, identità active,
  SHA/profile terminale discordanti, lock BUSY e conservazione dell'evidenza
  precedente. I test negativi producono esiti non-PASS.

## Esempio admission snapshot

Esempio puramente sintetico: `source.kind=snapshot`, `clean=null`, SHA uguale alla
request, Node/npm presenti, Chromium/WebKit non disponibili e sandbox UNVERIFIED,
Worker runtime assente e baseline non approvata. In questo scenario QX4 performance
e QX5 SEO sono `BLOCKED` perché la snapshot non è un checkout Git reale/pulito;
browser/footer/readiness sono bloccati dalle capability engine/sandbox; visual
richiede inoltre baseline approvata; worker richiede il runtime. Nessuno stato
corrente VPS/Mac o canary browser è stato inferito.

## Limiti che restano aperti

P2 operativo: binding e observer nativi, ownership/readiness, sandbox/egress
verificati, runtime reale, backup/restore. Per P3 remoto: esecuzione core/extended,
provenienza Git QX4/QX5, baseline golden e verifiche browser/Worker reali. P4
disconnessione QA08 non eseguito. Gate umani PhotoPortfolio restano aperti:
design/contenuti, dominio/rotte/privacy, prove reali su dispositivi e accettazione
di bucket/protezioni, eventuale migrazione e staging.
