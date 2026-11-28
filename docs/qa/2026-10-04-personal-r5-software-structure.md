# QA R5 — Struttura runtime Software

Data: 2026-10-04
Branch: `codex/personal-r3-software`
Base verificata: `b86bbd2c86fa7be745f75e261d853978d9b8d344`
Stato: implementazione e review indipendente concluse il 2026-10-04; evidenze storiche da riconfermare sul checkpoint A0.

## Esito

- I fetcher rifiutano JSON runtime non conforme allo schema M5, slug duplicati/riservati e dettagli incoerenti; gli errori di schema restano distinti da HTTP 404.
- Indice e dettaglio mostrano uno stato `loading` annunciato prima delle richieste. Dati stale, case study e CTA esterne non sono esposti durante il caricamento.
- L'indice offre percorsi locali verso `/about` e `/fotografia` negli stati loading, empty ed error. Il dettaglio offre `/software` in loading/error/not-found.
- Restano preservati cleanup/pagehide, comportamento bfcache, deep link e noindex per URL non valide/404.
- La preview dei progetti continua a usare i fetcher validati; non sono state introdotte dipendenze o nuove rotte.

## Verifiche eseguite

| Comando | Esito |
| --- | --- |
| `npx vitest run custom/software/project-pages.test.js custom/software/project-schema.test.js custom/software/project-draft-preview.test.js` | PASS — 3 file, 93 test |
| `npx vitest run custom/software/SoftwareIndex.test.jsx custom/software/SoftwareProject.test.jsx custom/software/entry.test.js` | PASS — 3 file, 24 test |
| `npm test` | PASS — 105 file, 890 test passati, 2 skipped |
| `npm run build` | PASS — Vite build riuscita; `content:build` ha generato 0 progetti pubblici |
| `git diff --check` | PASS — nessun errore di whitespace |

I test entrypoint verificano loading prima della risoluzione sia dei dati sia del chrome, poi la sostituzione con contenuto pronto. Verificano anche che una risposta arrivata dopo `pagehide` non rimonti indice/dettaglio, non cambi `robots` e rilasci il chrome. I test DOM verificano inoltre che il loading prevalga su fixture stale.

## Review indipendente

Sol 6.1 non ha rilevato bug funzionali nella validazione M5, negli stati React o nella distinzione 404/error. Ha inizialmente segnalato l'assenza di test per risposte tardive dopo `pagehide`; aggiunti casi per indice e dettaglio, la verifica successiva ha chiuso il finding senza nuove osservazioni. `entry.test.js`: 12 test passati nella review.

## Limiti e gate aperti

- Test browser/manuali e verifica HTTP sulla preview: **UNVERIFIED**; non eseguiti in questo task.
- Nessun contenuto reale è stato promosso; repository e build standard restano senza progetti pubblicati.
- Stato editoriale dei progetti, immagini e CTA pubbliche: **UNVERIFIED**.
- Scelta canonicale del sito e `/fotografia` versus `/photography`: **UNVERIFIED**; sono mantenute le rotte correnti.
- QA visuale/design delle pagine e gate infrastrutturali R0/R6 restano fuori scope e aperti.
