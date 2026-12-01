# Cuori privati sulle foto

Data: 01/12/2026. Stato: approvato da Davide il 01/12/2026.
Riguarda due repository: `PhotoPortfolioTemplate` (visualizzatore, worker, dashboard) e `PhotoPortfolio` (accensione sul sito).

## Perché

Davide vuole che chi guarda le foto possa reagire con un cuore, come su Instagram, e vuole sapere quali foto piacciono di più. I numeri servono a lui, non ai visitatori: nessun contatore pubblico. Per le visite in generale userà Cloudflare Web Analytics, che è un lavoro separato.

## Obiettivi

- Nella vista ingrandita di una foto c'è un pulsante cuore. Un tocco mette il cuore, un secondo tocco lo toglie.
- Il browser ricorda le foto a cui ha messo il cuore, così il pulsante resta pieno quando torna.
- Per ogni foto si salvano solo due dati: quanti cuori ha e quando è arrivato l'ultimo. Non c'è una lista di eventi.
- Nella dashboard una nuova schermata "Cuori" mostra le foto che hanno almeno un cuore: miniatura, album, numero di cuori e data dell'ultimo, dalla più amata alla meno amata.
- La funzione è nel template ma spenta di base. Il sito di Davide la accende con la configurazione.

## Non obiettivi

- Contatori visibili ai visitatori.
- Statistiche nel tempo (grafici, cuori per giorno).
- Cuori sulle miniature della griglia o sui post-it: solo nella vista ingrandita.
- Numeri a prova di imbroglio. Chi cancella i dati del browser può rimettere il cuore. I numeri sono privati e indicativi, quindi basta un limite di richieste per indirizzo IP.

## Cosa non deve succedere

- Perdere un cuore quando due persone toccano la stessa foto nello stesso momento.
- Un contatore sotto zero.
- Qualcuno che riempie il bucket con chiavi inventate: si accettano solo album pubblicati e foto presenti nel loro manifest.
- Un sito creato dal template che mostra il cuore senza averlo acceso, o che lo mostra con il worker non configurato.
- Il visualizzatore che si blocca o rallenta se la richiesta del cuore fallisce.

## Approcci considerati

1. **Un file JSON per album nel bucket privato, scritto con scrittura condizionata (scelto da Davide il 01/12/2026).** Il worker legge il file, aggiorna la foto e lo riscrive solo se nel frattempo nessuno l'ha cambiato: R2 `put` con `onlyIf: { etagMatches }`, oppure `etagDoesNotMatch: '*'` se il file non esiste ancora. Se la scrittura fallisce, rilegge e riprova. Non serve nessun servizio nuovo. Con migliaia di cuori al minuto sullo stesso album i tentativi si accumulerebbero, ma per un portfolio non succede.
2. **D1 (database Cloudflare).** Ha un `INSERT … ON CONFLICT DO UPDATE` atomico e regge qualsiasi traffico, ma è un servizio in più da creare e configurare per ogni ambiente. Scartato: troppo per questi numeri.
3. **Durable Objects o Analytics Engine.** Pensati per traffico alto o per raccogliere eventi. Scartati.

## Come funziona

### Dati

- Chiave: `PRIVATE_BUCKET`, `_hearts/<slug-album>.json`.
- Contenuto: `{ "<nome-foto>": { "count": 3, "lastLikedAt": 1764590000000 } }`. `lastLikedAt` è in millisecondi e cambia solo quando un cuore viene messo, non quando viene tolto.
- Se `count` arriva a 0, la foto viene tolta dal file.

### Worker

- `POST /api/hearts` con corpo `{ "album": "<slug>", "photo": "<nome>", "action": "add" | "remove" }`, letto con il limite di dimensione già usato per i contatti (`readBoundedBody`).
- Controlli, in ordine:
  1. metodo;
  2. il limitatore `HEARTS_RATE_LIMITER` esiste. Se manca, risponde `404`, perché la funzione è spenta: così il template senza configurazione non espone niente;
  3. limite per IP;
  4. forma del corpo;
  5. l'album è in `_data/albums.json` pubblicato e la foto è nel suo `manifest.json` pubblicato.
- Scrittura condizionata, al massimo 5 tentativi. Dopo il quinto risponde `503` e il browser non riprova.
- Risposta `{ "ok": true }`. Il numero non viene restituito, perché non è pubblico.
- `GET /api/admin/hearts` è dietro Cloudflare Access, come i messaggi. Legge tutti gli oggetti `_hearts/` e restituisce `{ hearts: [{ album, photo, count, lastLikedAt }] }`, ordinati per `count` decrescente e poi per `lastLikedAt` decrescente.

### Visualizzatore (template, `src/components/Lightbox.js`)

- Il pulsante compare solo se il visualizzatore riceve l'opzione `hearts`, che contiene lo slug dell'album e la funzione che invia la richiesta.
- Il cuore è un `<button aria-pressed>` con un'etichetta testuale da `texts.lightbox`. È vuoto o pieno, ed è vicino alla didascalia:

  ```
  ┌──────────────────────────────────┐
  │ ×                                │
  │ ‹            [ foto ]          › │
  │                                  │
  │       Nome foto · 3/12      ♡    │
  └──────────────────────────────────┘
  ```

- Lo stato è aggiornato subito, prima della risposta del worker. Le foto con il cuore stanno in `localStorage`, sotto una chiave per sito, nella forma `album/foto`. Ogni lettura e scrittura è protetta da try/catch: senza storage il cuore funziona lo stesso, ma non viene ricordato.
- Se la richiesta fallisce, il pulsante torna allo stato di prima senza messaggi d'errore.

### Accensione

- Template: spento. `wrangler.example.json` non ha il limitatore, e la configurazione pubblica non ha il flag.
- Sito di Davide:
  - un flag nella configurazione del sito accende il pulsante e la schermata della dashboard. Il nome esatto lo sceglie chi costruisce, seguendo `adminConfig.categories`;
  - `HEARTS_RATE_LIMITER` va in `wrangler.json`, sia in produzione sia in `env.staging`, con namespace nuovi (1003 e 1004) e un limite di 10 richieste al minuto (scelto da Davide).
- `CUSTOMIZING.md` del template spiega come accenderlo.

### Dashboard

- Nuova voce "Cuori" nel menu, presente solo con il flag acceso.
- Una riga per foto: miniatura, nome dell'album, numero di cuori e data dell'ultimo cuore, nel formato della lingua del sito.
- Le foto che non esistono più nell'album pubblicato non vengono mostrate. I loro dati restano nel file.
- Se non ci sono ancora cuori, la schermata dice "Ancora nessun cuore".

## Lasciato a chi costruisce

- Come far arrivare l'opzione `hearts` da `mountAlbumGallery` al visualizzatore e al ponte del sito (`AlbumGalleryBridge.jsx`).
- L'icona del cuore e i testi italiani e inglesi, con la parità dei testi verificata da `texts.parity.test.js`.
- Le prove QA nel browser del pulsante: area tattile di almeno 44px e funzionamento da tastiera.
