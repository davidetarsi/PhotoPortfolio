# Review — stabilità del test di inventario degli artefatti

## Esito

**Modifica locale approvata. Due suite complete consecutive PASS**, entrambe
con 1.859 test passati e 4 saltati (207 file PASS, 1 saltato), senza errori di
pulizia. Il file mirato passa 15/15. Non è accettazione del runner VPS o release.

Commit implementazione: `28d1f1865761cd46368989e94716eb8de7f991f1`.
[Piano](../superpowers/plans/2026-10-20-qa-seal-inventory-test-stability.md).
Luna 6 ha implementato/eseguito le verifiche; Codex ha revisionato diff, sorgenti,
riepiloghi e hash dei log, senza rieseguire i test.

## Diagnosi e intervento minimo

La baseline completa fresca ha riprodotto il timeout a 5.312 ms sul limite di
5.000 ms e il successivo `ENOTEMPTY`; il suo log conserva FAIL, ma il codice
numerico del primo processo non è stato acquisito. Una ripetizione baseline
è passata: il difetto è variabile, non viene cancellato da quella ripetizione.

Il profilo con lo stesso manifest e filesystem reale distingue le fasi:

| Preparazione | Creazione e verifica di 10.001 file | Inventario e rifiuto | Pulizia |
| --- | ---: | ---: | ---: |
| Sequenziale | 1.054,4 ms | 151,4 ms | 286,4 ms |
| Batch da massimo 32 | 468,8 ms | 149,4 ms | 278,0 ms |

Il costo dominante misurato è preparare la fixture; il batch lo riduce di circa
il 56%. La scansione resta pressoché invariata. Questo giustifica il miglioramento
del margine, non dimostra che il carico fosse l'unica causa del timeout storico
né che l'intera suite sia diventata più veloce.

Unico file di codice modificato:
`ops/qa/runner/seal-results.test.js`. Il helper crea gli stessi file reali
in gruppi di massimo 32; `Promise.allSettled` attende il batch prima di propagare
errori interni di scrittura. Prima del sigillo il test verifica 10.001 nomi
distinti e file regolari, poi il rifiuto per limite e l'assenza della run finale.
La verifica negativa temporanea con 10.000 file è fallita sul conteggio richiesto;
ripristinata la fixture, il file mirato è passato nuovamente.

Non modificati: produzione `sealResults`, cap di 10.000 ingressi, budget di
100 MiB, protezioni path/link, API, timeout di 5 secondi, worker o configurazione
Vitest. Nessun retry automatico o test saltato per ottenere verde.

## Verifiche ed evidenze

Ambiente locale: macOS arm64, Node 25.8.1, npm 11.11.0, Vitest 4.1.11.
Le due esecuzioni finali usano il normale `npm test`, senza serializzazione
forzata dei test o cambiamenti ai worker: exit 0, durate 45,00 s e 52,75 s.
Il focused finale dopo il controllo negativo termina exit 0, 15/15, in 1,58 s.
I quattro skip restano quelli della baseline. Output sintetici `UNVERIFIED`
nei test del percorso visuale non vengono reinterpretati come collaudo visuale
reale o come errori Vitest.

Log stdout/stderr completi conservati in
`/private/tmp/qa-seal-task1-20261020/raw/`; report dettagliato e probe in
`.superpowers/sdd/2026-10-20-qa-seal-inventory-test-stability/`.

| Artefatto | SHA256 verificato da Codex |
| --- | --- |
| `stage-profile-verified.log` | `f5b242d5bc68b19e945775d30920b26a7ed5b633a216be3b1697daa860427126` |
| `final-full-1.log` | `93b3397514d432fc085945506b5b3919f8bd889aaf30eac160ee25b58f06dc07` |
| `final-full-2.log` | `56094526a83a89530219384582b0a72804fdbc79e80041a8ab8f2025ef165678` |
| `boundary-negative.log` | `824506005e354580bf7c7197ee211ee04aae397a4bb12725a9690df3ab6c938a` |

Il primo probe `stage-profile.log` aveva un campo `sampleStat` non valido
(Promise non attesa). È conservato ma escluso dalle misure accettate: il probe
corretto attende lo stat e verifica conteggio, unicità, tipi e campione di un byte.

## Limiti e prossimo passaggio

Due PASS completi e tempi migliori non garantiscono ogni futuro carico. Il
settlement del batch non cancella il corpo del test se interviene un timeout
esterno Vitest: non viene promessa l'impossibilità assoluta di `ENOTEMPTY`.
Se ricompare, conservare il nuovo raw e le condizioni di esecuzione, non aumentare
il timeout a priori. La suite deve mantenere report falliti autentici.

Rimangono separati: timeout scroll Chromium Linux, causa dell'antico exit P1,
QA04/backup e ripristino, attivazione permanente P2, altri moduli P3 e prova P4.
Nessuna installazione, build/browser aggiuntivo, operazione VPS, push o deploy.
Il rapporto precedente resta storico, non viene sostituito o riscritto.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging.
