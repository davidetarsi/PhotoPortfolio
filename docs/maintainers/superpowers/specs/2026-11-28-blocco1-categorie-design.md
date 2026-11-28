# Blocco 1 — Categorie di album e album in evidenza

Data: 28/11/2026. Stato: approvato da Davide il 28/11/2026.
Riguarda due repository: `PhotoPortfolioTemplate` (dati e dashboard) e `PhotoPortfolio` (il sito).

## Perché

Il sito ha quattro album, che in realtà sono sezioni: Sport, Eventi, Viaggi e Notturne, con 30–40 foto ciascuno. Davide vuole dividerli in tanti album-progetto (per meta, per sport, per contesto) e raggrupparli in categorie. Le categorie non sono ancora decise e cambieranno nel tempo. Con il sito finito, il suo lavoro sarà soprattutto gestire dalla dashboard album, foto, categorie, l'appartenenza di ogni album e gli album in evidenza, senza toccare il codice.

Chi apre il portfolio deve vedere subito delle foto. Per questo la carta di `/fotografia` mostra pochi album scelti, come post-it che aprono direttamente le foto, e non un livello intermedio di sezioni. Le categorie servono a orientarsi nel catalogo sotto la carta.

## Obiettivi

- Categorie gestite dalla dashboard: crea, rinomina, riordina, elimina. Ogni categoria ha un nome e un contrassegno scelto tra 8.
- Ogni album appartiene a una categoria oppure a nessuna. Mai a due.
- Ogni album può essere "in evidenza": al massimo 5 in tutto il sito, indipendentemente dalla categoria.
- Categorie ed evidenza seguono la stessa bozza degli album: modifica, anteprima, pubblicazione.
- Sul sito: i post-it sulla carta sono gli album in evidenza. Il catalogo ha i filtri *Tutte* più una voce per ogni categoria, ognuna con il proprio indirizzo.
- Gli indirizzi già condivisi `/sport`, `/viaggi` ed `/eventi` continuano a funzionare quando non sono più album.

## Non obiettivi

- Foto condivise tra più album: una foto in due album si carica due volte, come oggi. Spiegato e deciso il 28/11: lo spazio occupato è trascurabile e la pubblicazione resta semplice. Un pulsante "Copia in un altro album" può arrivare più avanti, fuori da questo blocco.
- Un livello "sezione → album" nella finestra della carta. Avrà senso con 4–5 album per categoria; le categorie di oggi serviranno anche lì.
- Una legenda delle categorie sulla carta: il post-it mostra contrassegno e nome della categoria, quindi non serve. Resta un'aggiunta possibile più avanti.
- Modelli di visualizzazione del template: home e album del template non cambiano aspetto in questo blocco.
- Scala tipografica e breakpoint (U3/U4): si fanno dopo, sui contenuti veri.

## Cosa non deve succedere

- Che il sito torni a divergere dal template sui file della dashboard: tutto ciò che è dashboard e dati sta nel template.
- Che un fork del template senza categorie veda in dashboard una schermata che non cambia nulla sulle sue pagine.
- Che eliminare una categoria faccia sparire album o foto.
- Che rinominare una categoria rompa i link già condivisi a un filtro.
- Che la carta resti vuota perché nessun album è ancora in evidenza.

## Approcci considerati

- **A. Nel template, come funzione generale** — scelto. Dati, controlli, dashboard e API pubblica nel template; aspetto e significato visivo nel sito. Costa una PR del template e una sincronizzazione, ma il sito non tiene modifiche proprie ai file della dashboard.
- **B. "Campi extra" configurabili nel template.** Scartato: le categorie sono un elenco con le sue operazioni (crea, rinomina, elimina), non un campo. Andrebbero costruite a parte comunque, con più lavoro e nessun vantaggio.
- **C. Solo nel sito, modificando i file della dashboard.** Scartato: è proprio la divergenza che ha reso costosa la sincronizzazione del 28/11.

Sono state valutate anche un elenco fisso di categorie nel codice e contrassegni assegnati automaticamente per ordine. Davide ha scelto categorie gestite dalla dashboard e contrassegni scelti da lui.

