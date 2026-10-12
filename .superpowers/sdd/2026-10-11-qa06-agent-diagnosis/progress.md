# SDD ledger — plan: docs/superpowers/plans/2026-10-11-qa06-agent-diagnosis.md

Preflight Codex 12 ottobre: solo Task1 locale con exec finto è indipendente da
QA04/05 remoti. NON attivare inferenza, login, servizi o accesso VPS in questo task.
Metodo Davide: un Luna 6 per piano, review root; niente altri reviewer o modelli.
Non dispatch prima di completare/revisionare packaging QA04 in corso.

| Task/interfaccia | Verifica | Ruling |
| --- | --- | --- |
| 1 input -> diagnose | Manifest QA01, suite realmente FAIL, output schema stretto | Dati sintetici, whitelist/minimizzazione e total input bound; zero exec sugli altri stati |
| 1 policy -> argv | auth esempio API in conflitto con scelta account | Piano corretto 1e35668: account only, no fallback; digest non semplice regex |
| 1 stdout -> output | --json produce eventi, non ultimo messaggio JSON puro | Last-message file distinto; input/output/schema owned in temp UUID, nessun falso PASS |
| 1 -> 2 remote | mock injection non equivale a isolamento Linux/login | Task2 bloccato; nessun adapter native esposto da Task1 |

Ruling: i flag sono stati controllati nella documentazione ufficiale CLI e nell'help
locale 0.162.0-alpha.17.2; non assumere medesima CLI sulla VPS. G-AI deve verificare
modello esatto/account/sandbox prima di attivare. Il filtro PII non certifica
assenza universale di segreti; la barriera primaria resta dati QA sintetici.
Ruling: suite standalone per Task1; core/build è prova d'integrazione separata,
non caricare env/config del sito per far passare i mock.

Task 1: REVIEW_PENDING_LOCAL. Implementazione mock completata; aggregazione finale
23/23 PASS (0,301 s, 12 ottobre 19:58 UTC). Core/build NOT_RUN come gate
d'integrazione separato. Nessun adapter reale, login o inferenza.
Report: `docs/qa/2026-10-11-qa06-review.md`. Review root richiesta; Task2 resta bloccato.
