# QA02 — Regressioni visive e tracce Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Confrontare immagini approvate con screenshot ripetibili e conservare
tracce/diff senza fare approvare il design a un agente.

**Architecture:** Playwright Test aggiunto accanto agli script esistenti, fixture
riutilizzate e policy esterna per baseline. Capture genera candidati ignored;
compare non crea/rimpiazza riferimenti. Implementazione locale ora, approvazione e
ripetizione nello stesso ambiente Linux dopo QA05.

**Tech Stack:** `@playwright/test` 1.63.0 exact, Playwright già 1.63.0, Vitest.

**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../../qa/2026-10-11-autonomous-qa-contracts.md). Dipende da QA01.

## Global Constraints

- Riutilizzare test e script QA esistenti; aggiungere ciò che manca, non riscriverli.
- Nessun merge, deploy, invio form reale o accesso ai dati di produzione implicito.
- Baseline visive separate per ambiente/engine, dati e font stabili, approvazione umana iniziale.
- Nessun aggiornamento automatico dei riferimenti per nascondere un difetto.
- Headless WebKit Linux non equivale a Safari macOS/iOS reale.
- Dipendenza solo dev; non aggiornare Playwright a una versione diversa dal piano
  per aggirare errori. Installazioni/download avvengono dopo approvazione del piano.

## Review Focus

1. Riferimento assente/non approvato: UNVERIFIED, senza auto-generation in compare.
2. Engine/font/viewport diversi: rifiuto prima della comparazione.
3. Diff su costa/bussola/overlay: FAIL, non mascheramento del componente.
4. Rendering instabile/rete esterna: readiness e blocchi, non attese arbitrarie.
5. Approvazione alterata/symlink: hash e path verificati dal coordinatore.

## Task 1 — Runner Playwright e fixture portabili

**Files:** creare `playwright.config.js`, `scripts/qa/visual/{fixtures,cases}.js`,
`tests/e2e/visual.spec.js`; modificare `package.json`, `package-lock.json`,
`vite.config.js`, `scripts/qa/public-pages-browser.js`.

**Interfaces:** esportare `installFixtures` già esistente senza cambiarne comportamento;
`prepareVisualPage({page,context,origin,scenario,route,viewport})` in `fixtures.js`;
`VISUAL_CASES` in `cases.js`. Il report visual restituisce SuiteOutcome `id:'visual'`.

- [ ] Aggiungere test RED per la policy del Task 2 prima dell'installazione. Registrare
  come atteso l'import assente; poi installare `npm install --save-dev --save-exact
  @playwright/test@1.63.0`. Verificare che non cambino dipendenze runtime.
- [ ] Configurare `testDir:'./tests/e2e'`, `workers:1`, `retries:0`, timeout 30s,
  trace `retain-on-failure`, screenshot `only-on-failure`, reporter JSON + HTML con
  apertura automatica disabilitata, output ignored. Escludere `tests/e2e/**` da
  Vitest in `vite.config.js`; non ridurre gli altri test.
- [ ] Usare server da `createProjectsPreviewServer`, binding loopback, fixture e
  `waitForPhotographyReadiness(page,viewport)` quando route fotografica. Attendere
  font ready e immagini decodificate; reduced motion, timezone UTC, locale fisso.
  Scegliere i font già disponibili/locali, dichiarando che non sono i font finali.
- [ ] Casi: home, About, mappa, album overlay a 390x844 e 1440x900 per Chromium e
  WebKit; aggiungere mappa 320x568/3440x1440 per entrambi. L'album si apre con
  `.photo-atlas__print-link`, dialog `#photo-atlas-album`; non modificare selettori prodotto.

```js
import { test, expect } from '@playwright/test';
test('map stays full-screen and opens album', async ({ page }) => {
  await page.goto('/fotografia'); // fixture e readiness sono nella fixture test
  await expect(page.locator('[data-atlas-stage]')).toBeVisible();
  await page.locator('.photo-atlas__print-link').first().click();
  await expect(page.locator('#photo-atlas-album')).toBeVisible();
  await expect(page.locator('#photo-atlas-album')).toHaveScreenshot('album.png', {animations:'disabled'});
});
```

- [ ] Task setup allinea screenshot names, environment ID e snapshotPathTemplate;
  compare usa `updateSnapshots:'none'` e preflight della policy. Capture usa
  `page.screenshot` in directory candidate separata, non `toHaveScreenshot` che crea
  riferimenti. Nessuna maschera su costa, menu, testi, foto o errori.

## Task 2 — Policy baseline e adapter visual

**Files:** creare `scripts/qa/visual/{baseline-policy,run}.js`,
`scripts/qa/visual/{baseline-policy,run}.test.js`; modificare
`scripts/qa/pipeline/{suites,adapters}.js`, README.

**Interfaces:** `validateBaselineApproval` dai contratti; CLI
`node scripts/qa/visual/run.js --mode capture|compare --out DIR`.
Approval path e baseline root provengono da config fidata dell'owner, non dal repo
scaricato. L'adapter `normalizeVisualReport` ha input/return del contratto QA01.

- [ ] Eseguire RED per SHA file errato, ambiente errato, file assente, path `../`,
  symlink e auto-update. Ogni caso deve rifiutare prima di lanciare Playwright.

```js
import { expect, test } from 'vitest';
import { validateBaselineApproval } from './baseline-policy.js';
test('approval for another environment is rejected', () => {
  const files=[{path:'atlas.png',sha256:'a'.repeat(64)}];
  const approval={schemaVersion:1,environmentId:'darwin-x64',files,approvedBy:'owner',approvedAt:'2026-10-11T00:00:00Z'};
  expect(() => validateBaselineApproval({approval,files,environmentId:'darwin-x64'})).not.toThrow();
  expect(() => validateBaselineApproval({approval,files,environmentId:'linux-x64'})).toThrow();
});
```

- [ ] Implementare verifica realpath/hash, lista esatta dei casi, policy versionata
  e mapping candidate -> approval esterna. Registrare digest dei riferimenti prima
  e dopo il run; una modifica imprevista è FAIL. Non accettare solo `approvedBy` dal repo.
- [ ] Provare comparatore con screenshot sintetici identici e un rettangolo cambiato:
  primo PASS, secondo FAIL con actual/expected/diff e trace. Controllare candidate
  non approvato -> UNVERIFIED e che compare non scriva nelle baseline.
- [ ] `npm test`, build e `npm run qa:all -- --profile core`; capture locale separato.
  In assenza G-VISUAL la suite extended è UNVERIFIED; i test del comparatore possono
  essere GREEN e revisionati senza approvare la grafica.
- [ ] Report `docs/qa/2026-10-11-qa02-review.md`, commit locale e ledger. Codex
  controlla hash, un diff RED/GREEN e assenza di auto-update. QA03 può avanzare;
  l'accettazione visuale resta G-VISUAL e non blocca i suoi test indipendenti.

Riferimento: [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots).
