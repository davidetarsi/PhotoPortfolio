# Atlante fotografico — specifica proposta della Fase 2

**Data:** 2026-10-05. **Stato:** APPROVATA PER ESECUZIONE LOCALE da Davide il 2026-10-07, incluse T01–T04 e le estensioni additive F2.4. Le note di mancata autorizzazione sotto descrivono la stesura precedente e sono superate da questa approvazione; non i gate manuali o remoti.
**Baseline:** `297cae5`, branch `codex/personal-autonomous-prep-2026-10-05`.
**Repository:** `PhotoPortfolio`, non `PhotoPortfolioTemplate`.
**Indice e decisioni:** [registro Fase 2](../../roadmaps/2026-10-05-photography-f2-index.md).
**Aggiornamento 2026-10-07:** G01 e G02 confermate da Davide: Adriatico centrale
con le Marche, costa panoramica regionale senza dettaglio di porti o spiagge.
G03 confermata con **cambio di direzione**: posizione degli album puramente visiva,
senza legame con luoghi reali delle foto. Questa scelta sostituisce i precedenti
punti geografici rappresentativi degli album; non approva le altre proposte o l'esecuzione.
G04 confermata: album diretto con griglia attuale, senza scheda intermedia obbligatoria;
sovrapposto su desktop, quasi fullscreen e foto in sequenza verticale su mobile.
Il vecchio F2.4 non è più eseguibile; il nuovo piano album diretto e F2.3/F2.5
sono allineati al nuovo flusso, ancora da approvare complessivamente.
G05 confermata: carta illustrata fissa, senza zoom/pan. «Non deve essere una mappa
vera» è interpretato come esclusione di un'esperienza cartografica navigabile,
non come revoca implicita della costa Adriatico/Marche reale concordata in G01/G02.
Un'eventuale costa di fantasia richiederebbe conferma del cambio di direzione.
G07 confermata: niente pin decorativi, isobate da dati reali e fasce leggere,
bussola mantenuta, fari/boe rimandati. Ampliamento rispetto al piano senza
batimetria: F2.1/F2.2/F2.5 sono riallineati, ancora da approvare per esecuzione.
G08 confermata: massimo tre stampe sulla mappa, prima schermata a tutto viewport
su desktop/mobile ed elenco completo sotto, raggiungibile con scroll normale.
Questa scelta supera il fallback che faceva crescere la carta con stampe in flusso;
F2.3/F2.5 sono riallineati. Album di prova solo come fixture locali.
Pacchetto riallineato il 2026-10-07: cinque piani attivi nell'indice, nuovo F2.4
diretto; i vecchi F2.3 geografico e F2.4 sheet/side restano solo storico.

Davide ha richiesto la preparazione dei piani e delle decisioni prima di autorizzare
il ciclo Luna 6 → review Codex. Questo documento e i cinque piani descrivono una
soluzione concreta **condizionata all'approvazione**; le proposte non diventano
decisioni per il solo fatto di essere scritte. Nessuna implementazione è iniziata.

## 1. Intento, alternative e confini

La carta deve conservare lo stile editoriale dell'Adriatico/Marche: costa, batimetria e griglia
devono avere un riferimento geografico coerente, **le stampe degli album no**.
La loro disposizione è editoriale, non una localizzazione degli scatti. È un'esperienza
per scoprire fotografie, non una carta nautica utilizzabile per navigare.

Approccio raccomandato: geometria reale convertita una volta in SVG, proiezione
condivisa per il solo artwork, controlli HTML e stampe con layout compositivo
responsive separato. Nessun dato geografico associato agli album. React governa
composizione e stato; non occorre uno store globale.

Alternative non incluse nei piani:

- Leaflet/MapLibre con zoom e pan: utile per esplorare territori estesi, ma aggiunge
  dipendenze, gesti, caricamento e accessibilità da progettare. Non necessario per
  una carta editoriale fissa.
- Costa dettagliata da OpenStreetMap o dati regionali: adatta se serve riconoscere
  baie, porti o spiagge; richiede una nuova scelta della fonte e relativa licenza.
  Natural Earth non viene presentato come equivalente di questi dati.

