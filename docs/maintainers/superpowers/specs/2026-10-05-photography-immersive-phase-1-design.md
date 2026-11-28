# Atlante fotografico immersivo — documento fondativo della Fase 1

**Data:** 2026-10-05. **Stato:** direzione confermata da Davide; scrittura dei piani
ed esecuzione locale sequenziale autorizzate il 2026-10-05. F1.1–F1.5 implementate
e revisionate; QA tecnica locale verde, approvazione visiva ancora aperta. Avanzamento nel
[registro F1.1–F1.5](../../qa/2026-10-05-photography-f1-progress.md).
**Repository:** `PhotoPortfolio`, non `PhotoPortfolioTemplate`.
**Roadmap:** [Atlante fotografico immersivo](../../roadmaps/2026-10-05-atlante-fotografico-immersivo.md).

## 1. Intento e risultato atteso

Chi arriva nella sezione fotografica vede la carta, riconosce Davide dal cartiglio,
capisce dove si trova il menu e sceglie una serie. La scheda non occupa spazio prima
della scelta. L'esplorazione resta possibile con mouse, touch, tastiera e lettore
di schermo; nessun album dipende esclusivamente dalla lettura della mappa.

La revisione è architetturale: modifica la relazione tra shell, navigazione e stato
di selezione. Si mantiene React + Vite multipagina e il design system personale
esistente; non serve un router SPA o uno store globale.

## 2. Decisioni confermate e confini

1. Il cartiglio con nome e bio rimane; la barra nera superiore viene rimossa soltanto
   dalla pagina fotografica.
2. La bussola diventa un pulsante, con testo permanente «Menu». Il disegno interno
   resta decorativo, il pulsante è HTML con nome accessibile.
3. Carta a tutta larghezza e almeno all'altezza disponibile della finestra, senza
   cornice esterna. La pagina può crescere se il contenuto lo richiede.
4. Nessuna serie selezionata inizialmente. Il pannello editoriale si apre su richiesta
   come scheda dal basso, su mobile e desktop nella prima versione.
5. Le piccole stampe delle serie sulla carta restano. «Senza anteprime all'arrivo»
   riguarda il pannello editoriale inferiore, non l'eliminazione delle copertine.
6. Adriatico/Marche guida la composizione; la geografia reale viene nella Fase 2.
7. Software resta la home `/`; link di sezione `/software`, `/fotografia`, `/about`.
   About contiene i contatti; non creare una pagina Contacts.

Non cambiare galleria/lightbox, contenuti pubblicabili, Worker, API, R2, Terraform,
secret, CSP, rotte o dipendenze. Non trasformare questo design personale in un
default del template. Non estendere ancora il menu nella bussola alle altre pagine.

## 3. Composizione e comportamento responsive

Lo sfondo cartografico raggiunge i bordi della finestra. Restano palette, cartiglio,
texture sobria e tipografia editoriale; rimuovere cornice e margini esterni non
implica avvicinare i controlli ai bordi del telefono.

- Usare un'altezza minima adattiva alla finestra, con fallback per unità viewport
  dinamiche e margini per le safe area; non richiedere l'API Fullscreen del browser.
- Evitare altezza fissa, blocco permanente dello scroll, testi tagliati o riduzione
  dell'intero desktop per farlo entrare nel telefono.
- Mantenere il cartiglio in flusso leggibile. La bussola deve avere una zona dedicata
  o spazio riservato: non può coprire fotografie, testo o focus quando cambia altezza.
- Il footer, se conservato, resta dopo la carta nel normale flusso: non deve occupare
  una fascia fissa sopra la mappa o venire cancellato su altre pagine.
- L'eventuale hero configurato non deve introdurre un'altra grande anteprima aperta
  all'arrivo: nella Fase 1 non renderlo nell'atlante, senza cancellare il valore dalla
  configurazione o sostituirlo con la copertina di una serie.
- I breakpoint esistenti 44rem e 64rem e il caso di altezza ≤520px sono una baseline
  da rivalutare, non requisiti da preservare contro la leggibilità. Registrare nel
  piano e nel report ogni cambiamento effettivo delle soglie.

## 4. Navigazione nella bussola

Il pulsante «Menu» è visibile anche mentre i dati si caricano, in stato vuoto e in
errore. Apre un pannello con link reali Software, Fotografia e About; indicare la
sezione attuale. Il cartiglio include un collegamento chiaramente nominato alla
home `/`, con nome visivo invariato.

Il menu usa un elenco leggibile, non un menu radiale o lettere cliccabili nei punti
cardinali. Conservare nell'interfaccia aperta un comando «Tutte le serie» che porta
all'elenco completo; sulla carta rendere riconoscibile anche tale accesso, senza
richiedere di conoscere in anticipo il contenuto del menu.

