# Pagina pubblica Software

Parte 2 di 2, dopo `progetti-dashboard.md`. Approvato da Davide il 25/12/2026. Ramo del sito
`feat/pagina-software`, più un piccolo ramo del template.

## Perché

I progetti si gestiscono già dalla dashboard, ma il sito non li mostra. La pagina Software deve
raccontarli con la stessa logica della fotografia: una scheda a circuiti al posto della carta, i chip
al posto dei post-it, l'elenco al posto delle serie, la pagina del progetto che si apre come un album.

## Cosa comprende

- La pagina `/software`: scheda, elenco con i filtri, pagina del progetto.
- **Il menu**, un pannello dal basso come nella fotografia, che si costruisce a partire dal chip.
- Il passaggio animato tra fotografia e software.
- L'anteprima della bozza, i titoli e le immagini per i link condivisi, la mappa del sito.
- L'addio al percorso Markdown e alla vecchia home Software.

**Fuori:** la pagina Contatti con lo stile di chi arriva da Software (lavoro a parte), le foto dei
progetti a schermo intero, la home su `/software` (`/` continua ad aprire la fotografia).

**Da evitare a ogni costo:** la pagina fotografia che cambia aspetto o comportamento, a parte la voce
Software del menu che diventa un link e il passaggio animato.

## Strade considerate per il passaggio animato

| Strada | Pro | Contro |
| --- | --- | --- |
| **La scheda copre la carta, poi si cambia pagina** (consigliata verso il software) | Ogni pagina scarica solo il suo codice; uguale su tutti i browser; l'attesa del caricamento è nascosta dall'animazione | Verso il software la pagina cambia solo ad animazione finita: va preparata mentre il menu è aperto |
| Transizione del browser tra le due pagine (`@view-transition`) | Meno codice | Lavora su un'immagine ferma della pagina vecchia: adatta alla carta che si srotola, non a piste e riquadri che avanzano |
| Un'unica applicazione React con le due viste | Animazione libera | Va riscritto l'avvio della fotografia e chi guarda le foto scarica anche il software |

## Cosa si vede

Aspetto e costruzione animata approvati sulla prova "D · La scheda madre", copiata senza foto in
`pagina-software/prova.html`.

### La scheda

- Riquadro del titolo: "Scheda · Carta n. 03", il nome del sito, la riga sotto il nome scritta in
  dashboard. (La prova dice n. 02, che però è già il numero della pagina Contatti.)
- I progetti in evidenza, al massimo 3, sono i chip grandi U1, U2, U3 nell'ordine dell'elenco:
  titolo, descrizione breve (solo su computer), riga in basso con la categoria e "open source" se
  c'è il link a GitHub.
- **Meno di 3 in evidenza:** il posto libero mostra un chip decorativo tratteggiato, come U4 e U5.
- Telefono in verticale: foglio fisso ingrandito o rimpicciolito tutto insieme, come la carta
  (`sheetFrame`). Il chip del menu non tocca mai i progetti.
- "Tutti i progetti ↓" porta all'elenco.
- La scheda compare in un colpo solo, come la carta (`useFirstReveal`, tetto 3 secondi). Poi i chip
  si montano uno dopo l'altro, una volta per caricamento.

### L'elenco

- Una riga per progetto: titolo, stato come testo semplice ("in arrivo", "uso personale"),
  descrizione breve, linguaggio con il suo pallino. L'intera riga apre il progetto.
- Filtri: Tutti e le categorie che hanno almeno un progetto. Stanno nell'indirizzo
  (`/software?categoria=app`), come per le serie. Con meno di due categorie usate non compaiono.
- In fondo non c'è nessun pulsante: GitHub sta nel footer. Ogni link del sito ha in dashboard la
  scelta "Mostra in: Fotografia / Software / Entrambe" (approvata il 27/12/2026), e ogni footer
  mostra solo i suoi.

### La pagina del progetto

- Si apre sopra la scheda come un album, con indirizzo proprio `/software/<nome>`. "Indietro", Esc,
  × e clic fuori la chiudono, e si torna al punto di prima.
- Dall'alto: categoria, titolo, descrizione, linguaggio e tecnologie, link (sito, store, GitHub) solo
  se ci sono, poi i blocchi di testo e foto nell'ordine della dashboard.
- Un progetto senza blocchi mostra solo la parte alta.
- Un indirizzo che non esiste dice "Progetto non trovato" e risponde 404.

