# Contratti locali QX0–QX6

Stato: API locali implementate e revisionate; [indice delle evidenze e dei limiti](../roadmaps/2026-10-15-quality-coverage-index.md). Non attestano esecuzioni reali o accettazioni mancanti.
Specifica: [qualità/UX/SEO](../superpowers/specs/2026-10-15-quality-coverage-ux-seo-design.md).

Le implementazioni usano Node ES modules, Vitest, Playwright/axe e Vite già presenti.
Non aggiungono dipendenze o cambiano la policy dei browser. I risultati supplementari
non sostituiscono il manifest QA01 o i suoi stati/exit code.

## Dati

`CoverageCatalog = {schemaVersion:1, checks:CoverageCheck[]}`.
`CoverageCheck = {id,area,route,flowId,state,engines:string[],sourceSuite,sourceCase,required:boolean,manual:boolean}`.
La sola policy N/A SEO JSON-LD aggiunge facoltativamente `applicability:{notApplicableReasons:string[]}`.
Tutte le stringhe sono non vuote; id univoci. Area in
`functional|journeys|accessibility|visual|performance|seo|human`.
Route relativa locale con slash iniziale, senza host/query/fragment; stato indica
lo scenario, per esempio normal/loading/error/empty. sourceCase identifica un
caso realmente prodotto o una lacuna dichiarata, non una supposizione.

`QualityObservation = {checkId,engine,status,reason,evidencePaths:string[],metrics:object|null}`.
Status in `PASS|FAIL|BLOCKED|UNVERIFIED|CANCELLED|NOT_RUN|NOT_APPLICABLE`.
Ogni status diverso da PASS richiede reason non vuota; NOT_APPLICABLE è ammesso
solo con motivazione prevista nel catalogo/policy revisionata. Non significa skipped.
Un input duplicato, sconosciuto o malformato invalida la raccolta: nessuna deduzione
di PASS dal solo exit0, assenza di errori o numero totale di pagine.
Un check SEO JSON-LD può dichiarare `applicability:{notApplicableReasons:string[]}`;
solo motivazioni esplicite, non vuote e univoche sono ammesse, e un'osservazione
`NOT_APPLICABLE` deve corrispondere esattamente a una di esse. Questa policy non
è estendibile agli altri check e non equivale a `NOT_RUN`.

`QualityReport = {schemaVersion:1,runId,sha,environment,coreStatus,coverageStatus,cells,findings,comparability}`.
Environment contiene `os,arch,node,engineVersions,viewportPolicy,fontPolicy,
fixtureDigest,buildMode,cachePolicy,toolVersions,catalogDigest`.
Le proprietà ignote/non misurate sono null e rendono il confronto UNVERIFIED.
Le celle sono espanse per check×engine; manuali usano engine `human`.
CoverageStatus: CANCELLED prevale, poi FAIL, BLOCKED, UNVERIFIED (anche required
NOT_RUN), infine PASS solo con tutti i check required passati/applicabilità
documentata. I check opzionali NOT_RUN restano visibili e non bloccano il core.
Nessuna severità o raccomandazione cambia lo status deterministico di origine.

`Finding = {checkId,severity:'high'|'medium'|'low',kind:'verified'|'signal'|'human',summary,suggestion,evidencePaths}`.
Nessun voto UX/SEO globale. Test e suggerimenti restano distinguibili.

## Interfacce condivise

- `buildQualityReport({manifest,catalog,observations,environment}) -> QualityReport`
  in `scripts/qa/quality/model.js`, funzione pura: nessuna lettura di file o rete.
- `writeQualityReport({quality,outDir}) -> Promise<{qualityPath,qualityReportPath}>`
  in `scripts/qa/quality/report.js`: quality.json e quality.md, atomici/0600,
  output canonico privato, escaping e artefatti verificati come QA01.
- `writeReport({manifest,outDir,qualityInput?})` resta compatibile con QA01;
  qualityInput `{catalog,observations,environment}` opzionale produce il supplemento
  e aggiunge un link al report core; non modifica il manifest né l'exit core.
- `observationsFromBrowser({report,catalog,engine}) -> QualityObservation[]`
  in `scripts/qa/quality/browser-adapter.js`; mappa prove per caso esatto,
  non trasforma un report browser globale PASS in PASS di ogni cella.
- `observationsFromVisual({report,catalog}) -> QualityObservation[]`
  in `scripts/qa/quality/visual-adapter.js`, preserva approvazione/baseline mancanti.
- `compareQualityReports({previous,current}) -> {status:'COMPARABLE'|'UNVERIFIED',reason,changes}`
  in `model.js`: un confronto manca se environment/catalogo incompatibili.
- `importQualityEnvelope({envelope,expectedSha,expectedEnvironment}) -> QualityObservation[]`
  in `import-envelope.js` (QX4, riusata da QX5): validare schema, SHA e ambiente
  prima di estrarre osservazioni per il writer; mismatch rifiutati. Un ambiente
  con dati ignoti non autorizza confronti né certifica equivalenza reale.
- `observationsFromHumanReceipt({receipt,expectedSha,approvedTaskIds}) -> QualityObservation[]`
  in `human-receipt.js`: ricevuta esplicita per un task del catalogo `human-receipt`,
  SHA esatto e metadati dichiarati. Assenza => NOT_RUN; completed/blocked/abandoned
  => PASS/BLOCKED/CANCELLED del solo task. Non chiude H1–H5 e non autentica la prova.

Non inferire i risultati QX4–QX6 dal core. I CLI QX4/QX5 producono envelope
`{schemaVersion:1,sha,environment,observations}` per importazione esplicita tramite
writer; nessuna scansione libera di report vecchi, file di segreti o directory VPS.
L'integrazione di nuove esecuzioni nel coordinatore permanente è un passo QA05/08
successivo, con review del piano relativo.
QX6 è un importatore puro di ricevute e protocolli, non un CLI che esegue sessioni
umane. Le checklist device/Safari/VoiceOver/zoom200 restano profili distinti e
manuali; non sono prerequisiti tutti insieme per ogni task neutrale.

## Limiti comuni

Niente rete esterna, download, deploy, account, bucket o credenziali. Fixture solo
sintetiche; i font finali mancanti sono un limite dichiarato. Baseline visive umane
owner-owned fuori checkout; ricevute umane non sono oracoli firmati. Osservazioni
importate con SHA diverso sono rifiutate; metadati identici non autorizzano a
falsificare un'osservazione. Artefatti solo relativi al run: vietati traversal,
symlink e URL; testi Markdown escaped. Interruzioni preservate con cleanup bounded.