Fuori Fotografia la navigazione attuale resta. Estrarre le destinazioni in un solo
modulo personale condiviso prima di introdurre il menu React: evitare due elenchi
hardcoded che divergeranno nel tempo. Non cambiare il contratto degli slot generici
per risolvere un'esigenza di questa singola pagina.

La pagina fotografica non deve montare due navigazioni principali e non deve
nascondere via CSS link ancora raggiungibili da tastiera. La sostituzione è esplicita
nella sua entry/shell, con menu disponibile dal primo render e nel fallback di errore.

## 5. Selezione e scheda editoriale

Un solo proprietario dello stato locale governa gli overlay della pagina:

```text
closed
  ├─ Menu → menu
  ├─ Tutte le serie → series-list
  └─ Click su una serie → album(slug)

menu → collegamento di pagina / series-list / closed
series-list → album(slug) / closed
album(slug) → altro album tramite Prossima serie / closed
```

Questi sono stati concettuali del documento, non un'API già implementata. Non
introdurre una macchina a stati esterna. Menu, elenco e scheda non possono essere
aperti contemporaneamente; nessuna combinazione di booleani deve lasciarne due attivi.

La scheda contiene la visualizzazione editoriale esistente: copertina quando
disponibile, titolo, descrizione, «Apri l'album» e «Prossima serie» quando ci sono
più record. Next attraversa tutte le serie, senza aprire automaticamente un album
o spostare il focus a ogni cambio. «Apri l'album» resta un link reale `/${slug}`.

- All'ingresso lo stato è chiuso: eliminare sia la selezione automatica sia il
  fallback che ripiega sulla prima serie quando lo slug è nullo o non valido.
- Chiudere la scheda azzera la selezione. Non riaprire la prima serie al render.
- Il dialogo si apre dal basso, con altezza massima compatibile con la finestra,
  contenuto scorrevole e pulsante di chiusura raggiungibile anche in landscape.
- Niente drag gesture obbligatoria, snap point o animazione complessa nella Fase 1.
- Se la serie aperta viene rimossa dai dati, chiudere la scheda e tornare a un
  controllo valido; non mostrare silenziosamente un'altra serie.
- Nessuna persistenza, query string o modifica della history per l'anteprima in
  questa fase. I link agli album mantengono deep link/reload e comportamento del
  browser. Un requisito futuro sul Back che chiude la scheda richiede una decisione
  esplicita e test dedicati.

## 6. Tutte le serie e stati dei dati

I primi tre album possono restare sulla carta per contenere l'affollamento iniziale.
L'elenco completo contiene tutti gli album, compresi quelli già sulla carta; oltre
tre album non significa record nascosti. Conservare l'ordine fornito dai dati.

In questa fase le posizioni delle stampe sono compositive, non coordinate reali.
Non aggiungere campi geografici al seed o ai manifest R2. Non presentare profondità
e coordinate decorative come valori misurati; togliere eventuali numeri ambigui.

| Caso | Comportamento richiesto |
| --- | --- |
| Dati in caricamento | Cartiglio e navigazione disponibili; messaggio di stato; nessuna scheda inventata. |
| Zero serie | Stato vuoto leggibile, menu e accesso alle altre pagine conservati. |
| Una serie | Click apre la scheda; Next assente; chiusura torna alla carta. |
| Tre, quattro o otto serie | Carta non affollata; elenco completo raggiungibile; ogni album apribile. |
| Errore dati | Stato d'errore con Riprova; navigazione e identità conservate. |
| Cover assente/fallita | Fallback testuale; nessuna immagine rotta; non bloccare il link all'album. |
| Nuova cover dopo un errore | Nuovo tentativo di caricamento, senza errore memorizzato permanentemente. |
| Titoli/bio lunghi, anche senza spazi | A capo senza sovrapporre pulsanti o perdere contenuti. |
| Serie selezionata rimossa | Chiusura e focus su elemento ancora presente, senza selezionare un altro album. |

## 7. Accessibilità degli overlay

Menu, elenco completo e scheda usano lo stesso comportamento di dialogo modale,
riutilizzando una primitiva personale se presente o introducendone una piccola.

- Nome accessibile e titolo associato; focus iniziale su un controllo sensato.
- Tab/Shift+Tab restano nel dialogo; il contenuto retrostante non è interattivo
  mentre il dialogo è aperto.
- Chiusura con pulsante, Escape e click sul backdrop; click nel contenuto non chiude.
- Focus restituito all'apertura originale quando ancora presente; altrimenti alla
  bussola. Il passaggio elenco → scheda deve gestire anche il pulsante non più montato.