### La costruzione, un gesto solo

Idea di Davide, 25/12/2026: la piega è della carta, una scheda si monta. Il menu e il
passaggio verso il software usano lo stesso gesto: **parte tutto dal chip del menu**. Avanzano le piste con un impulso di
luce, dietro si posa il fondo della scheda, poi si montano i componenti e si accendono le spie.

### Il menu

Il menu della fotografia resta il foglio di carta di oggi. Quello del software:

1. Lo schermo si scurisce e il chip del menu si illumina. Resta al suo posto, sotto il foglio, come la
   rosa dei venti.
2. Da lì partono le piste, e il fondo della scheda si compone nella parte bassa.
3. Le voci arrivano una dopo l'altra come moduli e si innestano sulle piste.
4. I nomi si accendono, e per ultima la spia della pagina attuale.

- Nel foglio ci sono solo il titolo, "Chiudi" e le voci, larghe quanto il foglio come nella fotografia.
- Le piste passano dietro le voci, nei margini e negli spazi fra una e l'altra. Non salgono mai
  all'altezza del titolo e di "Chiudi".
- Dura circa 1 secondo. Una voce si può toccare appena è arrivata, da circa 0,6 s.
- Chiusura: gli stessi passi al contrario, in mezzo secondo.
- Le voci sono le stesse della fotografia, nello stesso ordine: Software, Fotografia, Contatti.
- Con "riduzione movimento" compare già montato.

### Il passaggio tra le due pagine

- **Da fotografia a software** (approvato): le piste si accendono a partire dalla rosa dei venti
  e avanzano sulla carta; dietro, la mappa viene sostituita a riquadri dalla scheda. I chip dei progetti si
  montano quando il fronte li raggiunge, poi si accendono i nomi. Circa 1,8 s, più mezzo secondo in
  cui le piste si spengono; poi cambia la pagina.
- **Le piste che avanzano sono i circuiti della pagina.** Non compaiono e spariscono: si accendono,
  poi si raffreddano fino al colore dello sfondo e restano lì. Sono le piste rade dello sfondo già
  approvato, che non cambia: ognuna si accende quando il fronte la raggiunge, dal capo più vicino al
  chip del menu. Quelle attaccate ai chip brillano di più, quelle di fondo restano tenui.
- **Da software a fotografia** (approvato il 26/12/2026): la carta nautica si srotola dall'alto sopra
  la scheda ancora montata, in circa 1,6 s; poi si attaccano titolo e post-it, uno a uno, e la matita
  disegna la rotta. Quella che scende è la carta vera (`PhotoChart.jsx`), senza titolo e senza post-it.
  - Si prepara mentre il menu è aperto (`navigation/passage/unroll/`). Se non è pronta, o se gli album
    non si leggono, si cambia pagina senza animazione.
  - La fotografia riceve carta e album dalla pagina software (`photography/arrival.js`) e compare solo
    quando li ha disegnati (`public/passage-hold.js`). Le altre visite non aspettano.
- Solo scegliendo l'altra pagina dal menu. Con "indietro", verso Contatti, un album o un progetto si
  cambia pagina come oggi. Con "riduzione movimento" non c'è animazione.

## Come

### Menu

La logica di `AtlasMenu` (apertura, chiusura ritardata, fuoco, tastiera, voci) esce da
`PhotoAtlas.jsx` in `custom/navigation/SiteMenu.jsx`, usato dalle due pagine. Ognuna porta il suo
aspetto e la sua animazione: la carta tiene `paper-fold.js`, la scheda ha `board-build.js` e il suo
CSS. Piste, moduli e spie sono decorazioni, invisibili ai lettori di schermo.

### Pagina

| File | Compito |
| --- | --- |
| `custom/software/entry.jsx` | avvio: legge i dati e disegna la pagina |
| `custom/software/data/public.js` | documento pubblicato o, in anteprima, la bozza; indirizzi delle foto |
| `custom/software/board/` | scheda, chip, sfondo, pulsante del menu |
| `custom/software/ProjectList.jsx` | elenco e filtri |
| `custom/software/ProjectOverlay.jsx` | pagina del progetto, su `PersonalDialog` |
| `custom/navigation/passage/` | il passaggio animato: piste, riquadri, tempi |

