# QX0–QX6 — Piani per copertura, UX, prestazioni e SEO

Specifica e struttura confermate da Davide per la preparazione dei piani.
**Esecuzione seriale autorizzata; QX0 interrotto dalla quota del modello.** Base codice `9745c50`,
branch `codex/personal-autonomous-prep-2026-10-05`, worktree personal-autonomous-prep.

La roadmap estende la [pipeline QA01–QA08](2026-10-11-autonomous-qa-execution-index.md).
La fase locale QX non richiede il provisioning permanente della VPS o backup R2.
Il pilot remoto riuscito non autorizza altre esecuzioni remote.

## Documenti e dipendenze

| Step / piano | Consegna | Prerequisiti | Stato |
| --- | --- | --- | --- |
| [QX0 inventario](../superpowers/plans/2026-10-15-qx0-coverage-inventory.md) | Catalogo di test/rotte/flussi e lacune con riferimenti verificati | Report finale implementatore e review Codex | IMPLEMENTING_QUOTA_BLOCKED |
| [QX1 report](../superpowers/plans/2026-10-15-qx1-quality-report.md) | Modello, adapter e supplemento integrato nel writer QA01 | QX0 | PLAN_READY |
| [QX2 percorsi UX/accessibilità](../superpowers/plans/2026-10-15-qx2-journeys-accessibility.md) | Passi e stati dei flussi, focus/tastiera e axe | QX1 | PLAN_READY |
| [QX3 visuale/responsive](../superpowers/plans/2026-10-15-qx3-visual-responsive.md) | Matrice geometria/pixel, baseline con policy QA02 | QX1/QX2; approvazione golden per compare accettato | PLAN_READY |
| [QX4 prestazioni](../superpowers/plans/2026-10-15-qx4-production-performance.md) | Misure sulla build di produzione e attribuzione layout shift | QX1; font finali per baseline finale | PLAN_READY |
| [QX5 SEO tecnica](../superpowers/plans/2026-10-15-qx5-technical-seo.md) | Analisi HTML/URL e contratti sitemap locale | QX0/QX1; origine reale per controlli dipendenti | PLAN_READY |
| [QX6 verifiche umane](../superpowers/plans/2026-10-15-qx6-human-acceptance.md) | Protocolli e validazione ricevute | QX1; persone/device per esecuzione reale, pubblicazione per SEO campo | PLAN_READY |

Ordine proposto del ciclo: QX0 → QX1 → QX2 → QX3 → QX4 → QX5 → QX6.
Se manca una baseline umana, terminare il codice QX3 con esito visivo UNVERIFIED
e proseguire sui piani indipendenti dopo review. Non dichiarare completata
l'accettazione visiva per poter avanzare.

## Contesto minimo per risparmiare token

Checkpoint: agente `/root/qx0_luna`, Luna6, fermato per esaurimento quota account.
Bozze catalogo/inventario presenti, non accettate né committate. Catalogo JSON
valido con69check; correzione motori visuali applicata, review completa ancora
da fare. Report finale dell'implementatore non scritto. Riprendere lo stesso
agente dalla workspace SDD di QX0; nessun nuovo agente QX1 prima dell'accettazione.
QX1–QX6 non avviati. Autorizzazione alla sequenza resta valida; nessun cambio
di modello o fallback API autorizzato da questa interruzione.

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