- Lock dello scroll solo mentre il dialogo è aperto, ripristinato alla chiusura e
  all'unmount, senza salto di pagina o cambio di larghezza dovuto alla scrollbar.
- Target principali almeno 44×44 CSS px, focus visibile, contrasto coerente con R2;
  testo e forma affiancano il colore per indicare selezione.
- Movimento ridotto rispettato; nessuna animazione necessaria per capire lo stato.

Il piano esecutivo deve scegliere e testare il meccanismo effettivo: la sola
presenza di `role="dialog"` non certifica focus, inerzia del fondo o tastiera.

## 8. Step di lavoro e responsabilità dei file

Questa è una specifica fondativa: definisce contratti e risultati, non sostituisce
un piano esecutivo con passi TDD e comandi per ciascun task.

| Step | File esistenti da considerare | Risultato indipendentemente verificabile |
| --- | --- | --- |
| F1.1 Shell/menu | `custom/photography/entry.jsx`, `custom/pages/fotografia.html`, `custom/navigation/nav-slot.js`, relativi test | Destinazioni condivise e menu nella bussola; navigazione preservata fuori Fotografia e durante tutti gli stati. |
| F1.2 Layout | `custom/photography/photo-atlas.css`, `AtlasArtwork.jsx`, `PhotoAtlas.jsx`, test CSS/shell | Carta fino ai bordi, cartiglio conservato, controlli leggibili, nessuna riserva di altezza per la barra rimossa. |
| F1.3 Scheda | `PhotoAtlas.jsx`, `PhotoAtlas.test.jsx`, primitive di `custom/ui/` | Stato iniziale chiuso, apertura/chiusura esplicita, un solo overlay, focus e scroll corretti. |
| F1.4 Serie/stati | `AlbumPrint.jsx`, test componente/entry, fixture isolate | Tutte le serie raggiungibili e matrice dati coperta. |
| F1.5 QA | `scripts/qa/public-pages-browser.js`, fixture/assertion correlate, preview `docs/design/r3/`, nuovo report QA | Percorsi reali verificati e confronto visivo aggiornato. |

Possibili nuovi componenti separano presentazione della bussola, contenuto del
menu e primitiva dialogo; l'elenco esatto dei file va fissato nel piano esecutivo
dopo verifica delle primitive disponibili. Non duplicare ownership dello stato
tra navigazione vanilla e componente React fotografico.

I test che richiedono prima serie selezionata, pannello in flusso sempre presente
e spazio riservato alla nav devono essere aggiornati rispetto a questa specifica,
non eliminati per far passare la suite. Le regressioni originali restano coperte
negli stati dove il pannello è ora aperto su richiesta.

## 9. Verifica e accettazione

Matrice minima: 320, 390, 768, 1024 e 1440 CSS px; landscape 844×390; punti ai lati
dei breakpoint effettivi. Sono casi di prova, non nuove soglie obbligatorie.

Verificare apertura/chiusura menu, elenco e scheda, Tab/Shift+Tab/Escape, ritorno
focus, Next, navigazione verso album e reload diretto. Coprire gli stati della
sezione 6, movimento ridotto e immagini fallite. Verificare zoom reale 200% e
reflow senza equipararli a una semplice finestra più stretta.

Comandi di regressione previsti, da eseguire durante l'implementazione:

```bash
npm test
npm run build
npm run qa:browser
```

Il harness browser va esteso con interazioni degli overlay: screenshot dell'ingresso
non dimostrano che le schede funzionino. Confermare assenza di regressioni su home
Software, indice/dettaglio, About e galleria. Le bozze locali restano fuori dalla
build pubblica. Preview sintetiche non sostituiscono la pagina reale.

**Fase 1 conclusa localmente solo quando:** requisiti coperti, test/build verdi,
QA browser registrata sul commit corretto, review tecnica favorevole e confronto
visivo approvato da Davide. Prove su telefono/VoiceOver e staging non effettuate
restano esplicitamente non verificate, senza certificazioni implicite.

## 10. Collegamento alla Fase 2 e decisioni rinviate

La Fase 1 non anticipa una costa georeferenziata. Mantiene componenti artwork e
stampe separati per poter introdurre in seguito la proiezione senza riscrivere
menu o scheda. Non fissare posizioni pixel come futura API geografica.

Restano aperti e tracciati nella roadmap: estensione precisa Adriatico/Marche,
fonte/scala/proiezione, serie multi-località o fuori area, zoom/pan, eventuale
pannello laterale desktop e navigazione integrata nelle altre pagine.

**Gate indipendenti:** bucket privati reali; protezioni configurate; eventuale
migrazione messaggi; verifica completa in staging. Questo design non chiude C2–C5,
non corregge automaticamente lo spostamento del footer sulla home Software e
non autorizza operazioni remote.
