# QA01 — Runner deterministico e report unico Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eseguire le suite esistenti con un comando, copertura esplicita e report
finale verificabile anche quando un child fallisce o resta bloccato.

**Architecture:** Runner Node con argv allowlisted, adapter per i report esistenti e
manifest atomico. Nessuna AI o infrastruttura nuova; stessa implementazione portabile
per Mac e futuro job Linux, preservando i controlli già revisionati.

**Tech Stack:** Node >=22.12, Vitest, Playwright già in lock; nessuna nuova dipendenza.

**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../../qa/2026-10-11-autonomous-qa-contracts.md).

## Global Constraints

- Riutilizzare test e script QA esistenti; aggiungere ciò che manca, non riscriverli.
- Separare esecuzione deterministica, diagnosi AI, correzione e review.
- Nessun merge, deploy, invio form reale o accesso ai dati di produzione implicito.
- Un solo job alla volta. Nessun download browser implicito; assenza = UNVERIFIED.
- Non modificare design, contenuti, slug, foto, credenziali o il checkout Desktop.

## Review Focus

1. Exit 0 con zero test/report assente: risultato non PASS.
2. Suite omessa, duplicata o nuovo skip: copertura non falsificata.
3. SIGTERM/timeout con child e server vivi: cleanup bounded, evidenze conservate.
4. Output path symlink/escape e argv arbitrari: rifiuto prima dello spawn.
5. Chrome di sistema assente o token ereditati: browser portabile, ambiente ridotto.

## Task 1 — Manifest, adapter e contratti dei risultati

**Files:** creare `scripts/qa/pipeline/{manifest,adapters,report,suites}.js`,
`scripts/qa/pipeline/{manifest,adapters,report}.test.js`,
`config/qa/approved-skips.json`; modificare `package.json` per `qa:all`.

**Interfaces:** produrre le funzioni QA01 del documento contratti. `suites.js`
esporta `CORE_SUITES` e `suiteDescriptors({root,outDir})`; un descriptor è
`{id,argv:string[],env:object,timeoutMs:number,reportPath:string|null}`.

- [ ] Creare test RED, includendo questa assertion e casi per duplicate ID, nuovo
  skip e zero assertion Vitest. Nessuna libreria test diversa da Vitest.

```js
import { expect, test } from 'vitest';
import { createManifest, recordSuite, finalizeManifest } from './manifest.js';
test('coverage missing cannot pass', () => {
  const m = createManifest({ request:{schemaVersion:1,runId:'00000000-0000-4000-8000-000000000001',sha:'a'.repeat(40),profile:'core'},
    versions:{node:'24.21.0',playwright:'1.63.0',wrangler:'4.149.0',os:'linux',arch:'x64'},startedAt:'2026-10-11T00:00:00Z' });
  const outcome={id:'unit',status:'PASS',exitCode:0,startedAt:m.startedAt,finishedAt:m.startedAt,durationMs:0,artifacts:[],reason:null,stats:{passed:1,failed:0,skipped:0}};
  expect(finalizeManifest(recordSuite(m,outcome),{finishedAt:m.startedAt}).status).toBe('UNVERIFIED');
});
```

- [ ] Eseguire `npm exec -- vitest run scripts/qa/pipeline/manifest.test.js --maxWorkers=1`;
  RED deve essere l'import/funzione assente, non una dipendenza browser mancante.
- [ ] Implementare validazione/aggregazione pura secondo contratti; adapter rigorosi
  per JSON Vitest/public-pages e stdout JSON footer/readiness. Errore parse = UNVERIFIED.
  Generare Markdown escaped, SHA e stati aperti anche se non c'è output di una suite.
- [ ] Prima di registrare skip, eseguire una baseline JSON della suite corrente e
  censire file/fullName/reason dei tre skip storici; Codex verifica l'allowlist. Il
  numero tre non è una tolleranza e nessun nuovo skip viene approvato dal generatore.
- [ ] Verificare RED/GREEN dei cinque casi del Review Focus; commit solo dei file
  del task dopo `git diff --check`. Aggiornare README con il comando e i suoi limiti.

## Task 2 — Supervisione e portabilità degli script browser

**Files:** creare `scripts/qa/pipeline/{run,process}.js`,
`scripts/qa/pipeline/{run,process}.test.js`, `scripts/qa/browser-launch.js` e relativo
test; modificare `scripts/qa/home-footer-smoke.js`, `page-readiness-smoke.js` e
`public-pages-browser.js`. Non toccare il comparatore storico dist/F1.

**Interfaces:** `launchOptions({engine,channel,platform})` -> opzioni Playwright;
`runChild({argv,cwd,env,timeoutMs,spawnImpl})` -> `{exitCode,stdout,stderr,timedOut}`;
`runPipeline` dai contratti, CLI `node scripts/qa/pipeline/run.js --profile core --out DIR`.
La CLI sceglie SHA da Git e runId UUID; l'import accetta il request già validato.

- [ ] Scrivere test RED di `launchOptions`: default Chromium senza channel, WebKit
  rifiuta channel, su Linux Chromium richiede `chromiumSandbox:true`; nessun
  `--no-sandbox`. Testare output fuori root e symlink con directory temporanee.
- [ ] Testare `runChild` con child reale locale che ignora SIGTERM e apre una porta:
  timeout deve terminare quel gruppo, non altri PID, preservando stdout diagnostico.
  Con spawn finto asserire `shell:false` e assenza delle chiavi modello/Cloudflare.
- [ ] Implementare supervisione, finally e gestione SIGINT/SIGTERM. Avviare le suite
  in serie, non `Promise.all`. Unit JSON via CLI Vitest locale senza passWithNoTests;
  build precede footer; browser obbligatori uno per volta. Timeout proposti: unit
  10 min, build 5 min, ogni browser 10 min, footer 3 min, readiness 2 min, totale 45 min.
- [ ] Rendere footer e readiness portabili: `--out`, channel solo opt-in, header del
  report coerente con l'engine reale. Il child negativo conserva exit nonzero ma il
  contratto esterno è PASS soltanto con tutte le tre failure e porta rilasciata.
- [ ] Eseguire `npm test` e `npm run build`, poi `npm run qa:all -- --profile core`.
  Se engine non disponibile, report UNVERIFIED; non installarlo silenziosamente.
- [ ] Produrre `docs/qa/2026-10-11-qa01-review.md` con evidence path ignored,
  esiti e limitazioni; commit locale. Codex verifica report finale, failure contract,
  adapter skip/zero-test e diff prima di autorizzare QA02.

## Handoff

Piano implementabile localmente dopo G-PLAN. Nessuna SSH o chiamata API necessaria.
Il conteggio storico 1084 PASS non sostituisce una verifica della nuova suite.
Aggiornare il ledger, non aprire una nuova roadmap o dichiarare pronta la VPS.
