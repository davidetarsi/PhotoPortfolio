# Caricamenti puliti — design

Data: 07/12/2026. Approvato nell'approccio da Davide: "Mi torna la proposta a due tempi".

## Perché

Chi apre il sito deve vedere la pagina comparire in modo fluido: niente schermo nero, niente
foto disegnate a strisce o sfocate, niente testi o caratteri che cambiano sotto gli occhi.
Lo skeleton shimmer resta solo dove ci sono tante foto uguali in fila (la vista album).

## Cosa succede oggi (misurato il 07/12 su build di produzione, rete "Fast 3G")

1. Per circa un secondo lo sfondo è quello del template, `#101112`, finché React non monta il
   tema personale: nero, poi di colpo carta. Vale per Fotografia, album, Contatti, Software.
2. La carta compare con i fogli degli album vuoti.
3. Le copertine si disegnano a strisce mentre arrivano.
4. I caratteri arrivano dopo e i testi cambiano carattere.
5. Il cartiglio parte con nome e bio della configurazione e passa a quelli della dashboard.
6. Un album senza misure di copertina salvate si ridimensiona quando la foto arriva.
7. Nel visore la foto grande si disegna a strisce.
8. La griglia dell'album va già bene: shimmer con le proporzioni giuste, foto in dissolvenza.

## Obiettivi

- Sfondo giusto dal primo istante su tutte le pagine personali.
- **Primo tempo:** carta, cartiglio, fogli degli album e catalogo compaiono insieme, con una
  dissolvenza breve, quando sono pronti il disegno della carta, nome e bio veri, i caratteri e le
  misure degli album. Al massimo circa un secondo dall'inizio della navigazione: oltre, la pagina
  compare comunque, così com'è.
- **Secondo tempo:** ogni copertina (carta e catalogo) resta un foglio color carta con le
  proporzioni giuste finché la foto non è arrivata e decodificata tutta, poi entra in dissolvenza.
  Una foto già in cache compare subito, senza dissolvenza.
- Foto grande del visore: stesso principio, mai disegnata a strisce.

## Non obiettivi

- Nessuno skeleton shimmer fuori dalla vista album. La griglia dell'album resta com'è.
- Nessun cambio di disposizione degli album, della carta o dei testi.
- Nessun preload dei font da HTML (i nomi dei file cambiano a ogni build): basta l'attesa del
  primo tempo.

## Anti-obiettivi

- Una pagina che resta vuota più a lungo di oggi su rete lenta: il tetto del primo tempo vale sempre.
- Una pagina che non compare se un dato manca o va in errore: errori e mancanze mostrano lo stato
  di oggi, subito.
- Animazioni con "movimento ridotto" attivo: lì niente dissolvenze, si compare e basta.

## Approcci

- **Due tempi (scelto):** pagina in un colpo appena la struttura è pronta, foto in dissolvenza una
  per una. Fluido, e non fa aspettare le foto per vedere la carta.
- Tutto insieme, foto comprese: più pulito, ma su rete lenta la pagina resta vuota troppo a lungo.
- Shimmer ovunque: scartato da Davide, sulla carta sarebbe un solo blocco grigio.

## Decisioni sul come (chiamate mie, correggibili)

- Lo sfondo iniziale va in un foglio di stile che blocca il primo disegno (CSS nella head), legato
  a un attributo scritto nell'HTML della pagina: carta per Fotografia, album e Contatti, il fondo
  notturno per Software. Niente stile inline (la CSP lo blocca).
- Il primo tempo si misura da `performance.now()` (inizio navigazione), tetto 1000 ms.
- La dissolvenza del primo tempo dura circa 250 ms, quella delle copertine circa 300 ms.
- La foto entra dopo `load` e `img.decode()`; se `decode()` fallisce, entra comunque al `load`.
- Il visore è codice del template: quella parte va in una PR del template, il resto nel sito.
- Contatti e Software ricevono solo lo sfondo giusto; non hanno immagini caricate dopo.

## Lasciato a chi costruisce

- Come raccogliere i segnali di "pronto" (carta, dati, font, misure) senza toccare la disposizione.
- Il colore esatto del foglio d'attesa delle copertine (dai token della carta).

## Cose da fare a parte

- Davide ripubblica gli album dalla dashboard, così ogni copertina salva le sue misure e gli album
  non aspettano la foto per sapere che forma hanno.

## Aggiunta del 07/12: l'entrata "la carta che viene segnata"

Davide ha visto il primo tempo dal vivo: la carta arriva in una dissolvenza troppo breve e il
resto "tutto insieme di scatto". Ha scelto, dopo un video di prova, una sequenza che parte quando
la carta è pronta (tempi da quel momento):

- carta: dissolvenza 0,6 s;
- cartiglio: si posa (scende di 12 px e si raddrizza) da 0,35 s, 0,6 s; la scala in miglia da 0,8 s;
- album: si posano uno dopo l'altro da 0,75 s, ogni 0,15 s, 0,6 s ciascuno (scendono di 14 px e
  ruotano di 3° fino alla loro inclinazione);
- rotta: si disegna da 1,45 s in 1,1 s; ogni cerchio si traccia (0,45 s) quando la matita arriva al
  suo album, il numero 0,3 s dopo;
- rosa e "Tutte le serie": dissolvenza 0,7 s da 2,1 s;
- copertine: dissolvenza 0,5 s all'arrivo della foto.

Solo alla prima apertura della pagina; niente con movimento ridotto. Un album che arriva dopo si
posa con la stessa animazione, senza ritardo.