- Lo sfondo a circuiti della prova diventa due file SVG fissi, computer e telefono.
- La cronologia degli album (`createAlbumHistory`) riceve come opzioni indirizzo di base e nome dello
  stato, e serve anche ai progetti. I test di oggi degli album devono passare senza modifiche.
- Il filtro nell'indirizzo si condivide allo stesso modo.
- I testi dei progetti sono sempre testo, mai HTML.

### Il passaggio, con i ruoli di React separati

- **Verso il software** l'animazione vive sulla pagina della fotografia, in un livello sopra la carta
  caricato solo quando serve: copre la carta, poi cambia pagina. `/software` parte dalla stessa scheda
  con la stessa rete, quindi lo stacco non si vede.
- **La rete è una sola:** il file fisso dello sfondo, usato sia dal livello animato sia dallo
  sfondo di `/software`. Le linee coincidono perché sono le stesse, non perché si somigliano.
- Quando si apre il menu il browser prepara già l'altra pagina e i suoi dati, così il cambio è rapido.
  Se non sono arrivati quando si tocca la voce, si cambia pagina senza animazione.
- Le piste attaccate a un chip si spostano con lui, così restano collegate su ogni schermo.
- Il livello è mosso da una funzione pura: dato il tempo, dice dove sono piste e riquadri. Si prova
  senza browser.
- **Verso la fotografia**, se approvato, basta la transizione del browser tra le due pagine: la scheda
  sotto resta ferma e la carta nuova si scopre dall'alto con il rotolo. L'ingresso dei post-it è quello
  esistente. Dove non è supportata si vede solo l'ingresso.
- React decide solo quando montare e smontare il livello, non ridisegna a ogni fotogramma.
- La fotografia passa i dati dei progetti a `/software` con un appunto usa e getta in `sessionStorage`:
  la scheda compare subito, già montata. Un link aperto da fuori ha il suo ingresso normale.
- Tornando con "indietro" su una fotografia lasciata coperta (cache del browser) il livello si toglie
  subito. Se qualcosa va storto si toglie comunque dopo 3 secondi.
- **Prova isolata del 25/12/2026, superata.** Passaggio di 2,2 s su due pagine nude:

  | Motore | Telefono 390×750 | Computer 1280×800 |
  | --- | --- | --- |
  | Chromium | 60 fotogrammi al secondo | 60 |
  | Chromium, processore rallentato 4 volte | 50, peggiore 83 ms | 48, peggiore 67 ms |
  | WebKit, senza scheda grafica | 40, peggiore 75 ms | 42, peggiore 83 ms |

  Su un telefono vero va ancora provato. Cosa ha insegnato:
  - ogni pista si disegna una volta sola, aggiungendo solo il pezzo nuovo; si spengono tutte insieme
    negli ultimi 0,55 s;
  - per non vedere uno stacco, `/software` disegna la scheda subito, senza aspettare altri file, e il
    browser non mostra la pagina prima: `blocking="render"` sullo script. Vite toglie quell'attributo,
    quindi il template riceve l'opzione di pagina `renderBlocking`.

- **Pagina vera, 26/12/2026.** L'ultimo fotogramma del passaggio e il primo di `/software` sono
  identici (0 pixel diversi in Chromium e WebKit): mentre le piste si raffreddano compare sopra di loro
  la scheda vera. Nessun fotogramma vuoto con 40 e 250 ms di rete.

  | Motore | Telefono | Computer |
  | --- | --- | --- |
  | Chromium | 59 fotogrammi al secondo | 57 |
  | Chromium, processore rallentato 4 volte | 40, peggiore 100 ms | 40, peggiore 117 ms |
  | WebKit, senza scheda grafica | 18 | 20 |

  Rispetto alla prova isolata pesa il menu di carta che si richiude nello stesso momento, nei primi
  0,6 s. Va provato su un telefono vero.

### Titoli, link condivisi, mappa del sito

Il worker deve conoscere i progetti pubblicati, che cambiano senza deploy. Serve un piccolo aggancio
nel template: una raccolta può dichiarare **le sue pagine**.

| Voce facoltativa | Cosa fa |
| --- | --- |
| `pageFile` | la pagina costruita da servire: `/software.html` |
| `pagePaths` | gli indirizzi che le appartengono: `/software` e `/software/<nome>` |
| `pages(doc)` | `[{ path, title, description, photo }]` per il documento pubblicato |

- Il worker del template serve quelle pagine con titolo, descrizione, immagine e indirizzo giusti,
  risponde 404 per quelle che non ci sono e le aggiunge a `/sitemap.xml`.
