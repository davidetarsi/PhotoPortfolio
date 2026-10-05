# R5 — Struttura Software prima della review del design — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans per implementare i due task in sequenza. Steps use checkbox (`- [ ]`) syntax for tracking. Il metodo esecutivo concordato nella sessione prevale sulla raccomandazione generica.

**Goal:** Validare i JSON runtime contro M5 e mostrare stati espliciti e navigabili nell'indice e nel dettaglio Software, senza attendere contenuti reali.

**Architecture:** I fetcher restano il confine dei dati e riusano `validateProjectMeta()` browser-compatible; i componenti ricevono solo record validati. Le entry mostrano loading prima delle richieste e conservano lifecycle, chrome e distinzione errore/404 esistenti. Nessuna nuova rotta o modalità di pubblicazione.

**Tech Stack:** Node.js `>=22.12.0`, JavaScript ESM, React 19, Vitest 4 e Vite 8; nessuna dipendenza nuova.

**Spec:** scope R5 concordato nella sessione; `docs/software-content.md`, `docs/superpowers/plans/2026-09-30-personal-m5-software-content-foundations.md` e `docs/superpowers/plans/2026-09-30-personal-m6-software-pages.md`.

## Global Constraints

- Base verificata il 2026-10-04: `/private/tmp/photoportfolio-m3-YOnwQjJ7`, branch `codex/personal-r3-software`, HEAD `b86bbd2c86fa7be745f75e261d853978d9b8d344`. Ricontrollare Git e preservare tutte le modifiche R4/preview già presenti.
- Solo struttura runtime, stati e test pertinenti. Fuori scope: publish, contenuti reali, cover, canonical/sitemap, R0/R6, infrastruttura live e redesign visuale. Nessun commit/push/deploy per questo piano.
- `content/projects/` resta vuota; fixture solo nei test. Non cambiare schema/status M5 né promuovere `docs/drafts/`. Lo `status: active` della preview è un adattamento tecnico in memoria, non una conferma editoriale.
- Bozze, stato reale dei prodotti, ruolo/risultati, CTA pubbliche, cover e input editoriali restano `UNVERIFIED`. Origine canonica e decisione `/fotografia` versus `/photography` restano `UNVERIFIED`; conservare le URL attuali.
- `bodyHtml` resta prodotto dalla sanitizzazione M5, anche nella preview. Il controllo runtime dello schema non certifica la sicurezza di HTML proveniente da un'origine arbitraria e non introduce una seconda pipeline Markdown.

## Copertura già presente e QA

`docs/design/r3b/software-qa.md` copre gli stati **della home**, non loading delle pagine indice/dettaglio. `custom/software/entry.test.js` copre mount su deep link, path invalido, 404/noindex, errore server/offline, cleanup e bfcache; `project-pages.test.js` copre slug sicuro, fallback HTML e generazione statica. `scripts/projects-preview-server.test.js` e `scripts/projects-preview.integration.test.js` coprono shell deep-link, risorse 404 e isolamento delle bozze: non duplicare queste prove.

Le evidenze R4 già registrate sono nei piani `2026-10-04-personal-r4-real-content.md` (Task 1/2) e `2026-10-04-projects-draft-preview.md` (checkpoint e QA), entrambi in questa directory. Non esiste ancora un QA R4 dedicato sotto `docs/qa/`; non citarlo come svolto. La preview HTTP opt-in e il browser restano distinti dalle prove DOM/offline. `docs/qa/2026-09-30-personal-m4-photography.md` conserva i limiti della QA fotografia; questo piano non li chiude.

## Review Focus

1. JSON formalmente valido ma record incompleto: errore controllato, nessuna card/CTA parziale (Task 1).
2. Slug duplicato, riservato o diverso dal dettaglio richiesto: rifiuto prima del render (Task 1).
3. URL/date/cover/status non M5: rifiuto, senza reinterpretare campi editoriali (Task 1).
4. Richiesta pendente con dati stale: solo loading annunciato, navigazione disponibile (Task 2).
5. Risposta tardiva dopo pagehide e errore versus 404: nessun remount; semantica/noindex esistenti preservati (Task 2).

---

### Task 1: Contratto runtime M5

**Files:** modify `custom/software/project-pages.js`, `custom/software/project-pages.test.js`; leggere `custom/software/project-schema.js` senza cambiarne il contratto. Aggiornare le fixture del solo test modificato affinché includano tutti i campi M5.

**Interfaces:** mantenere `fetchProjectIndex(fetchImpl) -> Promise<ProjectMeta[]>`, `fetchProjectDetail(slug, fetchImpl) -> Promise<ProjectMeta & { bodyHtml: string }>` e `SoftwarePageDataError.status`. Validare metadata con `validateProjectMeta(meta, `${slug}.md`)`; per il dettaglio separare prima `bodyHtml`. Indice: array, record M5, slug unici, nessun `bodyHtml`; dettaglio: slug richiesto e `bodyHtml` stringa non vuota. Dati invalidi producono `SoftwarePageDataError` con `status: null`, non 404. Preservare ordine indice e campi opzionali validi.

