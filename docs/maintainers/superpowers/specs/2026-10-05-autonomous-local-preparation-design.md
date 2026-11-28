# Preparazione autonoma locale A0–A4

Stato: perimetro concordato con Davide il 2026-10-05. L'utente ha approvato la preparazione SEO separata dall'attivazione e autorizzato scrittura dei piani ed esecuzione sequenziale Luna 6 → review del coordinatore.

## Scopo

Recuperare il lavoro locale R4/R5-S, rendere ripetibili le verifiche browser, correggere problemi responsive/accessibilità verificati, preparare meccanismi SEO configurabili e consegnare QA locale sul commit candidato. Software resta primaria; `/about` include i contatti e `/fotografia` resta invariata fino alla decisione esplicita.

## Architettura e confini

- React + Vite multipagina, JavaScript ESM, Node >=22.12.0. Nessun nuovo framework applicativo.
- Primitive e token in `custom/`; nessun redesign della galleria o nuova composizione/artwork/font finale.
- Coda A0 → A1 → A2 → A3 → A4. Un solo Luna 6 implementatore; review del coordinatore e checkpoint locali per piano. L'autorizzazione vale per l'intera coda, comprese correzioni tecniche coerenti.
- Sorgente avanzata residua: `/private/tmp/photoportfolio-m3-YOnwQjJ7`. Base Git: `b86bbd2c86fa7be745f75e261d853978d9b8d344`. La directory residua non contiene `.git` e alcuni file tracciati mancano: ricostruire dalla base, sovrapporre solo file presenti, preservare una copia dei residui e non dedurre cancellazioni dalle assenze.
- Checkout esecutivo gestito: `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`. Il checkout principale `PhotoPortfolio/staging` contiene modifiche dell'utente e resta protetto.
- Bozze e fixture solo in `docs/drafts/`, test e server di preview. `content/projects/` resta vuota e la build standard produce zero progetti.
- SEO attivabile con `PUBLIC_SITE_ORIGIN`; assenza dell'origine omette canonical/og:url assoluti e rende sitemap indisponibile in modo esplicito. Nessun hostname di esempio viene usato come default. Solo fixture usano `https://portfolio.example`.
- Origine configurata: HTTPS, host pubblico, nessuna credenziale/path/query/fragment, niente localhost/IP o hostname di preview workers.dev/pages.dev. Non si deduce un dominio dalla request.
- Sitemap: statiche pubbliche, progetti M5 e album validati; nessuna rotta admin/API/generated/preview. Input assente/invalido o storage indisponibile produce errore non cacheabile, non XML apparentemente completo.
- Nessun push, merge, deploy, secret o modifica Cloudflare, invio form reale, migrazione/cancellazione dati. L'esecuzione locale e le dipendenze di sviluppo necessarie ai test sono in scope.

## Evidenze richieste

Percorsi locali `/`, `/fotografia`, `/software`, dettaglio bozza, `/about` e galleria esistente con fixture autorizzate/isolate. Matrice 320, 390, 768, 1024, 1440 CSS px, larghezza intermedia e landscape 844×390; stati zero/uno/quattro/più record, titolo lungo, cover rotta, loading/errore. Controllare overflow, focus/tastiera, heading/nomi, contrasto e reduced-motion. Zoom reale, VoiceOver e telefono reale restano separati se non eseguiti.

Report con SHA, comandi/esiti, screenshot pertinenti, test skipped, limiti e owner. Le misure locali non certificano prestazioni di produzione con immagini reali. Audit npm richiede un risultato corrente riuscito; rete indisponibile significa UNVERIFIED. Preflight della configurazione reale incompleta resta un gate aperto.

## Decisioni ancora aperte

Design/artwork/font/teaser/shell finale; contenuti/immagini/About approvati; origine canonica; `/fotografia` o `/photography`; dominio foto facoltativo; QA manuale e release. I quattro gate live restano **bucket privati reali, protezioni configurate, eventuale migrazione messaggi, verifica completa in staging**; non chiuderli in autonomia.
