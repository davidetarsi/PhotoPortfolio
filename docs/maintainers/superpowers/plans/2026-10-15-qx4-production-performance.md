# QX4 — Prestazioni sulla build di produzione Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** attribuire spostamenti e trasferimenti su un ambiente riproducibile.
**Architecture:** misuratore locale separato dal dev server, Vite preview di dist,
fixture browser esistenti e report diagnostico; nessuna soglia bloccante inventata.
**Tech Stack:** Vite8 già installato, Playwright, PerformanceObserver, Vitest.
**Spec:** [qualità/UX/SEO](../specs/2026-10-15-quality-coverage-ux-seo-design.md), sezioni3–4,7.

## Global Constraints

- Dipende da QX1; [contratti QX](../../qa/quality-coverage-contracts.md).
- Il layoutShiftScore storico rimane invariato; il nuovo calcolo ha nome/versione espliciti.
- Font finali mancanti sono un limite dichiarato, non sostituiti con download.
- Niente modifiche a layout/font del prodotto o infrastruttura in questo piano.

## Review Focus

- Performance API non supportata: metrica null/UNVERIFIED, mai zero implicito.
- Ambiente font/cache diverso: confronto UNVERIFIED.
- Dev server o dist vecchia: non produrre prova della build corrente.
- Outlier: conservare tutte le misure oltre a mediana e variabilità.
- Dati identificativi nell'attribuzione: conservare selettori allowlisted, non testi del DOM.

### Task 1 — Modello delle misure

**Files:** Create `scripts/qa/performance/{metrics.js,metrics.test.js}`,
`scripts/qa/quality/{import-envelope.js,import-envelope.test.js}`; Read
`scripts/qa/performance-metrics.js`, `performance-metrics.test.js`,
`scripts/qa/home-footer-smoke.js`. Non cambiare la semantica delle metriche storiche.
**Interfaces:** `summarizeSamples(samples) -> {median,min,max,count}` con null se
nessun campione finito; `calculateCls(entries) -> number|null` e metricVersion
esplicita. Esempi di input entry `{startTime,value,hadRecentInput}`.

Prima dell'importazione definire e testare la funzione pura condivisa
`importQualityEnvelope({envelope,expectedSha,expectedEnvironment})`:
restituisce le sole osservazioni validate, rifiuta SHA/ambiente diversi, schema
malformato e duplicati; metadati ignoti non diventano prova di comparabilità.
QX5 riusa questa funzione. Il writer QX1 riceve osservazioni grezze senza SHA:
scartare l'envelope prima della validazione perderebbe il vincolo già previsto
dal contratto. Nessun nuovo scheduler o import automatico di report storici.

- [ ] RED per NaN/assenza di supporto, input recente escluso, gruppi separati da
  pause >=1s e finestra <5s (test esattamente1000/5000ms), ultimo gruppo più piccolo del precedente,
  campioni mancanti. Esempio: due gruppi0,2 e0,1 => CLS0,2, non somma0,3.
  Precisione rispetto alla bozza: la [reference Google](https://github.com/GoogleChrome/web-vitals/blob/main/src/lib/LayoutShiftManager.ts)
  usa confronti stretti per aggiungere eventi alla stessa finestra. Il risultato
  locale resta limitato alla durata osservata, non al ciclo di vita completo.
- [ ] Implementare funzioni pure. LCP raccolto come valore lab; INP senza scenario
  di interazione e supporto non viene dichiarato disponibile. Nessuna sostituzione
  con loadEvent o tempo di click. TransferSize0 deve indicare cache/non misurabile.
- [ ] `npx vitest run scripts/qa/performance/metrics.test.js scripts/qa/performance-metrics.test.js`:
  RED prima delle funzioni, GREEN poi. Commit `feat(qa): model reproducible lab performance`.

### Task 2 — Preview build, browser e report

**Files:** Create `scripts/qa/performance/{run.js,run.test.js}`;
Modify `package.json` per `qa:performance`, `docs/qa/quality-catalog.json` per gli
ID realmente prodotti/importabili; Create `docs/qa/qx4-performance-review.md`.
**Interfaces:** `runPerformance({root,outDir,sha,engine:'chromium'}) -> envelope QX1`.
CLI solo root repository corrente e output validato con assertOutputDirectory.

- [ ] RED con adapter browser/server finti: dist assente/mismatch SHA, font assente,
  errori risorsa, deadline e cleanup in finally; network non loopback bloccata.
  `expect(report.observations[0].status).toBe('UNVERIFIED')` per API non supportata.
- [ ] Usare Vite `preview` su host127.0.0.1/porta assegnata, dist prodotta dal run
  corrente (preferibilmente in una directory nuova del run, senza riuso di dist
  preesistente); verificare SHA/checkout prima e dopo la build. Nessun riuso
  createProjectsPreviewServer che usa createServer/dev.
  InstallFixtures per API/immagini: segnalare dati sintetici e font-policy.
- [ ] Misurare `/`, `/fotografia`, `/software`, dettaglio e `/about` a390×844 e
  1440×900; tre contesti cold-cache indipendenti per caso. Warm-cache separata se
  raccolta. Observer prima della navigazione, finestra fissa10s dopo readiness;
  attribuzione limitata a ID/data-attribute e rettangoli, nessun testo o URL esterno.
- [ ] Timeout complessivo10min, cleanup bounded con processi propri. Output envelope
  QX1 + campioni raw + screenshot solo nei casi utili; nessun confronto se metadati
  incompleti. Missing font finale => baseline provvisoria UNVERIFIED.
  La deadline deve interrompere anche await bloccati; persistere output parziale e
  limiti se build/browser falliscono. Errori risorsa/pagina non rendono un campione
  completo solo perché HTML è200. Attribuzione con allowlist esplicita, non regex
  generica per qualunque data-attribute. Testare importazione nel modello QX1 con
  catalogo corrente, così gli ID prodotti non sono osservazioni sconosciute.
- [ ] `npx vitest run scripts/qa/performance`; poi `npm run build` e
  `npm run qa:performance -- --out .superpowers/qa/qx4-performance` su checkout
  committato/clean che corrisponde allo SHA registrato. Niente browser download.
- [ ] Codex revisiona attribuzione home, raw/mediana e comparabilità. Il report
  distingue problema confermato, segnale e limite; soglie/gate e fix richiedono
  decisione successiva. Commit finale documentale quando verde.

**Completion:** misure ripetibili o limite esplicito, nessun claim di Core Web
Vitals reali degli utenti; report importabile da writer QX1 dello stesso SHA.
