# A1 — Preview HTTP e browser ripetibile — Implementation Plan

> **For agentic workers:** un solo Luna 6 esegue l'intero piano, poi review del coordinatore. Non creare altri subagent.

**Goal:** verificare la preview isolata e costruire un harness browser ripetibile dei percorsi pubblici.
**Architecture:** riusare il server bozze; fixture intercettate soltanto nel browser di test; Chromium/Chrome isolato, screenshot/report in scratch e nessuna modifica ai contenuti pubblicati.
**Tech Stack:** Node >=22.12.0, Vite, Vitest; `playwright` e `@axe-core/playwright` come sole nuove dipendenze di sviluppo per il browser/audit.
**Spec:** `docs/superpowers/specs/2026-10-05-autonomous-local-preparation-design.md`.

## Global Constraints

- A0 deve essere revisionata e committata. Un solo implementatore, stessa branch locale; nessun push/merge/deploy o invio del form.
- Fixture API e immagini soltanto in `scripts/qa/` e intercettazione browser. `content/projects/` resta vuota. Nessuna fotografia remota reale è necessaria.
- Il server standard delle bozze conserva host loopback, porta 4175 e header noindex/no-store. Il test può chiedere porta 0 per evitare collisioni.
- Browser effimero senza profilo personale; `QA_BROWSER_CHANNEL=chrome` può usare Chrome installato, altrimenti Chromium Playwright. Non pilotare il browser personale via debug remoto.
- Non correggere qui il design. L'audit axe registra i problemi della baseline; A2 li risolve. Browser/font esterni e richieste dati devono essere controllati dalle fixture per rendere le prove ripetibili.

## Review Focus

1. Porta/server/browser in errore: chiusura in `finally`, nessun processo rimasto attivo.
2. Fixture e bozze: assenza da build standard e da percorsi runtime normali.
3. Fallback HTML: il test HTTP deve distinguere JSON/risorse 404 dalle shell Vite, senza dichiarare verificate le 404 Worker live.
4. Progetti chiusi o senza demo/store: nessuna CTA esterna inventata.
5. Assert prima del render: aspettare heading/card/stato applicativo specifici, non un timeout fisso.

### Task 1: HTTP, harness e baseline browser

**Files:** modify `scripts/projects-preview-server.js`, `.test.js`, `package.json`, lockfile e `vite.config.js` solo per escludere output/test browser dai test Vitest se necessario; create `scripts/qa/browser-fixtures.js`, `scripts/qa/public-pages-browser.js`, `scripts/qa/browser-fixtures.test.js`, `docs/qa/2026-10-05-a1-browser.md`; update `docs/software-content.md` e README con comando di QA.

**Interfaces:** `createProjectsPreviewServer({root, port=4175, createServerImpl})`; port è intero 0–65535. `runPublicPagesQa({outputDir, strictA11y=false}) -> report` avvia/chiude server e browser. CLI `npm run qa:browser`; output default `.superpowers/qa/browser/`. Report JSON: route, viewport, scenario, esito smoke, overflow, errori console applicativi, violazioni axe, screenshot e durata; niente PII/token.

- [ ] Eseguire la prova esistente: `RUN_PROJECTS_PREVIEW_HTTP=1 npx vitest run scripts/projects-preview.integration.test.js`. Registrare header e risorse verificate; un fallimento di bind richiede escalation del comando locale, non rimozione del test.
- [ ] RED per nuova porta: testare valore 0, default 4175 e rifiuto -1/65536/non-intero; mantenere tutte le altre opzioni di isolamento. GREEN implementando soltanto l'opzione porta.
- [ ] Installare `npm install --save-dev playwright @axe-core/playwright`. Usare Chrome locale tramite channel per il primo run se non c'è Chromium compatibile; l'eventuale installazione Chromium è setup test, non requisito del sito.
- [ ] Creare fixture API conformi a `validateSiteShape`, `validateAlbumsShape`, `validateManifestShape`, metadata M5 validi e immagini sintetiche dichiarate. Testarle con i validatori reali. Bloccare/intercettare richieste esterne e servire localmente le immagini di test.
- [ ] Implementare harness usando il server esistente e API documentate:

```js
const server = await createProjectsPreviewServer({root, port: 0});
await server.listen();
const browser = await chromium.launch({headless: true, ...(channel ? {channel} : {})});
try {
  const context = await browser.newContext({viewport: {width: 390, height: 844}});
  // La fixture installa routing prima di page.goto; server.resolvedUrls.local fornisce la porta effettiva.
  // Gli assert attendono elementi reali con locator, non sleep.
} finally {
  await browser.close();
  await server.close();
}
```

- [ ] Smoke reale a 390×844 e 1440×900: `/`, `/fotografia`, `/software`, `/software/packlog`, `/software/photo-portfolio-template`, `/about`, album fixture tramite shell galleria esistente. Verificare selezione e CTA interna, indice→scheda→ritorno, reload deep link, immagine caricata (`naturalWidth>0`), heading e nessuna CTA demo/store inventata. API album live/404 Worker rimangono fuori dalla prova Vite.
- [ ] Salvare screenshot e report; axe tramite `new AxeBuilder({page}).analyze()`. Le violazioni iniziali sono baseline per A2, non PASS accessibilità. Il CLI fallisce per errori smoke/infrastruttura; `--strict-a11y` fallisce anche per violazioni serious/critical.
- [ ] Eseguire test mirati server/fixture/preview, `npm run qa:browser`, `npm run build` e `git diff --check`; registrare report e commit locale. Non includere immagini fixture nei file pubblici o screenshot scratch nei commit.

**Acceptance:** HTTP opt-in eseguito; smoke browser ripetibile e verde; nessun leakage, cleanup verificato, problemi di accessibilità classificati e report consegnato per A2.

**Riferimenti API:** [Playwright Browser](https://playwright.dev/docs/api/class-browser), [audit axe in Playwright](https://playwright.dev/docs/accessibility-testing).