- Se il documento non si legge, la pagina esce com'è stata costruita: un errore del cloud non diventa
  un 404. La mappa del sito in quel caso continua a elencare album e pagine fisse.
- Immagine del link: la prima foto del progetto. Senza foto, e per `/software`, un'immagine della
  scheda generata come quella della carta (`og:build`).
- Descrizione di `/software`: la riga sotto il nome.
- `wrangler.json`: `/software` si aggiunge a `run_worker_first`.
- Una raccolta che non dichiara pagine si comporta come oggi.
- Le pagine pubbliche leggono una raccolta, pubblicata o in bozza, con due funzioni nuove di
  `src/api`: `fetchCollection` e `collectionPhotoUrl`.

### Anteprima

`previewPath: '/software'` accende il pulsante Anteprima nella parte Software. Con `?preview=1` la
pagina legge la bozza e le foto in attesa, dietro Access come per gli album, e non finisce nei motori
di ricerca.

## Casi particolari

- **Nessun progetto:** scheda con i chip decorativi e, al posto dell'elenco, "Nessun progetto per ora".
- **Dati non raggiungibili:** scheda e menu funzionano; l'elenco mostra l'errore e "Riprova".
- **Nessun progetto in evidenza:** chip decorativi sulla scheda, elenco completo sotto.
- **Titolo lungo (40 caratteri):** il carattere si riduce e va a capo, senza uscire dal chip.
- **Foto senza didascalia:** testo alternativo "Immagine di <titolo>".
- **Link a un progetto eliminato:** "Progetto non trovato", con il rimando all'elenco.
- **Zoom al 200% e schermi bassi:** stesse prove della carta; i tre chip stanno in fila e crescono con
  lo spazio, senza i due decorativi.
- **Foto che non si carica:** "Immagine non disponibile.", con la sua didascalia.

## Cosa si toglie

Tutto resta nella storia di git.

- `content/projects/` (vuota), `scripts/build-projects.js`, le anteprime Markdown
  (`projects-preview*`, `preview-projects.js`), `docs/software-content.md`.
- I vecchi file della pagina: `SoftwareIndex`, `SoftwareProject`, `ProjectCover`, `project-*.js`,
  `software-pages.css`, `custom/pages/software-project.html`.
- La vecchia home Software in `custom/landing/`, che oggi nessuno vede perché `/` rimanda alla
  fotografia. Resta il test di quel rimando.
- Le prove QA che usavano questi file vengono spostate sulla pagina nuova, non solo tolte.

Le bozze in `docs/drafts/software-projects/` restano: servono per copiare i testi in dashboard.

## Prove

- **Fotografia invariata:** test di oggi e confronto degli screenshot di carta, menu e album prima e
  dopo, su telefono e computer.
- **Menu:** quello di carta identico a oggi; quello a scheda con tastiera, Esc, ritorno del fuoco, riduzione movimento.
- **Pagina:** 0, 1, 3 e molti progetti; titoli al limite; errore di rete; filtri; "indietro"; link
  diretto; accessibilità automatica (axe).
- **Worker:** titolo, immagine e indirizzo per progetto, 404, documento illeggibile, mappa del sito.
- **Passaggio:** Chromium e WebKit nei due sensi, "indietro" del browser, riduzione movimento, rete
  lenta, fluidità.
- **Prima della PR:** screenshot della pagina vera con i progetti di prova. **Su staging:** Davide
  prova con i progetti creati nella parte 1.

## Ordine

1. Prova isolata del passaggio animato.
2. PR nel template: pagine delle raccolte.
3. Nel sito: menu condiviso, poi scheda, elenco, pagina del progetto, anteprima, passaggio, pulizia.
4. Ultimo commit: la voce Software del menu diventa un link.
5. PR verso `staging`, prova, poi `main`.

Prima di mandarla su `main` i progetti veri vanno inseriti e pubblicati nella dashboard del sito
online: staging ha un archivio separato.

## Scelte mie, da correggere se non vanno

- "Carta n. 03" per Software, perché la 02 è Contatti.
- Il posto libero sulla scheda mostra un chip tratteggiato.
- Il pallino del linguaggio ha i colori di GitHub per i linguaggi noti, neutro per gli altri. È
  l'unica cosa scritta nel codice.
- Niente foto a schermo intero nella pagina del progetto.
- La vecchia home Software si toglie.
