# SDD ledger — plan: docs/superpowers/plans/2026-10-11-qa02-visual-regression.md

Implementatore attivo: /root/qa02_luna, gpt-6-luna medium, base fa47b8b.
QA01 APPROVED_LOCAL; dispatch 12 ottobre, nessun altro implementatore attivo.
Contesto corto e due brief; review Codex al termine del piano.

12 ottobre 2026. Un Luna 6 implementa entrambi i task in ordine, Codex revisiona
il piano completo; nessun implementatore/reviewer parallelo, come richiesto.

## Preflight

| Task/interfaccia | Verifica | Esito |
| --- | --- | --- |
| 1 | Playwright Test exact dev, fixture comuni, viewport/casi e report | Coerente; non approvare automaticamente le immagini catturate |
| 2 | Config owner esterna, hash/path/casi/environment ID, no update in compare | Coerente; G-VISUAL rimane aperto anche con test del comparatore verdi |
| 1 -> 2 | Stessi casi, nomi file, engine/font/environment ID e SnapshotPathTemplate | Mapping da verificare; evitare due registri divergenti |
| QA01 -> QA02 | Output leaf esclusivo, suite adapter rigorosi e profilo extended | Usare interfacce esistenti; Chromium di cache assente, WebKit/Chrome opt-in disponibili |

## Todo

- Task 1: implementato — Playwright Test 1.63.0 exact dev, fixture riusate, 10 casi × 2 engine, capture candidates separata; Chromium cache non installata, Chrome di sistema solo opt-in, WebKit disponibile.
- Task 2: implementato — policy pura + verifica filesystem, compare con approval esterna configurata, digest pre/post, adapter SuiteOutcome esatto e descriptor extended. Focused RED/GREEN: 32 test PASS su 7 file, incluso fail-closed prima dello spawn quando manca l'approvazione, path symlink, engine fingerprint, duplicati e sandbox Chromium Linux.
- Codex: pending — review indipendente diff-only.

Nessun agente avviato prima dell'approvazione Codex QA01.
Nessuna baseline reale approvata; capture è soltanto candidate, non PASS visuale.
Nessuna operazione VPS/Cloudflare/auth/notifiche/push/deploy.
Limite trust: Mac same-UID non dimostra ownership indipendente della configurazione; il runner locale verifica path/realpath/hash ma l'enforcement root-owned è riservato QA05/Linux.
Commit implementazione `5c50417a5d39f838741ac3818db007048af29498`; core PASS sullo stesso SHA, run `1856379e-2266-4990-b3b7-b255b7f9f5ed`. Report: `docs/qa/2026-10-11-qa02-review.md`. Review Codex pending.
