# Le isole degli album — design

Data: 07/12/2026. Deciso con Davide in più giri di anteprime; questo documento le mette insieme.

## Perché

La carta di `/fotografia` è un tema, come poteva esserlo una mappa della metro: non vuole dire
dove sono state fatte le foto. Ma una carta vera dell'Adriatico fa credere che la posizione degli
album abbia un significato ("perché Around the world è in Croazia?", ha chiesto un amico di Davide).
La carta deve avere una logica sua, inventata e coerente: un mare aperto in cui ogni album in
evidenza è attaccato sulla sua isola, e la rotta a matita va da un'isola all'altra come un viaggio.

## Obiettivi

1. **Mare aperto.** Il fondo è un "foglio di rotta": mare, griglia, linee della rosa, profondità da
   mare aperto e qualche segno (scogli, relitto). Nessuna terra vera, nessuna costa riconoscibile.
   Il cartiglio dice "Foglio di rotta · Carta n. 01".
2. **Cinque isole fisse**, sempre le stesse, nello stile A (carta nautica pulita: terra
   `--personal-chart-land`, costa `--personal-chart-coast`, acqua bassa chiara intorno):
   - 1 · piccola, spunta solo sopra il foglio (forma generata, approvata);
   - 2 · sopra e a destra (forma generata, approvata);
   - 3 · sopra ed entrambi i lati: forma dell'isola Margarita; il nastro sta nella striscia di terra
     sotto il golfo nord, verso destra, così il golfo si vede tutto sopra il foglio;
   - 4 · sopra e a sinistra, la più alta: forma di Vava'u;
   - 5 · bassa e larga: forma di Upolu.
   Le forme vere vengono da Natural Earth 1:10m (pubblico dominio), con un po' di ruvidità in più
   sulla costa. Le isole non hanno nome.
3. **Punto di aggancio.** Ogni isola ha il suo: l'asse verticale del foglio e il punto del nastro
   (in alto al centro del foglio). Il foglio dell'album si attacca lì. Non si vede sulla carta.
4. **L'isola non scende mai sotto il bordo inferiore del foglio.** Spunta sopra e, secondo l'isola,
   da un lato, da entrambi o da nessuno; la parte sotto il foglio è coperta.
5. **Scogli sempre in mare**, staccati dalla costa, con il loro alone d'acqua bassa.
6. **Album N sull'isola N**, nell'ordine degli album in evidenza della dashboard. Computer: fino a 5
   album, quindi 5 isole. Telefono e schermi piccoli: 3 album sulle prime 3 isole, più una quarta
   isoletta piccola libera.
7. **Isole libere.** Un'isola senza album resta sulla carta come isola intera (con la parte che
   sarebbe sotto il foglio visibile), pronta ad accogliere un album.
8. **Rotta** da un'isola all'altra, solo tra isole con album, passando sotto i fogli: si vede nel mare
   tra un album e l'altro. Il numero della tappa è scritto a matita sull'isola, vicino al nastro.
   Niente cerchi intorno.
9. **Posizioni fisse**, una disposizione per il computer e una per il telefono, scelte su anteprima.
10. **Tutto il resto resta**: fogli strappati col nastro, cartiglio, scala in miglia, rosa del menu,
    "Tutte le serie", caricamento a due tempi ed entrata (la carta compare, i fogli si posano sulle
    isole, la rotta si disegna), catalogo sotto la carta.

## Non obiettivi

- Nessun nome sulle isole o sui luoghi; nessun legame tra album e posti veri.
- Nessun cambio a dashboard, catalogo, vista album, pagine Software e Contatti.
- Lo stile B (inchiostro da carta antica) non si fa ora; le forme restano separate dallo stile perché
  si possa aggiungere un giorno senza ridisegnarle.

## Anti-obiettivi

- Un'isola che spunta sotto un foglio, o uno scoglio sulla terra.
- Un foglio o un'isola sopra il cartiglio, la scala, la rosa o "Tutte le serie".
- Una carta che sembri di nuovo un posto vero (coordinate reali, coste riconoscibili).

## Approcci considerati

- **Isole fisse con punto di aggancio (scelto):** posizioni e forme decise da noi, prevedibili;
  le isole libere raccontano lo spazio per i prossimi album.
