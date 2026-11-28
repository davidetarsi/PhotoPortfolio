# V3 — readiness locale: piano di implementazione/verifica

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Nessun altro agente dall'implementatore.

**Goal:** Consegnare evidenze aggiornate di qualità locale e un elenco preciso di gate umani/live, senza simulare una release.
**Architecture:** Riutilizzare test e preflight esistenti, audit dipendenze read-only e harness browser; distinguere fixture/dev/build da dati e infrastruttura reali. Aggiornare documenti, non dati di produzione.
**Tech Stack:** Vitest, Vite, Playwright, npm audit, controlli SEO/Worker già presenti.
**Spec:** `docs/roadmaps/2026-10-08-local-readiness.md`.

## Global Constraints

Tutti i vincoli della specifica. Non leggere/stampare file secret, state Terraform o env privati. Nessun `npm audit fix`, Wrangler remoto, Terraform apply, curl di form o chiamata Cloudflare. Domini/retention/slug sono decisioni aperte, non valori da inventare.

## Review Focus

- Preflight locale fallente: registrare cause non sensibili e gate live, non bypassare.
- Advisory npm: runtime/dev, severità, catena e fix compatibile distinti; errore rete non equivale a zero.
- Footer CLS: misurare build statico con fixture e spiegare limite senza contenuti/font approvati.
- Rotte/canonical: comportamento opt-in/fail-closed corretto senza origine decisa.
- Bozze/software vuoto: non pubblicare automaticamente i README né confondere fixture con contenuti reali.

### Task 1: Audit, QA integrata e handoff

**Files:** leggere `docs/release/personal-release-checklist.md`, `docs/drafts/software-projects/`, `scripts/check-deploy-security.js`, `src/utils/deploySecurity.js`, test SEO/routing/header e `scripts/qa/performance-metrics.js`. Creare `docs/qa/2026-10-08-local-readiness.md`; aggiornare roadmap V, README e checklist release solo per evidenze nuove. Helper/test di misura footer se necessario, nessuna migrazione.

**Interfaces:** consumare commit V1/V2 revisionati; produrre report con codice SHA, comandi, risultati, evidenze riproducibili e stati PASS/FAIL/UNVERIFIED distinti; human gates H1–H5 invariati.

- [ ] Eseguire `npm test` e `npm run build` una volta, registrare numero file/test/skipped e controllo deterministico atlas. Rilevare eventuali asset o bozze pubblicate accidentalmente nel build (l'indice Software normale resta vuoto se non approvato).
- [ ] Eseguire `npm audit --json` e `npm audit --omit=dev --json` read-only senza stampare segreti. Riportare counts severità, runtime/dev e disponibilità rimedi; fallimento rete va segnato non verificato, non 0. Non aggiornare dipendenze in questo piano senza fix circoscritto motivato e autorizzazione per cambi sostanziali.
- [ ] Eseguire `npm run security:check -- wrangler.json production` e staging; registrare exit/errori non sensibili e spiegare che non verificano privacy bucket live o secret remoto. Controllare test auth/Turnstile/limiter/header senza chiamate esterne.
- [ ] Verificare SEO/routes con test esistenti e browser locale home/Software/About/album/404. Preservare origine opt-in e mancata pubblicazione bozze. Lasciare aperta scelta `/fotografia`/`/photography`; non rinominare rotte approvate senza decisione.
- [ ] Misurare residuo footer home su build statico con fixture a 390×844 e 1440×900, tre cold load per viewport; annotare supporto PerformanceObserver, contributi del footer e CLS pagina, tempi/font/asset fixture. Se non riprodotto dirlo; se causa tecnica riprodotta e indipendente dai contenuti, scrivere regressione prima del fix minimo. Gate finale con asset reali resta aperto.
- [ ] Verificare shell About/galleria, keyboard/axe e rotte con harness aggiornato, limitando rerun a casi pertinenti V1/V2 più smoke comune. Non duplicare intera matrix inutilmente.
- [ ] Aggiornare README con report, roadmap e link ai tre piani; roadmap stato evidenze e review in attesa; checklist candidato distinguendo audit storico 5 ottobre e quello corrente. Riportare campi che Davide deve approvare nelle due bozze senza riscaricare README o renderli pubblici.
- [ ] Commit locale dopo check; report breve al coordinatore. C1–C5 e H1–H5 non diventano chiusi da questi controlli.
