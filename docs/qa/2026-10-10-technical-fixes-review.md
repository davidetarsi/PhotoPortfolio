# T1–T3 — review finale Codex

Data: 2026-10-10. Worktree isolata `personal-autonomous-prep/PhotoPortfolio`, branch `codex/personal-autonomous-prep-2026-10-05`. Base piano `9b74068`, codice finale `92b16a5`. Tre implementatori Luna 6 sequenziali, review Codex fra task; nessun push/deploy o intervento live.

## Esito

**I tre interventi locali richiesti sono implementati e revisionati.** Non è accettazione di release e non certifica assenza di ogni vulnerabilità o instabilità possibile.

| Task | Codice e report | Evidenza indipendente Codex |
| --- | --- | --- |
| T1 — dipendenze/parser | `e1becc9`, [report T1](2026-10-10-t1-dependencies.md) | Test contenuti/schema/preview 3 file/83 PASS al primo gate; review finale alias js/javascript, JSON e cleanup. Audit completo/runtime finale 0. |
| T2 — footer | `cb5e710`, follow-up QA `cec2381`, [report T2](2026-10-10-t2-footer.md) | Test core/stati 4 file/15 PASS, follow-up React reale 3 file/5 PASS. Smoke indipendente: 6 cold run + 8 scenari PASS; contributo footer 0 ciascuno, mai prima della landing, sotto contenuto e raggiungibile. |
| T3 — QA browser | `92b16a5`, [report T3](2026-10-10-t3-browser-reliability.md) | 3 file/9 test PASS; Chrome mobile→desktop→mobile/reload PASS, WebKit 3440×1440 PASS, axe strict 0. Contratto dei tre fallimenti controllati PASS: runner restituisce intenzionalmente FAIL/exit1, conserva screenshot e chiude server/porta. |

Verifica complessiva indipendente sul codice finale: `npm test -- --reporter=dot`, **139 file, 1084 PASS, 3 skipped**, senza test falliti; `npm run build` PASS (0 progetti pubblicati, atlas deterministico 200647 byte, 138 moduli); `npm audit --audit-level=low` e `npm audit --omit=dev --audit-level=low`: **0 vulnerabilità** nello snapshot attuale.

L'output della suite conserva warning React `act` dei test fotografici preesistenti e log atteso del caso notifica fallita: non è un'esecuzione senza warning. Questi sono debito di test distinto, non nuovi errori runtime né un task T1–T3 dichiarato risolto.

## Decisioni e review

- **YAML4.3.2 invece di4.1.1:** il primo candidato introdusse nuovi advisory. Patch nella stessa major4 con override limitato e custom engine, non downgrade gray-matter o YAML5. Se la scelta fosse incompatibile costerebbe ripristino del pin/adattatore e regressioni del parser, non perdita di dati reali; test YAML/JSON/body/import verificati. Linguaggi JavaScript eseguibili rifiutati, formati documentati preservati.
- **Footer dopo primo commit landing:** `flushSync` solo iniziale, chrome dopo `landingMount` tracciato; dati/indice successivi restano indipendenti e async. Se un custom mount futuro fosse davvero lento, ritarderebbe il chrome; slot ritardato/fallito e cleanup coperti dai test. Nessuna altezza arbitraria o footer nascosto.
- **Readiness sullo stato finale e bounded:** corretti il falso PASS su stabilità iniziale e l'attesa RAF senza scadenza, poi probe CTM effettivo, resize significativo e default browser compatibile. Nessuna causa CPU inventata; il timeout storico non è diagnosticato come difetto prodotto. Il full-page è overview, lo screenshot viewport stabilizzato è prova della carta.

Gli artefatti indipendenti sono in `/private/tmp/t2-footer-root-review`, `/private/tmp/t3-root-chrome`, `/private/tmp/t3-root-webkit` e `.superpowers/qa/photography-geometry-failure/`; i runner scrivono in scratch ignorato, non sovrascrivono i PNG documentali selezionati.

## Fuori scope e ancora aperto

H1–H5/C1–C5: design/font finali, contenuti e diritti (almeno due schede Software), origine canonica/rotte/redirect, privacy e retention, Safari e dispositivi reali/VoiceOver/zoom200%, bucket privati e protezioni live, eventuale migrazione con backup, staging/rollback e pubblicazione. Scelte e accettazione umane; esecuzione infrastrutturale delegabile solo dopo autorizzazione/accessi. Nessuna bozza è stata pubblicata e nessun contatto reale inviato.