## Il confine tra template e sito

**Template:** formato dei dati, controlli, bozza e pubblicazione, riepilogo delle modifiche, schermate della dashboard, API pubblica per le pagine personalizzate, testi in inglese e italiano, documentazione. Le pagine pubbliche del template non cambiano. Nella dashboard le categorie sono **spente per impostazione predefinita** e si accendono con una riga di configurazione.

**Sito:** accende le categorie e decide cosa significano sullo schermo:
- carta con i post-it;
- filtri del catalogo e loro indirizzo;
- 8 abbinamenti colore + simbolo da carta nautica per i contrassegni 1…8;
- reindirizzamento degli indirizzi vecchi.

## Template

### Dati

Le categorie stanno nello stesso file degli album, `_data/albums.json` (bozza: `DRAFT.albums`). Così eliminare una categoria e togliere la categoria ai suoi album è un unico salvataggio, coerente, e album e categorie si pubblicano insieme.

```jsonc
{
  "categories": [
    { "slug": "sport", "title": "Sport", "marker": 1 }
  ],
  "albums": [
    {
      "slug": "calcio-2026",
      "title": "…",
      "description": "…",
      "coverName": "…",
      "category": "sport",
      "featured": true
    }
  ]
}
```

- `categories` è facoltativo; se manca vale `[]`. L'ordine dell'array è l'ordine dei filtri.
- `slug` della categoria nasce alla creazione, dal titolo, con le stesse regole degli slug degli album, e non cambia se la si rinomina. È la parte stabile dell'indirizzo del filtro.
- `marker` è un intero da 1 a 8, unico tra le categorie: in tutto possono esistere al massimo 8 categorie.
- `category` è facoltativo; `null` o assente vuol dire "nessuna categoria". `featured` è facoltativo; se assente vale `false`.
- Un `albums.json` di oggi, senza questi campi, resta valido così com'è.

### Controlli (`validateAlbumsShape` in `src/shared/content-rules.js`)

- Ogni categoria ha uno slug valido e unico, un titolo non vuoto (lunghezza massima a scelta di chi implementa, sullo stile dei titoli degli album) e un `marker` intero da 1 a 8, non ripetuto.
- `album.category`, se presente e non `null`, deve essere lo slug di una categoria esistente.
- `album.featured`, se presente, è un booleano. Gli album con `featured: true` sono al massimo 5.
- Sono controlli sia del Worker al salvataggio della bozza sia della dashboard prima di salvare, come già oggi per gli album.

### Bozza, pubblicazione e riepilogo

- La bozza degli album trasporta anche `categories`. Il salvataggio passa dallo stesso endpoint (`PUT /api/admin/draft/albums`) e dagli stessi controlli.
- `diffDraft` (`src/worker/draft-diff.js`) oggi confronta gli album uno per uno, quindi un cambio di categoria o di evidenza risulta già come "album modificato". Va aggiunto il confronto delle categorie: aggiunta, eliminazione, rinomina, nuovo ordine, ognuna con il suo testo in "Cosa cambia pubblicando".
- La pubblicazione copia `albums.json` così com'è: nessun file nuovo da spostare.

### Dashboard

Le parti seguenti compaiono solo con le categorie accese.

- **Accensione:** una chiave in `config/admin.config.js`, per esempio `categories: true`. Spenta, o assente, nel template.
- **Schermata *Categorie*:** una voce in più nella navigazione, accanto ad Album, Messaggi e Sito.
  - Elenco in ordine, con contrassegno e numero di album.
  - **Crea:** titolo e contrassegno. La creazione propone solo i contrassegni liberi; con 8 categorie la creazione è disattivata e lo dice.
  - **Rinomina:** cambia solo il titolo; lo slug resta.
  - **Riordina:** frecce e trascinamento, come per gli album.
  - **Elimina:** conferma che dice quanti album restano senza categoria; nessun album viene toccato oltre a questo.
