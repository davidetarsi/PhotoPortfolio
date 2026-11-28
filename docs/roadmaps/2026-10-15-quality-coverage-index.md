# QX0–QX6 — Piani per copertura, UX, prestazioni e SEO

Specifica e struttura confermate da Davide per la preparazione dei piani.
**Ciclo locale QX0–QX6 implementato e revisionato il 16 ottobre 2026.** Base codice `9745c50`,
branch `codex/personal-autonomous-prep-2026-10-05`, worktree personal-autonomous-prep.

La roadmap estende la [pipeline QA01–QA08](2026-10-11-autonomous-qa-execution-index.md).
La fase locale QX non richiede il provisioning permanente della VPS o backup R2.
Il pilot remoto riuscito non autorizza altre esecuzioni remote.

## Documenti e dipendenze

| Step / piano | Consegna | Prerequisiti | Stato |
| --- | --- | --- | --- |
| [QX0 inventario](../superpowers/plans/2026-10-15-qx0-coverage-inventory.md) | Snapshot iniziale:69check,11gap,10casi visuali; catalogo esteso dagli step successivi | Completato, nessun browser avviato | REVIEWED_LOCAL |
| [QX1 report](../superpowers/plans/2026-10-15-qx1-quality-report.md) | Modello/adapter/writer integrati; Luna37test mirati e Codex75test pipeline+quality PASS; nessun browser reale | QX0 | REVIEWED_LOCAL |
| [QX2 percorsi UX/accessibilità](../superpowers/plans/2026-10-15-qx2-journeys-accessibility.md) | [Report e rilievi](../qa/qx2-journeys-review.md); review Codex57test PASS; browser complessivo FAIL conservato | QX1 | REVIEWED_LOCAL_WITH_FINDINGS |
| [QX3 visuale/responsive](../superpowers/plans/2026-10-15-qx3-visual-responsive.md) | [Report](../qa/qx3-visual-review.md); Codex83test PASS;50geometrie PASS/50pixel UNVERIFIED | Approvazione golden necessaria per compare accettato | REVIEWED_LOCAL_AWAITING_BASELINE |
| [QX4 prestazioni](../superpowers/plans/2026-10-15-qx4-production-performance.md) | [Report](../qa/qx4-performance-review.md); 21test mirati Codex PASS;30campioni/23validi, misure UNVERIFIED | QX1; font finali per baseline finale | REVIEWED_LOCAL_WITH_FINDINGS |
| [QX5 SEO tecnica](../superpowers/plans/2026-10-15-qx5-technical-seo.md) | [Report](../qa/qx5-seo-review.md);74test Codex PASS;41celle reali:20PASS/4FAIL/13BLOCKED/4N-A | QX0/QX1; origine reale per controlli dipendenti | REVIEWED_LOCAL_WITH_FINDINGS |
| [QX6 verifiche umane](../superpowers/plans/2026-10-15-qx6-human-acceptance.md) | [Protocollo e ricevute](../qa/quality-human-protocol.md), [SEO di campo](../qa/quality-seo-field-protocol.md);35test Codex PASS, sessioni NOT_RUN | QX1; persone/device per esecuzione reale, pubblicazione per SEO campo | REVIEWED_LOCAL_PREPARATION_ONLY |

Ordine proposto del ciclo: QX0 → QX1 → QX2 → QX3 → QX4 → QX5 → QX6.
Se manca una baseline umana, terminare il codice QX3 con esito visivo UNVERIFIED
e proseguire sui piani indipendenti dopo review. Non dichiarare completata
l'accettazione visiva per poter avanzare.

## Contesto minimo per risparmiare token

Checkpoint: `/root/qx0_luna` ripreso dopo limite quota; due documenti completati,
report finale presente e review Codex accettata. Controlli JSON/schema/ID/gap,
casi visuali e17link documentali verificati dal root. Corrette granularità
viewport e copertura WebKit; nessuna deduzione di PASS dal catalogo.
QX1 completato da `/root/qx1_luna` e revisionato da Codex:75test indipendenti PASS,
9file/7,59s, con configurazione standard. Corretti reason PASS, perdita di FAIL,
focus incompleto, comparabilità, path output, API writer e isolamento supplemento.
Il supplemento non dichiara complete le prove mancanti; core/exit compatibili.
QX2 revisionato: root57test PASS/6file, raw reimportati con adapter finale.
Conservati FAIL del banner preview che intercetta la navigazione Chromium desktop;
WebKit loading corretto nel helper e testato unitariamente, ancora senza conferma
browser successiva. Nessuna UI modificata, nessun claim di suite browser verde.
QX3 revisionato:83test indipendenti PASS/11file, 50candidate effettive Chrome/WebKit,
50geometrie PASS dopo reimportazione strict; nessun pixel PASS senza golden umano.
Map/album distinguono ingresso e URL osservato; policy baseline preservata.
QX4 revisionato: misura production-preview su226e59e, Chrome155.0.8059.84,
30tentativi/23validi, home mobile CLS lab0,2676. Dettaglio PackLog assente,
un errore Software desktop con causa non registrata, font/fixture provvisori.
Primo tentativo ENOENT conservato; corretto filtro ambiente con test dedicato.
Correzione post-misura del timestamp nell’attribuzione verificata solo nei test,
non ricostruita negli artefatti storici. Nessun confronto field o soglia inventata.
QX5 revisionato:74test indipendenti PASS/6file, scansione reale su c5bba7d con
origine assente;41celle reimportate esattamente. Quattro H1 mancanti/vuoto nel solo
HTML iniziale, non prova di assenza nel DOM React;13blocchi dominio,4N/A JSON-LD
con policy esplicita. Contratti Worker sintetici separati dal runtime reale.
QX6 revisionato:27test specifici e35 con modello qualità verificati da Codex.
Task neutri su device fisici e profili H4 distinti; ricevute assenti NOT_RUN,
provenienza e note minimizzate conservate anche per blocked/abandoned. Corretto
il test negativo che rimuoveva outcome in ogni caso, e rifiutati i placeholder
documentali gap. Nessuna sessione reale, approvazione H1–H5 o telemetria.