Questa è una modifica architetturale limitata alla personalizzazione fotografica.
Software resta home `/`; About include i contatti. Non cambiare rotte o architettura generale del template,
Worker, CSP, manifest R2, dashboard, secret, migrazioni o deployment.
G04 conserva le rotte/slug ma richiede un'integrazione della navigazione dell'album
(URL, cronologia, accesso diretto), da specificare nel nuovo piano e approvare
prima del codice. Non è autorizzazione a cambiare il router/template generale.
Proposta tecnica del nuovo F2.4: sole estensioni core additive per esporre il
resolver esistente e condividere il montaggio della galleria, con container
lightbox opzionale. Mantengono default standalone e slot, senza React in src/,
e sono incluse nell'approvazione del pacchetto, non già autorizzate dalla stesura.

## 2. Proposte editoriali soggette a Davide

G01–G05, G07 e G08 sono confermate.
Le proposte tecniche e l'esecuzione complessiva restano aperte:

- G01 confermata il 2026-10-07: Adriatico centrale con le Marche. Limiti tecnici
  candidati `[11.5, 42.0, 16.0, 45.0]` in ordine ovest/sud/est/nord, da verificare
  mantenendo l'area scelta. Non sono un dato dei luoghi degli album né valori
  numerici esplicitamente approvati da Davide.
- G02 confermata il 2026-10-07: dettaglio panoramico, costa riconoscibile a scala
  regionale, non urbana; nessun dettaglio di singoli porti, baie o spiagge.
- G03 confermata il 2026-10-07: album posizionati solo per ordine/direzione visiva.
  Nessuna latitudine/longitudine, luogo rappresentativo, filtro territoriale o EXIF
  per album. Sport, viaggi e raccolte generiche hanno lo stesso diritto di comparire
  nella composizione; nessuna esclusione perché le foto sono fuori dall'Adriatico.
- G04 confermata il 2026-10-07: click sull'album apre direttamente la galleria.
  Desktop: superficie ampia sopra la mappa oscurata con margini visibili. Mobile:
  quasi fullscreen; griglia attuale e sequenza verticale conservate. Non aggiungere
  sheet breve obbligatoria né sostituire la griglia con collage/carousel.
- G05 confermata il 2026-10-07: carta illustrata fissa, nessuno zoom/pan né motore
  cartografico interattivo. Non impedisce ingrandimento delle fotografie nell'album.
  Nessun altro menu nella bussola fuori Fotografia (G06 rimandata).
- G07 confermata il 2026-10-07: isobate da dati reali, fasce leggere e bussola,
  niente pin decorativi; fari/boe rimandati. Supera il precedente divieto generale
  di batimetria; resta vietato inventare profondità/rotte tra album. Intervalli e
  densità da verificare sul ritaglio, poche coordinate marginali/griglia discreta.
- G08 confermata il 2026-10-07: fino a tre piccole stampe nella composizione;
  prima schermata con mappa a tutto viewport su desktop e mobile, cartiglio e
  bussola inclusi. Scorrendo si raggiunge l'elenco completo degli album nella
  pagina, non una seconda lista modale. Se le stampe non entrano senza collisioni,
  mostrarne meno sulla carta: tutti gli album rimangono nell'elenco sottostante.
  Superato il precedente fallback di stampe in flusso che allungava la carta.
  Album demo per confronto visivo solo locali, senza scritture nel catalogo reale.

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

### Batimetria reale: proposta tecnica T04

