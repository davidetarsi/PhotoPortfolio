# Carta del telefono fissa

Decisione di Davide, 25/12/2026. Ramo `feat/carta-telefono-fissa`, costruito sopra
`fix/isole-separate`.

## Perché

Sul telefono la composizione della carta (cartiglio, post-it, isole, rotta, rosa) cambiava da un
telefono all'altro, perché quasi tutto era calcolato in percentuale dello schermo o con misure
legate a `vw`. Davide vuole la composizione che ha approvato (screenshot 412×772, isole separate)
**identica su ogni telefono**, solo più grande o più piccola.

## Cosa si vede

- Sul telefono in verticale la carta è un **foglio fisso** di 412×772 px di riferimento.
- Il foglio si ingrandisce o rimpicciolisce tutto insieme, in proporzione:
  `unità = min(larghezza / 412, altezza / 772)`.
- Il foglio è centrato in orizzontale e parte dall'alto. Quello che avanza è **mare**: la carta
  (fondo, linee, profondità) continua a coprire tutto lo schermo.
- Telefono più lungo del foglio: avanza mare in basso; "Tutte le serie" e la rosa restano in fondo
  allo schermo.
- Telefono più tozzo: il foglio si stringe per starci tutto, avanza un filo di mare ai lati.
- "Tutte le serie" e la rosa stanno dentro la larghezza del foglio.

Fuori portata: computer, tablet, telefono in orizzontale e zoom al 200% restano come oggi.

## Come

- **Quando:** `sheetQuery = '(max-width: 600px) and (orientation: portrait)'` in
  `photography-layout.config.js`. È un sottoinsieme di `compactQuery`, quindi slot e numero di
  post-it del telefono restano quelli di oggi.
- **Il riquadro del foglio:** `sheetFrame(stage, on)` in `custom/photography/geo/sheet.js`
  restituisce `{ left, top, width, height, unit }`. Spento, restituisce lo stage intero con
  unità 1, così il computer non cambia.
- **Posizioni (JS):** tutto ciò che oggi è "quota dello stage" diventa "quota del riquadro":
  - gli slot dei post-it (`layoutAlbumPrints`, opzione `frame`);
  - i punti e la grandezza delle isole (`islandPlacements`, opzione `frame`);
  - i punti e la curvatura della rotta (`routePoints` / `routePath`).

  I controlli "dentro lo schermo" e "lontano da cartiglio e rosa" restano sullo stage vero.
- **Misure (CSS):** lo stage riceve `data-sheet`, `--sheet-u` (l'unità) e `--sheet-left`.
  Sotto `[data-sheet]`:
  - i token `--personal-space-*`, `--personal-font-size-*` e `--personal-target` sono ridefiniti
    come `calc(valore * var(--sheet-u))`;
  - le misure scritte a mano (titolo, occhiello, nastro, larghezza dei post-it, rosa, margini)
    diventano il valore che avevano a 412 px moltiplicato per l'unità.

  A 412×772 la carta è identica allo screenshot approvato.
- **Misurazioni:** non si usano `transform` né `zoom`, quindi le misure prese dal DOM
  (`getBoundingClientRect`) restano coerenti con lo stage e il codice che misura non cambia.

## Prove

- **Test unitari:**
  - `sheetFrame`: unità, centratura, spento uguale allo stage;
  - post-it, isole e rotta in proporzione esatta fra due telefoni diversi;
  - computer invariato.
- **Screenshot** su tre telefoni (360×640, 412×772, 430×932) con i dati veri, da mandare a Davide
  prima della PR.
