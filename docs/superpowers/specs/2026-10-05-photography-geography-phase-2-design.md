# Atlante fotografico — specifica proposta della Fase 2

**Data:** 2026-10-05. **Stato:** proposta documentale, non approvata per esecuzione.
**Baseline:** `297cae5`, branch `codex/personal-autonomous-prep-2026-10-05`.
**Repository:** `PhotoPortfolio`, non `PhotoPortfolioTemplate`.
**Indice e decisioni:** [registro Fase 2](../../roadmaps/2026-10-05-photography-f2-index.md).
**Aggiornamento 2026-10-07:** G01 e G02 confermate da Davide: Adriatico centrale
con le Marche, costa panoramica regionale senza dettaglio di porti o spiagge.
Non è approvazione delle altre proposte o autorizzazione all'implementazione.

Davide ha richiesto la preparazione dei piani e delle decisioni prima di autorizzare
il ciclo Luna 6 → review Codex. Questo documento e i cinque piani descrivono una
soluzione concreta **condizionata all'approvazione**; le proposte non diventano
decisioni per il solo fatto di essere scritte. Nessuna implementazione è iniziata.

## 1. Intento, alternative e confini

La carta deve conservare lo stile editoriale dell'Adriatico/Marche, ma costa,
griglia e punti devono avere un riferimento geografico coerente. È un'esperienza
per scoprire fotografie, non una carta nautica utilizzabile per navigare.

Approccio raccomandato: geometria reale convertita una volta in SVG, proiezione
condivisa, controlli HTML sopra la carta, coordinate pubbliche opzionali in un
file personale. React governa composizione e stato; non occorre uno store globale.

Alternative non incluse nei piani:

- Leaflet/MapLibre con zoom e pan: utile per esplorare territori estesi, ma aggiunge
  dipendenze, gesti, caricamento e accessibilità da progettare. Non necessario per
  una carta editoriale fissa.
- Costa dettagliata da OpenStreetMap o dati regionali: adatta se serve riconoscere
  baie, porti o spiagge; richiede una nuova scelta della fonte e relativa licenza.
  Natural Earth non viene presentato come equivalente di questi dati.

Questa è una modifica architetturale limitata alla personalizzazione fotografica.
Software resta home `/`; About include i contatti. Non cambiare rotte, template,
Worker, CSP, manifest R2, dashboard, secret, migrazioni o deployment.

## 2. Proposte editoriali soggette a Davide

G01 e G02 sono confermate; i restanti gate G03–G05/G07/G08 nel registro hanno una
raccomandazione concreta da approvare:

- G01 confermata il 2026-10-07: Adriatico centrale con le Marche. Limiti tecnici
  candidati `[11.5, 42.0, 16.0, 45.0]` in ordine ovest/sud/est/nord, da verificare
  mantenendo l'area scelta. Non sono un dato dei luoghi degli album né valori
  numerici esplicitamente approvati da Davide.
- G02 confermata il 2026-10-07: dettaglio panoramico, costa riconoscibile a scala
  regionale, non urbana; nessun dettaglio di singoli porti, baie o spiagge.
- G03: punto rappresentativo pubblico facoltativo per serie; nessuna lettura EXIF.
  Serie multi-località senza punto approvato, prive di coordinate o fuori area
  restano nell'elenco completo; niente punti inventati o spostati sul bordo.
- G04: bottom sheet conservata in produzione locale; confronto con pannello laterale
  solo nella preview desktop. La scelta definitiva può restare aperta a fine lavoro.
- G05: nessuno zoom/pan; nessun altro menu nella bussola fuori Fotografia.
- G07: griglia latitudine/longitudine reale, poche etichette, niente profondità,
  rotte o curve disegnate che sembrino misurazioni batimetriche.
- G08: punti accessibili per tutte le serie localizzate; fino a tre piccole stampe
  quando c'è spazio, collegate al punto reale. In caso di affollamento rimane il
  punto o il gruppo, non una copertina sovrapposta ad altre azioni.

Le scelte alternative che cambiano questi comportamenti impongono aggiornamento
della specifica e dei piani interessati prima del primo agente.

## 3. Fonte, pipeline e provenienza

Proposta tecnica T01: Natural Earth Land 1:10m, dati generalizzati di pubblico
dominio. Qui «10m» significa scala 1:10 milioni, non precisione di dieci metri.
La pagina ufficiale verificata il 2026-10-05 indica Land 5.1.1; il dataset
Coastline separato indica 4.1.0. Non mischiare revisioni come se fossero identiche.
Usare i poligoni land per riempire la terra e il layer coastline per il tratto
della costa; acquisire entrambi dalla stessa revisione del repository, registrando
le versioni distinte. Verificarne l'allineamento nell'area, senza presumere che
stessa revisione significhi geometria identica. Non tracciare il bordo del ritaglio
o le giunzioni tra poligoni land come costa.

F2.1 fissa una revisione immutabile dei GeoJSON nel repository ufficiale collegato
da Natural Earth, registra URL, revisione, SHA-256, licenza e data. Se i dati non
soddisfano G02, fermare la scelta della fonte invece di ridisegnare la costa a mano.
Il numero di versione del sito e la revisione del GeoJSON non sono intercambiabili.