Fonte candidata EMODnet Digital Bathymetry (DTM 2024), Adriatico incluso.
[Documentazione](https://emodnet.ec.europa.eu/en/bathymetry) e
[metadati ERDDAP](https://erddap.emodnet.eu/erddap/griddap/bathymetry_dtm_2024.html)
consultati il 2026-10-07: elevation in metri rispetto a LAT, negativa sotto il
riferimento; modello anche interpolato, esplicitamente non per navigazione/sicurezza
in mare. Non è un insieme di scandagli certificati nei punti visualizzati.
Questa ricerca non prova download, adeguatezza del ritaglio o budget raggiunti.

F2.1 deve definire acquisizione locale del solo ritaglio, formato/variabile/risoluzione,
condizioni d'uso e attribuzione del prodotto esatto, datum, versione/URL e SHA-256.
Raster originale fuori da public/dist, metadati congelati; build offline, nessun
geoservizio durante la visita. Non copiare schermate di carte commerciali.

F2.2 deve generare isobate/fasce dagli stessi dati e soglie, nel frame comune,
con semplificazione dichiarata e testata. Preservare NoData/maschera mare: niente
valori mancanti sostituiti con0 né fondali sulla terra. Verificare allineamento con
la costa candidata Natural Earth; non correggere mismatch spostando a mano curve
o profondità. Una fonte costiera alternativa richiede proposta tecnica esplicita.
Intervalli/label in metri da scegliere sul ritaglio reale, non profondità inventate.
Nota «Carta illustrata — non per navigazione», attribuzione consultabile. Bussola
come controllo del sito, non declinazione magnetica nautica inventata; niente fari,
boe, pericoli o fondali puntuali privi di fonte verificata.

Proposta tecnica T02: `d3-geo@3.1.1` e `d3-contour@4.0.2` come **devDependency
esatte**, non tutto D3, per proiezione/clipping e curve/fasce durante la preparazione.
Versioni consultate nei package upstream il 2026-10-07; all'esecuzione verificarne
disponibilità e bloccarle nel lockfile. Nessun import d3 nel bundle del sito.
Conversione e normalizzazione del winding sono testate: D3 ha una convenzione
per i poligoni diversa da RFC 7946. Non invertire tutti gli anelli alla cieca.
D3 contour restituisce poligoni di aree sopra soglia, non solo isobate: i bordi
del raster/NoData non devono diventare false linee di profondità.
F2.1 propone CSV ERDDAP regionale con halo minimo e stride dichiarato, massimo
250.000 campioni/50 MiB decompressi per input. Nessun campione ancora acquisito;
risoluzione visuale e compatibilità coast/fondali da verificare nel candidato.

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

Costa, isobate, fasce, griglia ed etichette usano **lo stesso frame**. Le stampe invece
usano rettangoli CSS nello stage, con posizioni relative di composizione, non
`projectPosition`. Non bisogna collegare un album a un punto geografico. Fit della
carta sempre uniforme; layout delle stampe può adattarsi indipendentemente al viewport.

Il fondo della carta resta edge-to-edge. In condizioni normali la sezione iniziale
occupa un viewport visibile del browser, con cartiglio e comandi nella stessa
composizione: non è la Fullscreen API e non nasconde l'interfaccia del browser.
Lo stage geografico è misurato via ResizeObserver nello spazio disponibile;
cartiglio/comandi hanno aree riservate, senza coprire stampe o testi.
Il territorio approvato viene mostrato intero, non ritagliato silenziosamente in
portrait. Gli spazi residui sono carta neutra, non falsa continuità cartografica.
Le stampe sono leggibili, non scalate col disegno fino a sparire. In viewport
piccoli/landscape si riducono le stampe visibili, non i target dei comandi.
A zoom reale 200% e con reflow prevale la leggibilità: la sezione può crescere
se necessario per evitare tagli ai comandi, senza forzare un'altezza rigida.
L'elenco completo segue la carta nel normale flusso della pagina su entrambi i
formati. Nessuno scroll hijacking, scorrimento annidato della home o snap obbligatorio.

## 5. Dati degli album e configurazione compositiva

Cards, ordine, slug, cover e CTA restano quelli dell'API esistente. Non creare
`photography-locations.config.js`, `resolveAtlasLocations` o check-locations:
sono parti della proposta superata, non contratti da implementare. Nessun join
geografico, classificazione located/outside o input di coordinate da chiedere a Davide.

Proposta tecnica di layout: `custom/data/photography-layout.config.js` esporta
`albumComposition={maxVisible:3,slots:[{x:0.22,y:0.35},{x:0.72,y:0.22},{x:0.62,y:0.72}],gap:8,focusMargin:4}`.
Slots sono frazioni dello spazio CSS dello stage, tra 0 e 1, **non coordinate**.
Il limite massimo tre è confermato in G08; slot e misure sono proposte tecniche. La configurazione
non associa località a slug e non cambia manifest/seed/dashboard.

`layoutAlbumPrints(cards,stageSize,printRects,composition,{reservedRects=[]}={})`
restituisce `{placed,unplaced}`. Placed: `{slug,rect:{left,top,width,height}}`;
unplaced contiene tutti gli slug non sulla carta, in ordine originale.
I primi maxVisible album sono candidati:
se manca una misura valida o non entrano nello stage, non si mostrano sulla carta
e restano raggiungibili nell'elenco sottostante, senza sparire dal catalogo.
Contratto definitivo del piano sostituisce `flow/hidden`: nessun secondo renderer
di stampe che allunghi la carta o duplichi l'elenco completo.
Il catalogo riceve tutti i cards, non soltanto unplaced. Aree riservate di
cartiglio/bussola/comandi e ingombri focus/rotazione partecipano alle collisioni.
Ordine/card originali non mutati; stesso input produce lo stesso layout.

## 6. Stampe e fallback editoriali

La carta ospita stampe cliccabili con finalità visiva. Nessuna selezione all'ingresso;
click apre l'album secondo G04, anche dall'elenco sottostante. L'elenco include
ogni album indipendentemente dal luogo delle fotografie; Next attraversa tutti
gli album, non solo i visibili. «Tutte le serie» diventa un link all'elenco nella
pagina, non un catalogo modale duplicato. Prevedere un'indicazione discreta dello
scroll; il catalogo deve essere scopribile anche senza conoscere la bussola.

Dimensioni delle stampe misurate, non scalate col disegno geografico. Provare gli
slot compositivi e piccoli offset discreti per evitare collisioni: gap 8px,
focus margin 4px, target delle azioni almeno 44×44 CSS px. Se manca spazio,
meno stampe sulla carta; accesso a tutte nell'elenco sotto. Niente overflow
orizzontale, titoli tagliati o crescita della carta per aggiungere stampe.
Ricalcolare dopo resize, caricamento font e cambio dei contenuti; cleanup observer.

Niente pin GPS, etichette di luogo o linee che sembrino legare un album a una
coordinata reale. Eventuali segni decorativi futuri non hanno significato di
itinerario/localizzazione e richiedono la decisione visiva pertinente. Mare
Adriatico e griglia mantengono invece riferimento geografico verificabile.

## 7. Overlay e accessibilità

Riutilizzare `AlbumPrint`, `SeriesList`, i token personali e, ove compatibile con
la navigazione dell'album, le primitive modali esistenti. `AlbumSheet` breve non
è il contenuto finale: al click si apre titolo/introduzione e la galleria completa.
Sfondo oscurato e non interagibile, Escape/Chiudi, focus contenuto e ripristino
scroll/focus alla mappa; un solo scorrimento attivo. Visualizzatore foto senza
accumulo di scheda breve + galleria + altro pannello visivamente concorrente.

**Vincolo confermato sulla galleria:** mantenere la disposizione esistente,
ordine e proporzioni delle foto, caricamento progressivo e visualizzatore. Alla
baseline ispezionata `custom/slots.js` non sostituisce photoGrid; `PhotoGrid.js`
e `photo-grid.css` implementano CSS multicolumn, una colonna sotto640px e due
da640px, immagini height:auto senza crop. Questo è un riferimento di preservazione,
non una nuova verifica visiva o autorizzazione a cambiare breakpoint.
Su mobile una foto per riga in sequenza verticale, non carousel e non una sola
foto visibile necessariamente per intera altezza della schermata. QA futuro deve
caratterizzare il layout attuale anche intorno639/640px nel nuovo contenitore.

**URL e accesso diretto:** ogni album conserva `/${slug}` condivisibile. Dalla
mappa può apparire sovrapposto; link diretto/reload devono funzionare senza una
mappa precedente. Indietro, chiusura e ritorno al punto di scroll sono requisiti
descritti nel nuovo F2.4, non copiare una pagina intera dentro iframe.
Il checkpoint F2.3 usa link standalone funzionanti senza scheda breve; F2.4
intercetta il solo click primario senza modifier per l'overlay. Next sostituisce
la stessa entry album, Back/Chiudi tornano all'origine, Forward può riaprire.
Reload dell'URL canonico usa la pagina album autonoma. Il visualizzatore foto è
contenuto nel dialogo nativo per non finire inert sotto il suo top-layer; Escape
chiude prima la foto, poi l'album. Nessun elemento DOM in history.state.

**Aspetto separato dal layout:** superficie carta coerente col tema fotografico,
ombra sobria e decorazione opzionale. Bordo preciso/texture/nastro sono dettagli
visivi da rifinire, non asset già approvati. Decorazioni su layer separato da
foto/controlli/focus, senza cambiare il funzionamento della griglia né ridurre
inutilmente lo spazio fotografico su mobile. Non introdurre un sistema generico
di skin o un nuovo motore galleria per il solo effetto carta.

Tutte le azioni restano HTML, target 44×44 CSS px, focus visibile, nome accessibile
con titolo della serie, mai un luogo dedotto dalla posizione. Stato selezionato non solo a colore.
Layer SVG decorativo `aria-hidden`; titolo/descrizione HTML spiegano area e limite:
«Carta illustrata da dati geografici. Album disposti per composizione visiva,
non per luogo di scatto. Non per navigazione».
Attribution consultabile anche con touch/tastiera, non solo hover.
Contrasto, testi lunghi, reflow, reduced-motion e portal del dialogo conservano R2.

## 8. QA, budget e soglie di arresto

Test di proiezione con formula indipendente, landmark sintetici dichiarati tali,
poligoni con buchi/MultiPolygon, orientamento, clipping e coordinate della base.
F2.5 deve aggiungere controlli su segno/unità/datum, NoData/maschera mare, soglie
condivise curve/fasce, allineamento costa e semplificazione. Oracle su campo
sintetico con curve note e confronto campioni sorgente/output; due renderer del
medesimo path non bastano. Label leggibili senza collisioni con album/controlli.
Separatamente testare layout editoriale, slot errati, collisioni e fallback nell'elenco;
nessuna verifica album-punto geografico. Due build offline devono
generare byte identici; nessun timestamp corrente negli output deterministici.

Budget proposti T03, controllati sul candidato: geometria totale incluse isobate/fasce ≤150 KiB gzip;
aumento JS runtime fotografia ≤15 KiB gzip rispetto al build F1 dello stesso
ambiente; zero richieste cartografiche esterne. CLS locale osservato ≤0.1 e
non oltre baseline+0.02; timings a 5 run con mediana/p95, non claim Core Web Vitals.
Se superati, correggere entro scope o fermarsi: non alzare il budget in silenzio.

Matrice reale: 320×568, 390×844, 768×1024, 1024×768, 1440×900, 844×390,
703/704 e 1023/1024px attorno alle soglie se conservate. Griglia vs frame ≤1 CSS px
dopo resize; stampe senza collisioni/overflow e tutti gli album raggiungibili.
Scenari 0/1/3/8/30, slot collidenti/sul bordo/invalidi, misure mancanti,
error/slow e cover fallite. Album senza geo funzionano normalmente, non come fallback.

Verificare primo viewport su desktop/mobile, incluso landscape e variazione della
barra del browser: carta senza anteprima album aperta o catalogo visibile prima
dello scroll in condizioni normali; cartiglio/bussola leggibili e nessun ritaglio
del territorio. Eccezione di reflow/zoom esplicita, senza tagliare controlli.
Scroll normale verso l'elenco, link «Tutte le serie», ritorno da album a stampa
o voce dell'elenco con focus e posizione conservati. Testare 8 album demo oltre
agli scenari 0/1/3/30: cover con proporzioni diverse, titoli lunghi e cover fallite.
Fixture esclusivamente nel harness/preview locale, marcate demo; nessuna modifica
a manifest, seed, R2 o dashboard, nessun contenuto fittizio pubblicato.

QA automatica non chiude accettazione estetica, VoiceOver, zoom reale 200%, telefono
o staging. Registrare PASS/FAIL/UNVERIFIED/N/A con motivo; nessun certificato di
sicurezza generale. La base non è una carta nautica e le stampe non sono dati geografici.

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

## Ricerca aggiuntiva G07 (2026-10-07)

- [EMODnet Bathymetry](https://emodnet.ec.europa.eu/en/bathymetry) e
  [metadati DTM 2024](https://erddap.emodnet.eu/erddap/griddap/bathymetry_dtm_2024.html):
  copertura, attribuzione, datum, interpolazione e limite non per navigazione.
- [NOAA Chart No. 1](https://www.nauticalcharts.noaa.gov/publications/us-chart-1.html):
  riferimento per i simboli, non fonte di posizioni nell'Adriatico.
- [D3 contour](https://d3js.org/d3-contour/contour) e
  [package](https://github.com/d3/d3-contour/blob/main/package.json):
  curve da raster offline, convenzione cell-center e versione candidata4.0.2.
