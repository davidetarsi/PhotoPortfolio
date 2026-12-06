# QX6 — Accettazione umana e preparazione SEO di campo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** preparare sessioni e registrazione delle verifiche che richiedono persone.
**Architecture:** protocolli eseguibili e ricevute separate dai report macchina;
nessun analytics o import automatico di dati utente in questa prima versione.
**Tech Stack:** Markdown/JSON, Node/Vitest solo per validare le ricevute.
**Spec:** [qualità/UX/SEO](../specs/2026-10-15-quality-coverage-ux-seo-design.md), sezioni3–5,8,11.

## Global Constraints

- Dipende da QX1; [contratti QX](../../qa/quality-coverage-contracts.md).
- VoiceOver/Safari/device e contenuti richiedono evidenza/accettazione umana.
- Analytics, session replay, heatmap, A/B test e raccolta dati utenti fuori ambito.
- Preparazione locale distinta dalle sessioni e dalla SEO dopo pubblicazione.

## Review Focus

- Ricevuta senza SHA/device/data: UNVERIFIED, non accettazione generica.
- Esito riferito a versione precedente: nessuna approvazione del codice corrente.
- Dati personali del partecipante: usare alias non riconducibili, niente registrazioni.
- Device simulato: non chiudere il requisito telefono/tablet/Safari reale.
- Sito non pubblicato: SEO di campo NOT_RUN/BLOCKED, zero richieste webmaster.

### Task 1 — Protocolli di sessione e modulo ricevute

**Files:** Create `docs/qa/quality-human-protocol.md`,
`docs/qa/quality-human-receipt.example.json`, `docs/qa/quality-seo-field-protocol.md`.
**Interfaces:** ricevuta proposta `{schemaVersion:1,sha,checkedAt,reviewerAlias,
device,browser,assistiveTool,zoom,taskId,outcome,notes}`, outcome
`completed|blocked|abandoned`; note prive di nomi/email/IP e dati clienti.

- [ ] Scrivere compiti neutrali: «Trova un progetto software e spiega che cosa
  permette di fare» e «Trova una serie fotografica e apri una foto». Non suggerire
  i pulsanti prima dell'esecuzione. Annotare completamento, errori/ritorni e
  comprensione del passo successivo; eventuali tempi solo diagnostici.
- [ ] Checklist Safari reale, telefono/tablet, VoiceOver e zoom browser200%:
  dispositivo/versione/SHA e osservazioni per task. Elencare espressamente i cinque
  Review Focus come condizioni di validità da verificare nella review.
- [ ] Preparare SEO di campo: dominio e contenuti approvati, proprietà webmaster
  accessibile al proprietario; confronto di intervalli omogenei, impression/click
  aggregati e stato indicizzazione. Nessun risultato se manca pubblicazione.
- [ ] Esempio ricevuta sintetico `.example`, outcome blocked e note «Esempio, non
  prova eseguita». Davide approva compiti e privacy prima di partecipanti reali.
- [ ] Review documentale e commit `docs(qa): prepare human usability and field SEO protocols`.

### Task 2 — Import locale delle sole ricevute approvate

**Files:** Create `scripts/qa/quality/{human-receipt.js,human-receipt.test.js}`;
Modify `docs/qa/quality-catalog.json`. Non raccogliere ricevute reali nel Git.
**Interfaces:** `observationsFromHumanReceipt({receipt,expectedSha,approvedTaskIds})`
restituisce QualityObservation[] con engine human e kind human per rilievi;
il manifest QA01 non viene modificato.

- [ ] RED per SHA errato, chiavi impreviste, timestamp/mapping task invalido,
  device simulato, esito assente e note con email/URL non necessari: rifiuto
  con ragione e nessun dato sensibile nell'errore. Senza ricevuta => NOT_RUN.
  `expect(()=>observationsFromHumanReceipt({receipt,expectedSha:otherSha,approvedTaskIds})).toThrow()`.
- [ ] Validare ricevuta e mappare outcome senza spacciare completamento per
  approvazione globale UX. L'accettazione H1–H5 richiede comunque dichiarazione di
  Davide, separata dalla sessione del partecipante. Non pretendere autenticità
  crittografica del JSON o dedurre che una stringa device provi un device reale.
- [ ] `npx vitest run scripts/qa/quality/human-receipt.test.js`; Codex revisiona
  negativi e mancata chiusura dei gate, commit `feat(qa): validate explicit human review receipts`.

**Completion:** protocolli e import pronti; sessioni reali/SEO di campo marcati
NOT_RUN fino a pubblicazione, contenuti e intervento umano. Nessun tracking installato.
