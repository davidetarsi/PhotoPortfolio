# F2.4 — Report implementazione

## Esito

Implementati i tre task del piano. L’apertura da stampa mappa e catalogo usa URL canonico `/${slug}` e un dialogo nativo unico; history conserva i campi estranei, Next sostituisce l’entry corrente, Back/Forward chiude e riapre l’album. Il viewer foto è montato dentro lo stesso dialogo e fuori dal wrapper `inert` della griglia.

## Verifiche

- Focused history/navigation/PhotoAtlas: 3 file, 27 test pass; dopo l’ultimo caso edge di stato primitivo, rerun dedicato `album-history.test.js`: 8 test pass.
- `git diff --check`: pass.
- `npm test`: 129 file, 1045 test pass, 3 skip.
- `npm run build`: prebuild contenuti pass; geometria atlas deterministica (200647 byte); build Vite pass.
- Chrome reale via Playwright (`channel: chrome`) con 8 album sintetici e geometria atlas del repository: `/fotografia` ai viewport 1440×900, 390×844, 844×390, 639×844 e 640×844; `/qa-gallery` standalone e reload.
- Browser: mappa e catalogo aprono l’album; top-layer verifica `:modal`, un solo dialogo aperto e viewer contenuto; Escape foto restituisce focus alla miniatura non inert; Escape album restituisce focus alla stampa dopo la chiusura native stabilizzata; Back/Forward; click Meta nativo; griglia 1 colonna a 390 e 2 a 640.

## Artefatti QA

Cartella ignorata `.superpowers/qa/photography-f2-4/`: `browser-report.json`, `run-browser.mjs` e screenshot `atlas-1440x900.png`, `atlas-390x844.png`, `atlas-844x390.png`, `atlas-639x844.png`, `atlas-640x844.png`, `album-after-photo-escape-1440x900.png`, `standalone-390x844.png`. L’ultimo screenshot mostra l’album dopo Escape della foto, non il viewer aperto.

Le quantità di stampe mappa sono soltanto snapshot diagnostici: il posizionamento è asincrono e collision-aware, quindi il conteggio a 390px è variato tra una e due stampe a seconda del momento della cattura. Nessun numero è assunto come soglia o asserzione; il catalogo continua a offrire l’apertura diretta. La mappa è priva di stampe nel viewport landscape/639/640 catturato, senza bloccare il catalogo.

## Limiti non chiusi

Nessun accesso a bucket privati, protezioni configurate, migrazioni messaggi, staging o dati personali. QA manuale su device, VoiceOver, zoom 200% e accettazione estetica resta separata. Nessun push, merge, deploy, Cloudflare o R2.
