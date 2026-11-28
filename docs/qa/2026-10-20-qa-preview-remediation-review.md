# Review locale — navigazione preview e scroll fotografico

## Stato

**Banner corretto e revisionato. Timeout scroll Linux ancora aperto.
Build PASS; suite unitaria completa FAIL.** Non è certificazione P3 o release.

[Piano](../superpowers/plans/2026-10-20-qa-preview-navigation-scroll.md),
[pilot Linux originale](2026-10-19-qa-runner-p3-chromium-pilot.md).
Metodo: due Luna6 seriali per implementazione/operazioni, Codex per piano e
review di diff, report ed evidenze, senza duplicare le esecuzioni.

## Banner — Task1 accettato

Il warning della preview partiva sopra la nav fissa con z-index1000 contro100.
Un primo fix del margine passava in cima alla pagina ma falliva dopo scroll:
la review Codex lo ha respinto e lo stesso Luna ha riprodotto il difetto.
La correzione finale aggiunge margine responsive sotto la nav e z-index0,
solo nel markup preview. Nessuna modifica alla navigazione di produzione,
ai testi, privacy headers, allowlist o comportamento serve-only.

Commit `2ba6ebc` e `09cea76`. Regressione reale opt-in:
`scripts/projects-preview-scroll.browser.test.js`,
`RUN_PROJECTS_PREVIEW_BROWSER=1`; senza opt-in salta esplicitamente,
senza aprire browser o listener nei test unitari.

Chrome155.0.8059.84: a390×844 e1440×900 warning leggibile sotto la barra;
dopo scroll100/60px il link è raggiunto dall'hit-test e il clic normale naviga.
Il RED finale conserva la reale intercettazione desktop del puntatore, il GREEN
il clic riuscito in entrambi i viewport. Coprenti:32PASS/2skip con opt-in.

## Scroll — Task2 diagnosticato, riparazione non dimostrata

Lo smoke Chrome locale passa senza modificare il reset:20osservazioni pagina,
0errori inattesi,11celle journey obbligatorie PASS, axe0violazioni.
Il controllo negativo mantiene FAIL atteso e `passes=true`.
Il replay con fixture API ancora sospesa rileva scrollY243 e focus sul titolo
catalogo dopo il journey, poi scrollY0/stage.top0 dopo il reset esistente,
in3,1ms. URL/hash e focus restano quelli del catalogo. Questo non spiega
il timeout3s del Chromium153 Linux: causaUNKNOWN, nessuna correzione inventata.

Il Chromium Playwright equivalente non è installato sul Mac; nessun download.
Il primo report del tentativo senza runtime è stato sovrascritto dal successivo
run Chrome nello stesso output: resta soltanto la trascrizione dell'errore.
È una deviazione dal piano di conservazione, non una prova RED/GREEN.
Il report Chrome effettivamente presente è PASS e non viene presentato come
fix del timeout. Il vecchio report Linux e la copia VPS non sono stati toccati.

## Verifiche finali e limite sui log

| Verifica eseguita da Luna | Esito |
| --- | --- |
| Smoke default Chrome155 locale | exit0;20pagine;0errori; controllo negativo conservato |
| Regressione scroll banner opt-in sul codice finale | exit0;1/1test |
| `npm test` completo | exit1;206file PASS,1FAIL,1skip;1858test PASS,1FAIL,4skip |
| Solo `ops/qa/runner/seal-results.test.js` | exit0;15/15test,2,40s; non cancella il FAIL completo |
| `npm run build` | exit0; content build0progetti, atlas deterministico, Vite138moduli |

Il solo test unitario fallito è `rejects output inventories beyond the entry cap`:
la fixture crea10001file in sequenza, supera5000ms e il cleanup segnalaENOTEMPTY.
Passa in isolamento. La concorrenza/carico è un'ipotesi, non una causa provata;
test/limite/timeout non modificati. La suite completa non è dichiarata verde.

Evidenze locali ignorate da Git:
`.superpowers/sdd/2026-10-20-qa-preview-navigation-scroll/`:
`task-1-report.md`, `task-1-scroll-red-final/evidence.json`,
`task-1-scroll-green-final/evidence.json`, `task-2-report.md`,
`task-2-red/report.json`, `task-2-observation/replay-scroll.json`,
`task-2-observation/preview-scroll-chrome.json` e
`task-2-observation/seal-results-isolated.log` (raw del check isolato).
Il log del test completo e il riepilogo build conservati sono estratti
della trascrizione, non log integrali: la review non li qualifica come tali.

## Prossimi passi effettivi

1. Riprodurre il reset nel runtime Chromium153 equivalente, conservando
   scroll/focus/hash/CTM e cap del run; eventuale pilot VPS richiede un nuovo
   pacchetto revisionato e autorizzazione specifica. Nessun vecchio consenso
   AppArmor/canary riutilizzabile.
2. Diagnosticare la variabilità della fixture10001file nella suite completa,
   senza aumentare timeout o indebolire il limite d'inventario per fare verde.
3. QA04/P2 permanente, altri moduli P3 e P4 disconnessione restano separati.

Nessun test resta in esecuzione; nessun accesso VPS, trasferimento, installazione,
push o deploy è stato eseguito per questa riparazione locale.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging.
