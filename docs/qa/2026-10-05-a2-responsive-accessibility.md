# A2 — QA responsive e accessibilità locale

Esito: **PASS locale** sul commit candidato A2. Verifica eseguita il 2026-10-05 con Chrome headless, context effimero e senza profilo personale. `content/projects/` resta vuota.

## Matrice browser

`QA_BROWSER_CHANNEL=chrome npm run qa:browser -- --matrix --strict-a11y` — **69/69 casi, PASS**; zero overflow orizzontali, errori QA o violazioni axe (critical, serious, moderate e minor). Tutti i casi hanno completato smoke, primo focus da tastiera visibile e nel viewport, target primari ≥44×44 CSS px e controlli computed-style con `prefers-reduced-motion: reduce`. I casi di cover guasta verificano anche il fallback visibile; gli errori API verificano testo di recupero e assenza di contenuto stale.

Le prime 49 prove sono ogni combinazione di queste sette route e sette viewport:

| Route | Viewport CSS |
| --- | --- |
| `/`, `/fotografia`, `/software`, `/software/packlog`, `/software/photo-portfolio-template`, `/about`, `/qa-gallery` | 320×740, 390×844, 768×1024, 1024×768, 1440×900, 900×900, 844×390 landscape |

Altri 20 casi mirati, con fixture isolate e slug distinti:

| Route e viewport | Scenario |
| --- | --- |
| `/software`, 390×844 | 0, 1, 4 e 8 progetti |
| `/`, 390×844 | 0 progetti |
| `/`, 320×740 | 4 progetti |
| `/software/packlog`, 320×740 | titolo lungo |
| `/software/packlog`, 390×844 | cover 404 e cover con errore di rete |
| `/software`, 390×844 | API lenta (stato loading osservato prima del rilascio) e API 503 (errore leggibile, nessun dato stale) |
| `/fotografia`, 390×844 | 0, 1, 4 e 8 album |
| `/fotografia`, 320×740 | titolo album lungo |
| `/fotografia`, 390×844 | cover assente e cover con errore di rete, entrambi con fallback visibile |
| `/fotografia`, 390×844 | API lenta (loading osservato prima del rilascio) e API 503 (errore leggibile, nessun dato stale) |

Report JSON e 69 screenshot: `.superpowers/qa/browser/matrix-report.json` e `.superpowers/qa/browser/`. La smoke preesistente resta disponibile: `QA_BROWSER_CHANNEL=chrome npm run qa:browser` — **14/14 PASS**.

## Correzioni A2

- I contenitori `#site-footer` delle shell Home, About, album, Fotografia e Software sono diventati slot neutri; il renderer mantiene l’unico landmark `contentinfo`. La banner della preview usa `div[role=status]` invece di `aside[role=status]`.
- Il submit del form contatti ha altezza minima di 44px. I link di recupero dell’indice Software hanno il colore del tema e non il blu predefinito a contrasto insufficiente.
- Fotografia annuncia uno stato di caricamento finché terminano le API, senza lasciare vuota la pagina.
- Il gate classifica richieste e messaggi di errore solo tramite URL esatti attesi. Le immagini/API intenzionalmente guaste restano visibili nel JSON; i relativi fallback devono apparire nel DOM. Le richieste slow sono rilasciate anche in `finally`.

Baseline A1 riprodotta: 3 regole axe moderate relative ai landmark footer e la regola minor `aria-allowed-role` della preview; inoltre la matrice ha riprodotto il contrasto insufficiente dei link nel recupero errore Software e un target Invia sotto 44px. Dopo i fix axe non segnala violazioni in nessuno dei 69 casi.

## Verifiche e limiti

- `npm test` — **108 file passati; 904 pass, 3 skipped**.
- `npm run build` — PASS; `content:build` ha prodotto **0 progetti**.
- Navigazione Software indice → dettaglio → reload → ritorno, selezione Home con Enter e Space, focus tastiera, motion ridotto e target principali verificati nel browser.
- Zoom reale, VoiceOver/screen reader, telefono fisico e audit manuale del contrasto restano **UNVERIFIED**. I controlli automatici non costituiscono certificazione WCAG. Il CSS dei font Google è stato sostituito da una risposta vuota controllata: rendering con i font finali e accettazione estetica restano da verificare. Nessun form è stato inviato e nessuna verifica live è stata eseguita.