Conservare i due input gzip locali verificati in `scripts/maps/data/`, non in `public/`.
Download solo con un comando esplicito dell'autore; build e rigenerazione ordinaria
senza rete. Un output JSON generato contiene stringhe di path e metadati, non
markup importato da Internet. React monta `<path d={...}>`, senza innerHTML.

Proposta tecnica T02: `d3-geo` come **devDependency esatta**, non tutto D3, per
proiezione/clipping/generazione delle geometrie durante la preparazione. La versione
3.1.1 è quella verificata nel package upstream; all'esecuzione verificarne ancora
disponibilità e bloccarla nel lockfile. Nessun import d3 nel bundle del sito.
Conversione e normalizzazione del winding sono testate: D3 ha una convenzione
per i poligoni diversa da RFC 7946. Non invertire tutti gli anelli alla cieca.

## 4. Unico spazio geografico e viewport

Coordinate WGS84 in gradi decimali `[longitude, latitude]`. Proiezione Mercator
locale, nord in alto, nessuna rotazione. Il rettangolo approvato non attraversa
l'antimeridiano; rifiutare configurazioni che lo attraversano o raggiungono i poli.
La proiezione non deve essere descritta come distanza metrica o scala costante.

`createAtlasFrame(bounds, width = 1200)` calcola altezza dalla proiezione, senza
deformare indipendentemente gli assi. `projectPosition(position, frame)` restituisce
`{x,y}` in unità SVG per coordinate valide nell'area, altrimenti `null`.
`fitAtlasViewport({width,height}, frame)` restituisce `{width,height,scale,offsetX,offsetY}`
usando un solo fattore di scala e centrando l'area intera.

Costa, griglia, etichette, pin e linee di richiamo usano **lo stesso frame**.
Nel browser le coordinate HTML sono `offsetX + x*scale`, `offsetY + y*scale`.
Non combinare `background-size: cover`, percentuali rispetto alla finestra o
trasformazioni CSS indipendenti del solo SVG con pin in un altro sistema.

Il fondo della carta resta edge-to-edge. Cartiglio e comandi restano in flusso
fuori dallo stage geografico; stage misurato via ResizeObserver con altezza minima
leggibile. Il territorio approvato viene mostrato intero, non ritagliato silenziosamente
in portrait. Gli spazi residui sono carta neutra, non falsa continuità cartografica.
Le stampe sono a dimensione leggibile, non scalate insieme al disegno fino a sparire.

## 5. Contratto dei dati personali

File proposto: `custom/data/photography-locations.config.js`, export
`photographyLocations`, array inizialmente vuoto. Nessuna coordinata attribuita
alle serie Sport/Around the world senza approvazione di Davide.

```js
// Esempio di struttura: dati sintetici, non un album reale da pubblicare.
{ slug: 'qa-series', position: [13, 43], label: 'Area di prova', precision: 'representative' }
```

Schema: slug unico, coordinate numeriche finite nei range WGS84, label stringa
trimmed non vuota ≤120 caratteri, `precision` esattamente `representative`.
Le coordinate approvate sono pubbliche anche senza numeri mostrati nell'UI.
Non usare casa, luoghi di clienti o luoghi sensibili senza autorizzazione.

`resolveAtlasLocations(cards, locations, frame)` restituisce `{located,unlocated,issues}`.
Located: `{card, location, anchor:{x,y}}`. Unlocated: `{card,reason}` con
`missing | invalid | outside`. Issues: `{slug,code}` senza dettagli sensibili;
slug null se non riconoscibile, code stringa tra `INVALID_RECORD`, `DUPLICATE_SLUG`,
`ORPHAN_SLUG`, `OUTSIDE_AREA`. Per input locations non array: issue con slug null
e INVALID_RECORD, tutti gli album unlocated missing, nessuna eccezione UI.
Una coppia di record con lo stesso slug è ambigua: nessuno dei due viene scelto.
Record sconosciuti non creano album; un errore geografico non elimina l'album.
Ordine e dati originali preservati, nessuna mutazione, nessun nuovo campo API.

Il join si fa dentro `custom/` dopo `albumsToCards`, che oggi elimina tutti i
campi extra. Non aggiungere coordinate al seed `config/albums.config.js` per poi
perderle nel provider. Rename/delete dal dashboard può lasciare record geografici
orfani: segnalarli agli autori e documentare l'aggiornamento manuale del sidecar.

## 6. Punti, stampe e fallback

La carta usa tutti i punti validi, non soltanto i primi tre album. Tutte le serie
resta il percorso completo, in ordine originale, con tutti i link attuali.
Nessuna serie viene selezionata all'ingresso. Se nessun album è localizzato,
mostrare fino a tre stampe in una zona «Serie da esplorare», non come coordinate
sulla costa. Stampa e pin non sono prove della precisione del luogo.