- Isole generate sotto ogni album dove capita (prima anteprima): flessibile ma casuale, forme da
  macchia e isole che si fondono quando i fogli sono vicini.
- Arcipelago inventato con coste grandi o mare aperto senza isole: scartati da Davide a favore
  dell'isola per album.

## Come (decisioni mie, correggibili)

- **Forme salvate come dati fissi.** Uno script genera una volta il contorno di ogni isola (le due
  generate dai loro semi, le tre vere da Natural Earth), gli scogli e il punto di aggancio, e li
  scrive in un file di dati versionato. Il sito disegna quei contorni, non li calcola.
- **Coordinate relative al foglio.** I contorni sono espressi in unità della larghezza del foglio,
  con l'origine nel punto del nastro: l'isola si adatta a fogli più larghi o più stretti. Il punto più
  basso di ogni isola sta al massimo a 0,6 larghezze sotto il nastro, così resta coperto anche dal
  foglio più basso (copertina orizzontale con titolo corto); un test lo verifica.
- **Posizioni** come frazioni della carta, per due disposizioni (larga e compatta, le stesse soglie
  di oggi per il telefono). Se uno schermo di misura strana porterebbe un foglio sopra cartiglio,
  scala, rosa o "Tutte le serie", si riduce il foglio; se non basta, si torna alla disposizione
  automatica di oggi come rete di sicurezza.
- **Mare aperto generato** con la stessa forma dati della carta di oggi (griglia, profondità,
  nessuna terra), senza etichette di coordinate. La catena di dati EMODnet/Natural Earth per la carta
  vera resta nel repository per ora; toglierla è una pulizia separata.
- **Segni nautici:** restano scogli e relitto in mare aperto, spariscono faro e ancoraggio.
- **Profondità** nascoste sulla terra delle isole, come sotto i fogli.
- **Ordine degli album:** quello degli album in evidenza come arrivano dai dati (l'ordine della
  dashboard), lo stesso che oggi decide quali fogli vanno sulla carta.
- **Isoletta del telefono:** una forma piccola generata a parte, sempre libera.
- **Rotta:** dal centro di un foglio al centro del successivo, sotto i fogli, con la curva di oggi.
- **Entrata:** le isole fanno parte della carta e compaiono con lei; i fogli si posano sulle isole
  come oggi, la rotta si disegna tra le isole, il numero di ogni tappa compare quando la matita ci
  arriva.
- **Immagine di condivisione:** mare aperto, cartiglio, rosa e rotta, più due isole libere dove la
  rotta parte e arriva. Da confermare su anteprima prima di rigenerarla.

## Posizioni provate in anteprima (07/12)

Centri dei fogli come frazioni della carta, isole nell'ordine 1–5:

- computer: (0,20; 0,63) · (0,39; 0,36) · (0,57; 0,70) · (0,74; 0,34) · (0,90; 0,64);
- telefono: (0,29; 0,48) · (0,72; 0,41) · (0,62; 0,79), isoletta libera a (0,20; 0,88) — dopo la prima anteprima Davide ha chiesto più aria: isola 1 più in alto, isola 3 più in basso. Da verificare su anteprima; se non basta, fogli un po' più piccoli sul telefono.

A 1440 × 900 e sui telefoni da 360 e 390 non si sovrappongono a cartiglio, rosa o "Tutte le
serie". A 1024 × 768 i fogli, con la grandezza di oggi, si coprono a vicenda e coprono il cartiglio:
**la grandezza dei fogli deve seguire quella della carta** (una larghezza massima come frazione
della larghezza della carta, uguale per tutti i fogli), e le isole si scalano con il foglio ma non
oltre circa 200 px, così un foglio orizzontale largo non le gonfia.

## Lasciato a chi costruisce

- Il formato preciso del file delle isole e dello script che lo genera.
- Come estendere il nascondimento delle profondità alle isole (rettangoli o contorni).
- Le soglie esatte con cui ridurre un foglio prima di tornare alla disposizione automatica.

## Da confermare con Davide su anteprima

- Le posizioni delle cinque isole su computer e delle tre più l'isoletta sul telefono.
- L'immagine di condivisione.