- **Scheda dell'album:**
  - menu "Categoria", con *Nessuna* più le categorie in ordine;
  - interruttore "In evidenza". Con 5 album già in evidenza, attivarne un sesto viene rifiutato con un messaggio che lo spiega. La dashboard non sceglie mai da sola quale album togliere.
- **Galleria degli album:** il contrassegno della categoria e un segno per gli album in evidenza, così si vede tutto a colpo d'occhio.
- **Contrassegni nella dashboard:** 8 colori neutri numerati, presi dai token della dashboard (`src/dashboard/styles/tokens.css`). Nella dashboard non ci sono simboli né riferimenti alla carta nautica.
- **Testi:** tutte le etichette nuove in `config/texts.config.js` e `config/texts.it.js`, con le stesse chiavi (il test di parità lo verifica).

### API pubblica

- Le pagine personalizzate ricevono, per ogni album, `category` e `featured` in quello che oggi restituiscono `resolveAlbums` e `albumsToCards`.
- L'elenco delle categorie pubblicate è disponibile tramite un export pubblico nuovo, documentato in `docs/slots.md`.
- I nomi esatti degli export sono scelta di chi implementa, nello stile di quelli esistenti.

### Documentazione del template

- `CUSTOMIZING.md`: come accendere le categorie.
- `docs/upgrading.md`: le categorie esistono; `albums.json` vecchio resta valido; le pagine del template non le mostrano ancora.

## Sito

### Accensione

`config/admin.config.js` del sito accende le categorie.

### Carta (`custom/photography/composition/`)

- I post-it sono gli album con `featured: true`, nell'ordine degli album, al massimo 5.
- Se nessun album è in evidenza, la carta mostra i primi 3 album come oggi. **Scelta di chi ha scritto questo documento**, per non avere mai una carta vuota.
- `photography-layout.config.js` passa da 3 a 5 posizioni; `maxVisible` diventa 5. Le due posizioni nuove vanno scelte guardando la carta a 390 e 1440 px, senza coprire titolo, bussola e attribuzione (le aree riservate esistenti).
- Ogni post-it porta il contrassegno della sua categoria **e il nome della categoria in piccolo** (per esempio `▲ Sport`), così il post-it si spiega da solo senza legenda. Deciso con Davide il 28/11. Nessun contrassegno se l'album non ha categoria.

### Catalogo (`custom/photography/SeriesList.jsx`)

- **Filtri:** sopra l'elenco, *Tutte* più le categorie in ordine. Ogni voce è un link con il proprio indirizzo, `/fotografia?categoria=<slug>`; *Tutte* è `/fotografia`. Ogni voce mostra il contrassegno della categoria.
- **Cambio filtro:** senza ricaricare la pagina, aggiornando l'indirizzo, in modo che Indietro e Avanti funzionino e che il link si possa copiare.
- **Indirizzo con categoria:** aprire `/fotografia?categoria=sport` mostra già il catalogo filtrato. La carta resta in cima come sempre.
- **Categorie vuote:** quelle senza album pubblicati non compaiono tra i filtri. **Scelta di chi ha scritto questo documento.**
- **Categoria inesistente nell'indirizzo:** vale *Tutte*, senza errore.
- **Album senza categoria:** compaiono solo in *Tutte*.
- **Stampe del catalogo:** ognuna porta il contrassegno della categoria.
- **Finestra dell'album:** aprire un album da un catalogo filtrato e chiuderlo riporta allo stesso filtro, con il focus sulla stampa da cui era partito. È il comportamento attuale di `useAlbumNavigation`, che va mantenuto.

### Contrassegni della carta nautica

8 abbinamenti colore + simbolo nello stile della carta (boe, fari, segnali), nel design system personale (`custom/design-system/`). I colori sono token: Stylelint vieta valori fuori dai file di token. I simboli sono SVG in linea. I colori devono rispettare il contrasto minimo sul fondo della carta e del catalogo. Il disegno degli 8 abbinamenti si sceglie insieme a Davide guardandoli, prima di chiudere il blocco.

### Indirizzi vecchi

