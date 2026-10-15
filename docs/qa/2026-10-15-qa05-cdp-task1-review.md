# QA05 — Task1 CDP: review e fattibilità Mac

**Aggiornamento successivo:** il timeout del test visuale descritto sotto è
[stato corretto in un intervento separato](2026-10-15-visual-fixture-readiness.md),
commit `f878a9f`, con suite generale1532PASS/3skip preesistenti e review Codex.
I risultati RED sotto restano lo stato storico alla chiusura del Task1 CDP.
Task2 e nuove prove VPS rimangono non autorizzati.

## Perimetro autorizzato

Davide ha approvato il solo Task1 del [piano CDP/kernel](../superpowers/plans/2026-10-15-qa05-cdp-process-roles.md): un Luna6 medium implementa, Codex revisiona ed esegue un solo probe Mac. **Task2 non autorizzato; nessuna quarta canary o modifica VPS.**

Repository personale PhotoPortfolio, worktree `personal-autonomous-prep`, branch `codex/personal-autonomous-prep-2026-10-05`. Base approvata `91633b23bebf81622a3f5e3e21c142ae5375d0f2`; codice revisionato e provato `316b6e71fd492d56ed9bece0ee05f74292ffee76`. Il template e il checkout staging non sono stati modificati.

## Implementazione e review

Due nuovi file: `ops/qa/pilot/process-roles.js` e relativo test. Nessuna integrazione nella canary o nell'osservatore amministrativo.

- `normalizeProcessInfo` convalida 1–256 processi, PID univoci nell'intervallo 1–2147483647 e tipo obbligatorio; conserva soltanto PID e ruolo ridotto. I tipi sconosciuti diventano `unknown`.
- `collectProcessRoles` usa esclusivamente la sessione CDP browser-level e una richiesta `SystemInfo.getProcessInfo`; deadline unica di massimo 1000 ms, detach limitato a 250 ms. `timeoutMs` non valido torna al default, valori maggiori sono limitati a 1000 ms.
- `OBSERVED` richiede esattamente un browser e almeno un renderer; gli errori sono codici fissi, senza dettagli grezzi del protocollo.

Codex ha richiesto allo stesso Luna la correzione di un rifiuto tardivo non gestito e dell'avvio della query a deadline già scaduta. Corretti anche test temporali fragili e casi di payload mancanti. La review finale conferma cleanup della sessione tardiva, nessun invio oltre deadline e risultato immutato dopo una risposta tardiva. Nessun reviewer o implementatore aggiuntivo.

## Verifiche

| Verifica | Esito |
|---|---|
| Baseline QA prima del lavoro | 28 file, 324 PASS, zero skip |
| Luna, focused finale | 32 PASS |
| Luna, QA finale | 29 file, 356 PASS, zero skip |
| Codex, QA indipendente finale | 29 file, 356 PASS, zero skip; 12,31 s |
| Codex, primo progetto completo | 1529 PASS, 1 FAIL, 3 skip esistenti; un errore worker; 105,61 s |
| Codex, progetto completo senza QA concorrente | 1529 PASS, 1 FAIL, 3 skip esistenti; 66,47 s, nessun errore worker |
| Solo test visuale coinvolto, un worker | Stesso timeout a 15 s; altri 12 test esclusi dal filtro, non nuovi skip del progetto |
| Unico probe Chrome Mac | OBSERVED, Chrome155.0.8059.40, UID501; 1 browser, 3 renderer, 1 GPU, 2 unknown |

Il progetto completo è fallito nel test invariato `scripts/qa/visual/run.test.js:208`: attesa della porta del processo figlio, con timeout figlio di 100 ms e limite test di 15 s. Il problema si riproduce anche senza QA concorrente e con il solo test filtrato; non è quindi spiegato dalla sola concorrenza delle due suite. Il test attende entrambi gli esiti senza gestire l'assenza della porta. La terminazione prima del segnale di disponibilità è coerente con il codice e l'esito, ma la causa precisa del mancato segnale non è stata strumentata. I file visuali/pipeline sono invariati e non importano il nuovo helper.

**Problema tecnico ancora aperto:** rendere bounded anche l'attesa del segnale di disponibilità del fixture visuale e diagnosticare il suo avvio, in un intervento separato. Non aumentare semplicemente il timeout per mascherarlo. Nessuna modifica fuori dai due file Task1 per far diventare verde la suite generale; QA dedicata verde non equivale a suite generale interamente verde.

I tre skip già condizionali sono il test landing del template quando esiste `custom/` e due test HTTP preview non abilitati. Le suite QA e progetto si sovrappongono: i conteggi non vanno sommati.

## Limiti e prossimo gate

Il probe usa Chrome installato sul Mac, sandbox attiva, nuovo profilo e HOME temporanei, ambiente ridotto e pagina sintetica senza rete. Non accede a sessioni personali e non scarica browser. Il risultato ridotto resta nella workspace SDD ignorata del piano.

Unica esecuzione: 15 ottobre 2026, 14:27:11.101–14:27:12.944 UTC. Query 14:27:12.820–14:27:12.832 UTC (12 ms, incluso detach). PID/ruoli dichiarati da CDP: browser65649; renderer65663/65664/65661; GPU65655; unknown65656/65657. Nessun campo grezzo del protocollo o timestamp/kernel inventato. Browser chiuso nel finally; exit0. Artefatto locale: `.superpowers/sdd/2026-10-15-qa05-cdp-process-roles/local-probe-result.json` (non pubblicato).

**Stato finale Task1:** `CODE_REVIEWED_LOCAL / PROBE_MAC_OBSERVED`. Il codice isolato è committato sulla base dei suoi test QA verdi; il problema generale indipendente è esplicitamente aperto, non risolto da questo commit. Nessun push, deploy, SSH o cambio di policy.

Anche un risultato Mac `OBSERVED` non certifica Chromium153 Linux, corrispondenza PID/namespace, AppArmor o sicurezza VPS. Il gate evidence resta invariato e il sito resta `NOT_RUN` nella pipeline VPS. Prima di Task2 serve nuova approvazione; prima di una futura prova nativa servono autorizzazione amministrativa e preflight/rollback separati.

Restano aperti QA04/offsite, runner permanente, QA06–08 live e gate umani H1–H5: design/contenuti, dominio/rotte/privacy, dispositivi/Safari/VoiceOver/zoom reali, bucket/protezioni, eventuale migrazione e staging.