## Verifica finale e rilievi non chiusi

Codex ha eseguito sul checkout con tutte le modifiche intended QX6:

- `npm test -- --config vite.config.js`: 191 file PASS, **1694 test PASS e 3 skip preesistenti**, 37,62 s, exit0.
- `npm run build`: prebuild contenuti e controllo atlante inclusi, exit0; geometria deterministica 200647 byte, 138 moduli Vite.
- Catalogo corrente: 165 check con 165 ID univoci. È disponibilità, non 165 prove PASS.

Questa è la verifica unitaria/build, non una nuova esecuzione di `qa:all` né
un annullamento dei risultati negativi nei report browser, prestazioni o SEO.
Gli artefatti privati ignorati dal Git rimangono nel worktree; i riepiloghi sono
versionati e raggiungibili dal README. Nessun push, deploy o nuovo accesso VPS.

| Rilievo / lavoro successivo | Stato e confine |
| --- | --- |
| Banner preview che blocca clic desktop; conferma browser del fix loading WebKit | QX2: conservati FAIL e limite di riesecuzione. Diagnosi/fix locale successivo, non accettazione Safari reale. |
| Pixel e baseline | QX3: 50 geometrie PASS; 50 pixel UNVERIFIED finché Davide non approva golden e design. |
| Home mobile e singolo errore Software desktop | QX4: CLS lab 0,2676 ripetibile, causa da indagare; pageerror senza causa registrata. Ripetere con asset/font approvati, senza spacciare fixture per field data. |
| Dettaglio PackLog non pubblicato | Copertura production incompleta; servono contenuti pubblicabili, non una rotta fabbricata per rendere verde il test. |
| Quattro H1 iniziali assenti/vuoto e 13 blocchi origine | QX5: separare HTML iniziale da DOM JavaScript e valutare rendering/prerender prima di scegliere interventi; origine/rotte restano decisione H3. |
| Sessioni umane e SEO reale | QX6: task e privacy da approvare; Safari/device/VoiceOver/zoom200 reali e accettazione di Davide restano aperti. Campo SEO dopo pubblicazione autorizzata. |
| Runner permanente Mac-spento e backup | Fuori da questo ciclo locale, ancora nei gate e piani QA01–QA08; nessuna attivazione implicita. |

I sette piani non hanno altro codice previsto da implementare in questo ciclo.
I rilievi e i gate sopra restano aperti e non vengono rinominati PASS per chiudere
la coda tecnica. Le soglie prestazionali e il gate SEO non sono stati inventati.

Ogni implementatore legge il proprio piano, la
[specifica](../superpowers/specs/2026-10-15-quality-coverage-ux-seo-design.md), i
[contratti brevi QX](../qa/quality-coverage-contracts.md) e i soli file pertinenti.
Nessuna rilettura della chat o dell'intera cartella docs. Nei piani, i file nuovi
sono proposte da creare, non file già esistenti.

Metodo preservato: un Luna6 alla volta implementa un piano; Codex revisiona diff,
contratti ed evidenze prima del successivo. Niente reviewer aggiuntivo implicito.
Handoff breve: SHA base, piano, task, file interessati, comandi pertinenti ed esito.
Se la review richiede fix, riusare lo stesso implementatore. Commit locale dei
file intended dopo verifiche pertinenti; push, VPS e deploy separati.

## Contratti e criteri comuni

QA01 mantiene manifest/schema/status/exit code. La matrice QX è supplementare:
mostra esplicitamente copertura mancante anche quando il core passa. Non basta
exit0 per attestare casi mai eseguiti. QX4/QX5 hanno CLI locali specializzati;
nessun secondo scheduler. Il collegamento al servizio unattended rimane QA05/08.

Ogni piano deve consegnare diff, test significativi realmente eseguiti,
negativi, artefatti e limiti; non rieseguire ogni suite per una modifica documentale.
Non sommare conteggi sovrapposti. Non sostituire fixture/oracoli/font approvati
per far passare la suite. Nessun nuovo package o browser download implicito.

## Scelte rimandate senza bloccare la preparazione

- SEO è diagnostica fino alla scelta di farla diventare gate di release.
- Le soglie prestazionali si decidono con la baseline QX4; assenza non è PASS.
- I primi compiti usano i flussi della spec e fixture; i contenuti veri restano H2.
- Golden QX3, accettazione design, device, dominio e privacy restano di Davide.
- QX6 prepara report qualitativi; analytics/heatmap/replay restano fuori ambito.

Queste sono condizioni dei piani, non nuove richieste di accesso. Nessun secret
serve per prepararli o implementare i moduli locali previsti.

## Autorevisione del pacchetto

Copertura: spec§2–5→QX0/QX2/QX3; §6→QX1; §7→QX4; §8→QX5/QX6;
§9→questo indice; §10→i sette piani; §11→gate documentati. CANCELLED resta
visibile; NOT_RUN/N/A non vengono inseriti in SuiteOutcome QA01.
Corrette due imprecisioni della bozza: sito con componenti React già presenti;
layoutShiftScore storico da verificare prima di chiamarlo CLS.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging.