- Un elenco nel sito associa i vecchi slug di album agli slug di categoria. All'inizio: `sport → sport`, `viaggi → viaggi`, `eventi → eventi`, da aggiornare se Davide chiama le categorie in modo diverso.
- **Quando agisce:** solo se lo slug **non** è più un album pubblicato. Finché l'album `sport` esiste, `/sport` apre l'album, come oggi.
- **Come:** dal lato del sito, nella pagina fotografia. Quando l'album richiesto dall'indirizzo non esiste ed è nell'elenco, sostituisce l'indirizzo con quello del catalogo filtrato, senza aggiungere una voce alla cronologia. **Scelta di chi ha scritto questo documento**: non richiede modifiche al Worker del template.
- **Limite:** il server risponde comunque 404 a `/sport`, perché l'album non esiste; per i motori di ricerca un redirect lato server sarebbe migliore. Se servirà, si aggiunge una Redirect Rule dal pannello Cloudflare, senza codice.

## Punti delicati nel codice di oggi

Il codice attuale tratta `albums.json` come "l'elenco degli album". Senza questi accorgimenti le categorie andrebbero perse al primo salvataggio:

- `setAlbums` (`src/dashboard/api/drafts.jsx`) salva `{ albums }`. Ogni salvataggio deve portare con sé anche `categories`: riordino, creazione ed eliminazione di album, modifica di titolo o copertina. Un test lo verifica: si riordinano gli album e le categorie restano.
- `GET /api/admin/draft` (`src/worker/draft-routes.js`) restituisce `albums` ma non le categorie: deve restituirle.
- `fetchAlbums` (`src/providers/data.js`) restituisce l'array degli album, sia in produzione sia nell'anteprima (`PREVIEW`). Le categorie devono arrivare per la stessa strada, anche in anteprima, così l'anteprima della dashboard mostra filtri e post-it della bozza.
- Ovunque un album viene ricostruito campo per campo (creazione in `src/dashboard/features/albums/new-album.js`, modifica dei dettagli, riordino), `category` e `featured` vanno conservati.
- Gli album di partenza (`config/albums.config.js`, usati quando R2 non ha ancora `albums.json`) restano senza categorie: va bene, vale la regola della carta senza album in evidenza.
- Gli slug delle categorie compaiono solo nel parametro `?categoria=` e non entrano in conflitto con gli slug degli album o con le pagine.

## Ordine del lavoro

1. **Template**, ramo dedicato: dati e controlli, bozza e riepilogo, dashboard, API pubblica, testi, documentazione. I test devono passare con il preset inglese e con quello italiano.
2. **Sincronizzazione** del sito con il template, PR verso `staging`.
3. **Sito**, ramo dedicato da `staging`: accensione, carta, filtri, contrassegni, indirizzi vecchi. PR verso `staging`, prova da parte di Davide, poi `staging → main`.

## Verifica

- Test unitari per controlli, riepilogo, schermate della dashboard (creazione, rinomina, eliminazione con album, limite di 5, limite di 8), filtri del catalogo (indirizzo, Indietro/Avanti, categoria inesistente) e reindirizzamento degli indirizzi vecchi.
- Lint e Prettier puliti, `npm run ci:build` verde.
- Nel browser, a 390 e 1440 px: carta con 0, 3 e 5 album in evidenza; filtri; apertura e chiusura di un album da un filtro; dashboard con le categorie accese e spente.

## Lasciato a chi implementa

- Nomi esatti di export, componenti e chiavi dei testi, nello stile del codice esistente.
- Lunghezza massima del titolo di una categoria.
- Le due posizioni nuove dei post-it, verificate nel browser.
- Dove mostrare esattamente il contrassegno nella galleria della dashboard.

## Da riportare nel template dopo questo blocco

Annotato per i prossimi giri, su richiesta di Davide:

- La configurazione guidata del template (`npm run setup`) chiede se accendere le categorie.
- I 3–4 modelli di visualizzazione standard del template, quando verranno fatti, devono saper mostrare categorie ed evidenza. Saranno loro ad accendere le categorie per chi li usa, insieme alla dashboard.
