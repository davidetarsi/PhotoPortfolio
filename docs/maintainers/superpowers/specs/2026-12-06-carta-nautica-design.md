# Carta nautica segnata e anteprima di condivisione — design

Stato: direzione visiva approvata da Davide il 06/12/2026 sulle bozze
https://claude.ai/artifact/GrptyyeL6UVchX4vYBidaL (versione 3 per la pagina, versione 10 per
l'anteprima, senza le quote di profondità della versione 11).

## Perché

Un amico di Davide ha aperto `/fotografia` e non ha capito perché sotto ci fosse una mappa.
Chi arriva deve riconoscere subito una **carta nautica segnata a mano**, e capire che i segni
appiccicati sopra sono gli album. In più, quando si condivide il link (WhatsApp, Telegram),
l'anteprima mostra ancora la vecchia foto principale (`sport/4x5-crop-7302.webp`): verticale,
WebP, sull'indirizzo provvisorio `r2.dev`, e scollegata dal sito di oggi.

## Obiettivi

### Pagina `/fotografia` (tavola A delle bozze)

1. **Album come ritagli di carta.** Ogni post-it diventa un pezzo di carta strappato a mano:
   bordo irregolare (stesso strappo per lo stesso album a ogni visita), leggermente storto,
   fermato in alto da una striscia di nastro di carta. Il titolo è scritto "a penna" (font
   corsivo a mano), la descrizione sotto in piccolo. La copertina resta intera come oggi.
2. **Cartiglio col nastro.** Il riquadro col nome tiene le scritte di oggi (occhiello, nome,
   bio) e il nastro che ha già, ma diventa un foglio di carta: bordi strappati **più leggeri**
   di quelli degli album.
3. **Rotta a matita rossa** (dalla tavola B). Una linea rossa tratteggiata unisce gli album in
   evidenza nell'ordine in cui compaiono, con il punto di ogni album cerchiato a mano e
   numerato (1, 2, …). Con un solo album: solo il cerchio, senza linea.
4. **Rosa dei venti = menu.** Il pulsante menu in basso a destra diventa una rosa dei venti
   vera (stella a otto punte, corona graduata, N), **più grande** di oggi, con la scritta
   "Menu". Dalla rosa partono le linee di rotta (rombi) che attraversano la carta, sottili.
5. **Simboli da carta nautica**, a coordinate vere e in punti sensati della carta reale
   (costa marchigiana, isole croate): un faro con il fascio magenta, un ancoraggio, qualche
   scoglio, un relitto, una scala in miglia nautiche sotto il cartiglio.
6. **Profondità scritte in mare**: numeri piccoli in corsivo sparsi nel mare, coerenti con la
   batimetria vera (un punto nella fascia 50–100 m porta un numero tra 50 e 100).
7. Restano: coste, fasce di profondità, isobate e le loro etichette, griglia con latitudini e
   longitudini, "Tutte le serie ↓" in basso a sinistra, il catalogo sotto la carta, il menu a
   carta già fatto (si apre dalla nuova rosa).

### Anteprima di condivisione (anteprima 4)

8. Un'immagine **JPEG 1200 × 630** fatta dalla **carta vera del sito**, inquadrata come lo
   schermo grande: costa italiana a sinistra, isole croate in alto a destra.
9. Contiene: il cartiglio col nastro a sinistra (occhiello, nome, bio, `davidetarsi.com` in
   rosso), una **grande rosa dei venti** a destra, la **rotta rossa con una sola curva
   morbida** che parte in mare vicino alla costa sotto il cartiglio e arriva sopra le isole,
   a sinistra della N (misure approvate, in pixel dell'immagine: parte da (565, 455),
   controlli (745, 440) e (605, 50), arriva a (895, 34); un punto rosso a ogni estremo).
10. Non contiene: album, link, menu, "Tutte le serie", **quote di profondità** (Davide le ha
    tolte: in miniatura non si leggono).
11. Diventa l'`og:image` di `/fotografia` e `/contatti`. Le pagine album restano con la loro
    copertina (già fatto dal Worker).

## Non obiettivi

- La **carta notturna blu** (tavola D) non va sulla fotografia: è riservata alla futura parte
  software a circuiti.
- Nessuna legenda, nessun bordo graduato a scacchi.
- Nessun cambio a dati, dashboard, API, Worker, catalogo e pagine album.
- La posizione degli album sulla carta resta quella dell'impaginazione di oggi
  (`album-layout.js`): gli album non vengono messi su luoghi geografici.

## Da evitare

- Ritagli "appiccicati a caso": rotazioni piccole (entro ±3°) e strappo discreto.
- Testo tagliato dallo strappo: il bordo irregolare sta nel margine del foglio, mai sopra
  foto o scritte.
- Rotta, simboli e numeri sopra foto, cartiglio, rosa, "Tutte le serie" o dentro le aree
  riservate che il layout già conosce.
- Peggiorare il telefono: tutto deve funzionare a 360 px di larghezza e con zoom 200%.
- Animazioni nuove per chi ha chiesto meno movimento.
- Rompere l'accessibilità di oggi: il menu resta un `button` con nome "Menu", gli album
  restano link con l'etichetta di oggi, i decori sono `aria-hidden`.