- [x] **RED:** estendere `project-pages.test.js` con fixture M5 completa e `it.each` per title mancante, technologies non-array, status invalido, featured non-boolean, order negativo, cover fuori namespace, URL non-HTTPS, repository invalido, data impossibile, campo inatteso; aggiungere slug duplicato/riservato, dettaglio con slug diverso e body assente/non-stringa/vuoto. Verificare anche indice `[]`, record completo senza URL e output compatibile della preview.

```js
await expect(fetchProjectIndex(async () => response([{ ...validMeta, title: null }])))
  .rejects.toMatchObject({ name: 'SoftwarePageDataError', status: null });
await expect(fetchProjectDetail(validMeta.slug, async () => response({ ...validMeta, bodyHtml: '' })))
  .rejects.toMatchObject({ name: 'SoftwarePageDataError', status: null });
```

- [x] Eseguire `npx vitest run custom/software/project-pages.test.js` e osservare i nuovi FAIL; implementare la validazione nei fetcher avvolgendo gli errori di schema con il messaggio pubblico esistente e `cause`. Non importare `project-content.js` (Node/fs) nel browser.
- [x] **GREEN:** `npx vitest run custom/software/project-pages.test.js custom/software/project-schema.test.js custom/software/project-draft-preview.test.js`.

**Acceptance:** JSON malformato o non M5 non raggiunge React; JSON M5 normale e preview rimangono compatibili; ordine/CTA e distinzione 404/server/offline invariati.

### Task 2: Loading/error/empty navigabili

**Files:** modify `custom/software/SoftwareIndex.jsx`, `custom/software/SoftwareProject.jsx`, `custom/software/index-entry.jsx`, `custom/software/project-entry.jsx`, `custom/software/SoftwareIndex.test.jsx`, `custom/software/SoftwareProject.test.jsx`, `custom/software/entry.test.js`; create `docs/qa/2026-10-04-personal-r5-software-structure.md`. Riutilizzare `custom/ui/StatusMessage.jsx` e `custom/ui/ActionLink.jsx`, senza cambiare CSS o layout.

**Interfaces:** mantenere props esistenti; `status: 'loading'` prevale sui dati stale. Indice: loading con titolo «Caricamento dei progetti», `role="status"`; error/empty conservano titolo e testo esistenti. In tutti i tre stati offrire link locali `/about` («About e contatti») e `/fotografia` («Fotografia»). Dettaglio: loading con h1 «Caricamento del progetto», `role="status"` e link `/software` («Tutti i progetti»); error/not-found conservano il percorso già presente. Un dettaglio assente resta not-found, non un progetto vuoto inventato.

- [x] **RED DOM:** testare loading con fixture stale e senza dati, assenza card/case study/CTA esterne, heading/status e href recupero; testare link di recupero nell'empty/error dell'indice. Nelle entry usare una Promise differita per fetch/chrome: il loading deve essere montato prima della risoluzione e poi sostituito da ready/empty/error/not-found.

```js
const el = await render({ status: 'loading' });
expect(el.querySelector('[role="status"]')?.textContent).toMatch(/caricamento/i);
expect(el.querySelector('[data-project-card], .software-project__case-study')).toBeNull();
```

- [x] Eseguire `npx vitest run custom/software/SoftwareIndex.test.jsx custom/software/SoftwareProject.test.jsx custom/software/entry.test.js` e osservare i nuovi FAIL; aggiungere i rami loading prima dei rami ready/not-found e renderizzare loading nelle entry prima degli await. Preservare `disposed`, pagehide/bfcache e gestione noindex; nessun retry/API nuova.
- [x] **GREEN:** rieseguire i tre test. Routing/deep-link/404: rileggere la copertura sopra; aggiungere un caso in `entry.test.js` solo se la modifica introduce una transizione non coperta (loading → 404/error o risposta dopo disposal), senza creare una nuova suite router.
- [x] Verifica finale: `npm test`, `npm run build`, `git diff --check`. Registrare nel nuovo QA SHA, comandi/esiti effettivi, compatibilità preview e gate `UNVERIFIED`; nessuna prova HTTP/browser non eseguita va marcata PASS. `npm run build` esegue già `content:build` e deve continuare a generare 0 progetti pubblicati.

**Acceptance:** indice/dettaglio non restano bianchi durante il fetch; loading/error/empty offrono percorsi locali anche se il chrome fallisce; dati stale non compaiono negli stati; 404 e errore restano distinguibili; suite/build verdi e bozze escluse dagli artefatti normali. La review del design e la QA manuale completa R5 restano aperte.
