# Pagina contatti a cartiglio — design breve

Stato: approvato da Davide il 02/12/2026, con il testo sotto il titolo scritto da lui.

## Perché

Oggi la voce del menu "About" porta a `/about`, la pagina generica del template. Ha lo stile della parte software e i link a pagine che lì non c'entrano. Chi arriva a scrivere ha appena visto le foto: un altro fotografo o un possibile cliente che vuole proporre una collaborazione. La pagina deve accoglierlo con lo stesso aspetto del sito e riportarlo dove era.

## Obiettivi

- Una pagina `/contatti` con lo stile della carta della fotografia. Il modulo è disegnato come il **cartiglio** di una carta: il riquadro a celle con titolo, numero di tavola e scala.
- Si apre dalla pagina principale, oggi `/fotografia`, dalla voce "Contatti" del menu.
- L'unico collegamento della pagina è **"Torna"**:
  - se si è arrivati da una pagina del sito, riporta esattamente lì, allo stesso punto della pagina;
  - se si è aperto il link direttamente, porta alla pagina principale.
- Testi caldi, nel tono della cartolina, dentro la forma del cartiglio.
- `/about` rimanda a `/contatti`, così i vecchi link non si rompono.

## Non obiettivi

- Nessun campo nuovo: il modulo resta Nome, Email, Oggetto, Messaggio. Davide ha scartato "Scrivo come".
- Nessuna modifica all'invio. Restano il Worker `/api/contact`, l'anti-spam Turnstile, la notifica ntfy e i Messaggi in dashboard.
- La variante a circuito della parte software non si fa ora. Arriverà con la parte software; nel cartiglio cambieranno solo le parole ("Schema" al posto di "Carta").

## Da evitare

- Link verso altre pagine (Software, Fotografia, home) dentro la pagina contatti.
- Un cartiglio che sul telefono diventa una griglia schiacciata: sotto i 40rem le celle vanno in colonna.
- Rompere i testi modificabili dalla dashboard: il titolo, il testo e il messaggio di invio riuscito oggi si cambiano da lì (`about.heading`, `about.body`, `about.form.successMessage`) e devono continuare a funzionare.

## Approcci considerati

Le tre proposte sono nell'artifact "Contatti davidetarsi.com".

- **A — Cartiglio.** Scelto da Davide. È l'unico elemento che esiste sia nelle carte sia negli schemi elettrici, quindi regge anche per la futura parte software.
- **B — Cartolina.** Più calda, ma regge poco sullo sfondo a circuito. Di questa proposta si tiene solo il tono dei testi.
- **C — Foglio sopra la pagina.** Riporta naturalmente dove si era, ma non ha un indirizzo da condividere. La sua qualità principale, tornare esattamente lì, viene ottenuta in A con "Torna".

## Testi (approvati)

| Dove | Testo |
|---|---|
| Intestazione del cartiglio | `Carta n. 02 · Scala 1:1` |
| Titolo | Scrivimi |
| Testo sotto il titolo | Hai un'idea da propormi? Che sia un progetto, una collaborazione o una birra, ti risponderò il prima possibile (soprattutto se è per una birra). |
| Etichette | Il tuo nome · La tua email · Di cosa si tratta · Il tuo messaggio |
| Pulsante | Spedisci → |
| Invio riuscito | Messaggio arrivato, grazie. Ti rispondo presto. |
| Collegamento | ← Torna alla carta |

I testi degli errori restano quelli di oggi.

## Scelte lasciate a chi costruisce (segnate come mie)

- **Dove sta la pagina:** nel sito, in `custom/pages/`, come `/fotografia`. Non nel template.
- **Il modulo:** si riusa `createContactForm` del template, rivestito con il CSS del cartiglio. Se il componente non si lascia vestire senza modifiche al template, la correzione va al template in una PR a parte.
- **Il "Torna":**
  - usa `history.back()` quando la pagina precedente è dello stesso sito, così il browser rimette anche il punto della pagina;
  - altrimenti è un link normale alla pagina principale.
  - La pagina principale è un solo valore nel codice, perché domani potrebbe essere la parte software.
- **Il rimando da `/about`:** in `public/_redirects` (302), perché `about.html` è un file statico servito prima del Worker. `/contatti` entra nella sitemap. `/about` ci resta, perché la lista base la scrive il template (`src/build/sitemapPaths.js`, come `/`): si toglie con una PR al template, insieme a `/`.
- **Lo sfondo:** lo stesso fondo della carta, una porzione semplice, senza caricare tutta la geografia dell'atlante.

## Verifica

- Test della pagina e del "Torna" in entrambi i casi: arrivo dal sito e link aperto direttamente.
- `npm run ci:build` verde.
- `qa:browser` con `/contatti` aggiunto, a 320, 390 e 1440 px.
- Davide la prova su Safari, su Mac e su telefono.

## Ritocco dell'08/12/2026 (anteprima approvata da Davide)

- Fondo: il mare della carta, con griglia, qualche profondità e isole libere (`contact-sea.js`, un disegno per il computer e uno per il telefono).
- Il modulo sta su un solo foglio strappato, color crema a righe, con un pezzo di nastro, dritto. Non ci sono più il bordo nero e le celle da tabella.
- "Torna alla carta" è un semplice collegamento sul mare. Titolo, testi, campi e pulsante non cambiano.
- Dopo l'invio i campi lasciano il posto al messaggio scritto a mano, in due righe (prima frase, poi il resto). Il testo letto ad alta voce resta quello dell'avviso del modulo, e il cursore torna sul titolo.