## Vincoli

- Sito fork del template: il codice della carta sta in `custom/photography/`. Le modifiche
  generiche al template vanno prima nel template (PR su `main` di PhotoPortfolioTemplate),
  poi si sincronizzano nel sito. Le PR del sito puntano a `staging`.
- CSP del sito: `font-src 'self'`, `style-src 'self'`, `img-src 'self' data: R2`. Nessun font
  o immagine esterna a runtime: il font a mano va impacchettato (`@fontsource`).
- La build di Cloudflare non ha un browser. La generazione dell'anteprima non può dipendere
  da Chromium durante `npm run ci:build`.
- `prebuild` lancia già `atlas:check` per la geometria: stesso schema per l'anteprima.

## Approcci considerati

**Per l'aspetto della carta** (scelta di Davide sulle bozze): A ritagli col nastro, B foto
puntate con rotta rossa, C francobolli con richiamo, D carta notturna piegata. Scelta: **A
con la rotta di B**, cartiglio come foglio col nastro. D tenuta per il software.

**Per l'anteprima**: solo cartiglio, una foto, fila di foto, cartiglio + rosa. Scelta: **4,
cartiglio e rosa**, sulla carta vera invece che su una carta disegnata a parte.

**Per generare l'anteprima** (scelta tecnica mia, da confermare con Davide):

1. *A ogni build su Cloudflare, con un browser.* Scartata: la build non ha Chromium;
   scaricarlo a ogni build è lento e fragile.
2. *A ogni build, disegnando l'SVG e rasterizzandolo in Node.* Scartata: i font del sito sono
   solo WOFF2 (Fraunces variabile), che i rasterizzatori Node non leggono senza conversioni
   delicate; il risultato non sarebbe identico alla pagina.
3. **Scelta: generata da un comando (`npm run og:build`) con Playwright, a partire dalla carta
   vera renderizzata dai componenti del sito, e salvata nel repository** con una firma dei
   suoi ingressi. Un controllo nella build (`og:check`, in `prebuild` accanto ad
   `atlas:check`) ferma la build se carta, testi o generatore sono cambiati senza rigenerare
   l'immagine. Siccome l'anteprima non dipende più dagli album, cambia solo quando cambia la
   carta: il controllo garantisce che resti sempre fedele al sito.

**Per i simboli e le profondità** (scelta mia): posizioni in un file di configurazione in
coordinate geografiche, proiettate con la stessa proiezione della carta; numeri di
profondità ricavati dalla batimetria già usata per le isobate, generati insieme alla
geometria (`atlas:build`), così sono veri e il controllo `atlas:check` li copre.

## Come funziona (decisioni prese)

- **Strappo**: funzione deterministica `tornEdge(seed, amp)` sul modello di
  `menu/paper-fold.js` (già usata per il menu con il seme 48271). Seme dallo slug
  dell'album; ampiezza piena per gli album, ridotta (circa 0,4) per il cartiglio.
- **Rotta**: disegnata in un livello SVG sopra la carta, dai rettangoli che
  `AlbumComposition` già comunica con `onPlacementChange`; il punto di ogni album sta sotto il
  bordo inferiore del ritaglio, in mare libero se possibile. Si ridisegna quando cambia
  l'impaginazione (resize, font).
- **Linee della rosa**: centrate sul centro del pulsante menu (rettangolo riservato
  `compass`, già misurato da `useReservedRects`).
- **Immagine dell'anteprima**: componente dedicato che rende `AtlasArtwork` con la geometria
  vera nel riquadro 1200 × 630, più cartiglio, rosa e rotta; una pagina interna servita solo
  dal generatore (mai pubblicata). File di uscita `public/og/carta-nautica.jpg` (qualità ~82,
  sotto i 300 KB) e `public/og/carta-nautica.json` con la firma degli ingressi.
- **`og:image`**: estensione generica del template: una pagina singola di
  `custom/pages.config.js` può dichiarare `image` (percorso del sito o URL https); la build la
  rende assoluta con `PUBLIC_SITE_ORIGIN` come già fa per le pagine dei progetti. Nel sito:
  `image: '/og/carta-nautica.jpg'` su `/fotografia` e `/contatti`, e i due HTML smettono di
  usare `{{SITE_IMAGE}}`.

## Lasciato a chi costruisce

- Tavolozza esatta, spessori e dimensioni, partendo dai colori di oggi del tema
  `photography` e dalle bozze; contrasto di testi e link almeno AA.
- Quale font a mano (dalle bozze: Caveat), purché `@fontsource` con licenza libera.
- Punti precisi di faro, ancoraggio, scogli e relitto sulla carta vera. Il faro senza sigla
  inventata se non si conosce quella reale: meglio un'etichetta generica che un dato falso.
- Dimensione della rosa sul telefono (più grande di oggi, senza coprire gli album).
- Densità dei numeri di profondità (leggibile, mai fitta).
