# Ripresa V1 — verifica WebKit headless

Esecuzione del 2026-10-10, con autorizzazione di Davide del 2026-10-09. La prova usa Playwright WebKit headless e **non** Safari macOS/iOS.

## Esito

Il difetto della carta azzurra senza costa è stato riprodotto con WebKit Playwright 26.6 (build 2359) sul build locale e corretto. La causa era la validazione con uguaglianza esatta di valori floating point derivati dal frame geografico: il JSON generato sul build Node veniva ricalcolato da WebKit con minime differenze, quindi la geometria era rifiutata e la carta restava nel fallback senza SVG.

Nel frame effettivo, WebKit ricalcolava `height` come `1103.231881162746` rispetto al valore serializzato `1103.2318811627479` (delta `-1.8189894035458565e-12`) e `northMercator` con delta `-1.1102230246251565e-16`. `westRad` e `scale` coincidevano. Prima del fix il documento non aveva errori JavaScript o di rete; l’area mappa mostrava il fallback “La carta non è disponibile temporaneamente.” e nessun SVG.

La validazione ora usa un’unica funzione condivisa. Per confrontare i valori derivati usa la tolleranza `Number.EPSILON × max(1, |actual|, |expected|) × 16`: è una soglia scalata alla magnitudine, non un numero fisso di ULP. Bounds, larghezza, tipi e scarti significativi restano rifiutati. Nessuna geometria è stata rigenerata e nessuna scelta grafica è stata cambiata.

## Runtime e preview

- Runtime installato esclusivamente con `node node_modules/playwright/cli.js install webkit`; Playwright WebKit `26.6`, build `2359`, cache `webkit-2359`. Nessun aggiornamento npm, altro browser o dipendenza di sistema.
- `webkit.launch({ headless: true })` riuscito; il runtime ha restituito versione `26.6`.
- Il preview atteso su `127.0.0.1:54279` non era attivo (`curl` fallito anche fuori dal sandbox). Ho avviato temporaneamente Vite Preview sulla stessa porta usando il `dist` presente; dopo il test ho fermato quel processo e verificato che la porta non fosse più in ascolto.
- Build eseguito dopo il fix con `npm run build`: content build completata (`0` progetti locali), controllo atlas deterministico (`200647` byte), build Vite riuscita.

## Riproduzione e test

Prima del fix, screenshot viewport a 390×844: [`diagnostic-390.png`](/private/tmp/v1-webkit-resumption/diagnostic-390.png). Mostra lo sfondo azzurro senza costa; la diagnostica DOM rileva fallback, `svgCount: 0`, geometria caricata con HTTP 200 e nessun errore JS/console/request.

La regressione `PhotoAtlas` è stata eseguita prima del fix e falliva (RED) con `TypeError: frame is invalid` da `validateFrame` chiamata da `fitAtlasViewport`. Dopo il fix, i test mirati hanno esito **5 file, 37 test passati**. Il test verifica l’accettazione dei lievi arrotondamenti; un test di `projection` verifica il rifiuto di alterazioni significative a `height`, `westRad`, `northMercator` e `scale`.

La full suite `npm test` è passata: **136 file passati; 1073 test passati, 3 skipped**.

## Matrice WebKit

Usate le fixture sintetiche esistenti con otto album. Cold load a 390×844 e 1440×900; nella stessa pagina desktop, resize 1440→390→1440 e reload a 1440×900. A ogni fase ho atteso stage/SVG e path mappa presenti e quattro frame consecutivi con geometria stabile.

| Caso | Stage e SVG | Scala CTM | Costa | Isobate / bande | Risultato visivo |
| --- | --- | ---: | --- | ---: | --- |
| Cold load 390×844 | 390×844, origine 0,0 | 0,650000 | 1 path, `d` 11.917 caratteri, visibile | 4 / 4 | costa, terra e batimetria dipinte |
| Cold load 1440×900 | 1440×900, origine 0,0 | 1,631570 | stessi path e stroke | 4 / 4 | carta visibile |
| Resize 1440→390 | 390×844, aggiornato senza reload | 0,650000 | visibile | 4 / 4 | carta visibile |
| Ritorno 390→1440 | 1440×900, aggiornato senza reload | 1,631570 | visibile | 4 / 4 | carta visibile |
| Reload 1440×900 | 1440×900, origine 0,0 | 1,631570 | visibile | 4 / 4 | carta visibile |

Il transform mantiene il focus di mappa previsto: a 390 `translate(-221.0000000000001 135.66455107213233) scale(0.65)`; a 1440 `translate(-324.20477659316134 -268.7327968231407) scale(1.6315699634268142)`. La costa usa stroke `rgb(169, 148, 103)`, `1.5px`, `visibility: visible`; le bande hanno fill `rgba(155, 194, 199, 0.38)`. Le otto card fixture sono presenti.

Risultati di tutte le fasi: nessun fallback, errore pagina, errore console o richiesta fallita. La sola origine esterna richiesta (`fonts.googleapis.com`) è stata intercettata e soddisfatta con CSS vuoto; API, geometry e immagini sono rimaste locali o fixture. Nessuna richiesta a un’API remota.

Screenshot viewport (PNG temporanei in `/private/tmp/v1-webkit-resumption/`):

- RED: `diagnostic-390.png`
- GREEN: `webkit-cold-390x844.png`, `webkit-cold-1440x900.png`
- Resize e reload: `webkit-resize-390x844.png`, `webkit-return-1440x900.png`, `webkit-reload-1440x900.png`

## Limite residuo

Il risultato è **PASS per Playwright WebKit headless 26.6** sui casi descritti. Non prova Safari macOS/iOS: la conferma nella Safari reale e su dispositivi resta un gate umano separato. La baseline Chromium storica `c91f03d` non è stata rieseguita.

Commit locale: indicato nella risposta di chiusura V1.

## Review finale Codex — 2026-10-10

Codice fix `342ef9a`, precisazione della formula `5847c3e`. Diff e screenshot RED/GREEN controllati: la stessa scena sintetica mostra prima il fondo vuoto e poi costa/isobate; nessuna modifica a focus, zoom, asset geografici, CSS o dipendenze npm. La validazione dello schema e i campi finiti restano vincolanti; solo i derivati accettano il margine numerico.

- Test indipendenti `projection` e `PhotoAtlas`: 2 file, **29 PASS**, exit 0.
- WebKit indipendente sul build, fixture otto album, 390×844 e 1440×900: exit 0; stage/SVG pari al viewport, 1 path costa, 4 isobate e 4 bande, nessun fallback o errore pagina. Screenshot `/private/tmp/webkit-root-review/webkit-390.png` e `webkit-1440.png`, verificato visivamente il mobile. Server temporaneo chiuso dopo i controlli.
- Chrome indipendente sul sorgente aggiornato: `QA_BROWSER_CHANNEL=chrome node scripts/qa/public-pages-browser.js --strict-a11y --only photography-390x844-eight photography-1440x900-eight --out /private/tmp/webkit-fix-chrome-review`: exit 0, 2 pagine PASS, 0 errori e violazioni axe.
- La suite completa dell'implementatore sul fix è 136 file/1073 PASS/3 skipped e build PASS; dopo la precisazione del nome/commento del fattore, comportamento invariato, 8 test proiezione PASS.

Verdetto: **fix e regressione approvati**, V1 verificata nel motore WebKit disponibile. Questo non chiude H4/Safari reale, gli altri gate umani o la readiness della release; footer e bonifica delle dipendenze rimangono follow-up distinti. Nessun push, deploy, invio form o modifica Cloudflare.
