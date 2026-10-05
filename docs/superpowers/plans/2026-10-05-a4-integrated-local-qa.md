# A4 — QA locale integrata e pacchetto di release — Implementation Plan

> **For agentic workers:** un solo Luna 6 prepara evidenze e correzioni pertinenti; il coordinatore fa la review finale. Nessun altro subagent.

**Goal:** consegnare un commit candidato verificato localmente e un elenco preciso delle decisioni e verifiche rimaste.
**Architecture:** riusare suite, harness A1/A2 e preflight R0; classificare le evidenze senza confondere preview, locale e deploy live.
**Tech Stack:** npm/Vitest/Vite, harness Playwright/axe, Worker preflight esistente, Git.
**Spec:** `docs/superpowers/specs/2026-10-05-autonomous-local-preparation-design.md`.

## Global Constraints

- Per chiudere A4 devono essere revisionate A0–A3. In caso di gate A1/A2 bloccati, si possono preparare prove indipendenti ma A4 resta parziale.
- Nessun contenuto reale promosso, nessun dominio inventato, nessun cambiamento Cloudflare, secret, notifica o migrazione.
- Report riferito a SHA verificabile. Separare evidenze del commit di codice da eventuale successivo commit solo documentale.
- Benchmark locale con asset sintetici/bozze: non certifica Core Web Vitals sul sito pubblicato. Non dichiarare INP reale da una misura sintetica.
- `security:check` sulla configurazione reale incompleta può fallire in modo atteso: il gate live resta aperto, non modificare config per occultarlo.

## Review Focus

1. Test/browser skipped o impediti: UNVERIFIED esplicito, mai PASS implicito.
2. Bundle/debug/draft leakage: niente fixture/progetti/bozze nel build standard.
3. Audit offline: nessun claim zero senza esito corrente riuscito; distinguere dependency report da vulnerabilità runtime sfruttabili.
4. Performance fixture: misure e profilo dichiarati, nessun claim pubblico senza dati reali.
5. Operazioni di release: checklist e rollback preparati, nessuna esecuzione remota o chiusura automatica dei gate.

### Task 1: Verifica candidata e consegna

**Files:** create `docs/qa/2026-10-05-a4-local-acceptance.md`, `docs/release/personal-release-checklist.md`; update README, indice e roadmap qualità con stato locale preciso. Modify solo script harness se necessario per includere misure numeriche; nessun refactor non giustificato.

**Interfaces:** consuma SHA/evidenze A0–A3; produce report unico PASS/FAIL/UNVERIFIED, screenshot/reports scratch raggiungibili per ispezione e checklist staging con owner/dependenze. Una successiva modifica al codice invalida soltanto le prove interessate e richiede nuova evidenza.

- [ ] Registrare `git rev-parse HEAD`, versione Node e browser e stato Git. Eseguire `npm test`, `npm run build`, test HTTP opt-in e `npm run qa:browser -- --matrix --strict-a11y`. Conservare i log in scratch e riportare conteggi effettivi.
- [ ] Verificare indice pubblicato `[]`, nessun Markdown/cover di bozza o pagina dettaglio di bozza in `dist`, nessun nuovo segreto/PII fixture negli asset. Esaminare bundle gzip e total image bytes della preview; non leggere credenziali per le scansioni.
- [ ] Eseguire `npm audit --json` e `npm audit --omit=dev --json`; report corrente disponibile oppure UNVERIFIED se rete negata. Registrare eventuali problemi concreti ed esposizione separata. Non usare `audit fix --force`; correzioni fuori scope ampie sono findings, non autorizzazione a migrare stack.
- [ ] Eseguire `npm run security:check` sulla config locale, stampando solo gli esiti del preflight. Verificare il bundle Worker con configurazione sintetica solo se necessario; niente comandi che carichino una versione o leggano secret remoti.
- [ ] Misurare nel browser tempi/bytes e layout shift per i percorsi principali con profilo esplicito; usare i risultati solo come baseline locale. Eventuali ottimizzazioni devono risolvere un finding concreto e avere verifica mirata.
- [ ] Preparare checklist C1–C5 con approvazioni/dati mancanti, backup e rollback, versione candidata e sequenza staging→verifica→produzione. Canonical, asset reali e preview social live richiedono C2/C3; privacy/retention form restano decisione dedicata prima della release, non copy legale improvvisato.
- [ ] Aggiornare indice/README/roadmap e report senza chiudere R0 live, R4 editoriale, R5 manuale o R6. `git diff --check`, self-review e commit locale dei documenti/cambiamenti pertinenti.

**Acceptance:** nessun finding locale importante aperto non classificato; evidenze riproducibili e revisione completa del pacchetto; gate esterni/manuali nominati con owner e sequenza. Consegna locale conclusa, release pubblica ancora condizionata.