In `layoutAtlasMarkers(located, viewport, sizes)` raggruppare deterministicamente
target da 44×44 CSS px con gap di 8px se si sovrappongono. Ancora del gruppo =
primo punto in ordine album; è un **gruppo di serie vicine**, non una posizione
esatta comune. Nessun centroide spacciato per luogo fotografato.
Gruppo → elenco delle sole serie del gruppo → scheda, dentro l'unico dialogo
esistente; possibilità «Tutte le serie» conserva l'accesso completo.

Fino a tre stampe misurate possono essere collocate vicino a pin singoli se il
rettangolo, con margine focus 4px, entra nello stage e non interseca altre azioni.
La linea di richiamo termina nel punto geografico. Se non entrano, non introdurre
scroll orizzontale: resta il pin e la foto si vede nella scheda. Punti sul limite
con target che non entra rimangono nell'elenco, con avviso non geografico.
Il browser ricalcola dopo resize, caricamento font e cambio dei contenuti.

Non generare una rotta tratteggiata tra serie indipendenti. Mare Adriatico e poche
etichette si ancorano a coordinate dichiarate, non a valori di latitudine casuali.

## 7. Overlay e accessibilità

Riutilizzare `PersonalDialog`, `AlbumPrint`, `AlbumSheet`, `SeriesList` e i token
personali. Il confronto laterale deve mantenere dialogo modale, sfondo inert,
Escape/Chiudi, trap Tab/Shift+Tab, focus iniziale e ripristino scroll/focus F1.
Un pannello non-modale non è una semplice variante CSS: richiede altra specifica.

Tutte le azioni restano HTML, target 44×44 CSS px, focus visibile, nome accessibile
con serie/luogo o numero di serie vicine. Stato selezionato non solo a colore.
Layer SVG decorativo `aria-hidden`; titolo/descrizione HTML spiegano area e limite:
«Carta illustrata da dati geografici. Posizioni rappresentative, non per navigazione».
Attribution consultabile anche con touch/tastiera, non solo hover.
Contrasto, testi lunghi, reflow, reduced-motion e portal del dialogo conservano R2.

## 8. QA, budget e soglie di arresto

Test di proiezione con formula indipendente, landmark sintetici dichiarati tali,
poligoni con buchi/MultiPolygon, orientamento, clipping, coordinate errate, slug
orfani/duplicati, collisioni e serie non localizzate. Due build offline devono
generare byte identici; nessun timestamp corrente negli output deterministici.

Budget proposti T03, controllati sul candidato: geometria totale ≤150 KiB gzip;
aumento JS runtime fotografia ≤15 KiB gzip rispetto al build F1 dello stesso
ambiente; zero richieste cartografiche esterne. CLS locale osservato ≤0.1 e
non oltre baseline+0.02; timings a 5 run con mediana/p95, non claim Core Web Vitals.
Se superati, correggere entro scope o fermarsi: non alzare il budget in silenzio.

Matrice reale: 320×568, 390×844, 768×1024, 1024×768, 1440×900, 844×390,
703/704 e 1023/1024px attorno alle soglie se conservate. Pin vs costa ≤1 CSS px
dopo resize, nessuna distorsione, overflow o perdita di serie. Scenari 0/1/3/8/30,
stesso punto, vicini, sul bordo, fuori area, mancanti/invalidi, error/slow e cover fallite.

QA automatica non chiude accettazione estetica, VoiceOver, zoom reale 200%, telefono
o staging. Registrare PASS/FAIL/UNVERIFIED/N/A con motivo; nessun certificato di
sicurezza generale. Geometria derivata e dato rappresentativo non sono precisione
nautica né precisione EXIF.

## 9. Esecuzione e gate

F2.1 → review → F2.2 → review → F2.3 → review → F2.4 → review → F2.5 → review.
Un implementatore Luna 6 alla volta; Codex scrive piani/review, non sostituisce
silenziosamente l'implementatore. Handoff ristretto a spec, piano, decisioni e diff.
Checkpoint locali verificati; nessun push, merge, deploy o scrittura Cloudflare.
Decisioni residue di estetica/release restano aperte senza bloccare QA locale.

Gate invariati: bucket privati reali; protezioni configurate; eventuale migrazione
messaggi; verifica completa in staging. Origine canonica, slug fotografia, contenuti
pubblicabili e release sono separati dalla geografia.

## Fonti verificate per la proposta (2026-10-05)

- [Natural Earth Land](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/)
  e [Coastline](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-coastline/).
- [Natural Earth: condizioni d'uso](https://www.naturalearthdata.com/about/terms-of-use/).
- [Repository dati collegato dall'upstream](https://github.com/nvkelso/natural-earth-vector/tree/master/geojson).
- [GeoJSON RFC 7946](https://www.rfc-editor.org/rfc/rfc7946): WGS84 e ordine longitudine/latitudine.
- [D3 geo: geometrie e winding](https://d3js.org/d3-geo),
  [proiezione/clipping](https://d3js.org/d3-geo/projection),
  [path SVG](https://d3js.org/d3-geo/path),
  [package upstream](https://github.com/d3/d3-geo/blob/main/package.json).
