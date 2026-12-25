# Pagina pubblica Software

Parte 2 di 2, dopo `progetti-dashboard.md`. Bozza del 25/12/2026, da approvare. Ramo del sito
`feat/pagina-software`, più un piccolo ramo del template.

## Perché

I progetti si gestiscono già dalla dashboard, ma il sito non li mostra. La pagina Software deve
raccontarli con la stessa logica della fotografia: una scheda a circuiti al posto della carta, i chip
al posto dei post-it, l'elenco al posto delle serie, la pagina del progetto che si apre come un album.

## Cosa comprende

- La pagina `/software`: scheda, elenco con i filtri, pagina del progetto.
- **Il menu**, che si apre come quello della fotografia ma fatto a scheda elettronica.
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
| **Due pagine separate, con la transizione del browser** (consigliata) | Ogni pagina scarica solo il suo codice; la fotografia non si tocca; dove non è supportata si cambia pagina normalmente | L'animazione parte da un'immagine della pagina vecchia, quindi i chip non si girano uno a uno prima di uscire |
| Un'unica applicazione React con le due viste | Animazione libera, elemento per elemento | Va riscritto l'avvio della fotografia (indirizzi, album, caricamenti) e chi guarda le foto scarica anche il software |
| Copertura animata in JavaScript, poi cambio pagina | Funziona ovunque | Il cambio pagina aspetta l'animazione; "indietro" va gestito a mano |

La transizione tra pagine diverse (`@view-transition`) è in Chrome dalla 126, Safari dalla 18.2 e
Firefox dalla 162 (dati MDN, 25/12/2026).

## Cosa si vede

Aspetto approvato sulla prova "D · La scheda madre". Il menu a scheda è nuovo e va approvato.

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
- In fondo solo il pulsante GitHub, preso dai link del sito in dashboard. Senza quel link non c'è.

### La pagina del progetto

- Si apre sopra la scheda come un album, con indirizzo proprio `/software/<nome>`. "Indietro", Esc,
  × e clic fuori la chiudono, e si torna al punto di prima.
- Dall'alto: categoria, titolo, descrizione, linguaggio e tecnologie, link (sito, store, GitHub) solo
  se ci sono, poi i blocchi di testo e foto nell'ordine della dashboard.
- Un progetto senza blocchi mostra solo la parte alta.
- Un indirizzo che non esiste dice "Progetto non trovato" e risponde 404.

### Il menu

Stessa apertura della fotografia, con gli stessi tempi: il pannello sale dal basso in 0,52 s mentre la
metà alta si spiega in 0,81 s; in chiusura si ripiega e poi scende, 0,62 s in tutto.

| Fotografia | Software |
| --- | --- |
| Foglio di carta | Due schede scure con il bordo oro |
| Strappo in alto | Fila di piedini dorati, con la tacca di un connettore |
| Piega nella carta | Cavo piatto ramato che unisce le due schede e fa da cerniera |
| Barra blu accanto alla pagina attuale | Una pista collega le voci; quella attuale ha una spia che si accende ad apertura finita |

- Le voci sono le stesse, nello stesso ordine: Software, Fotografia, Contatti.
- Con "riduzione movimento" compare già aperto, come oggi.

### Il passaggio tra le due pagine

- Dal menu, scegliendo l'altra pagina: la nuova si apre in un cerchio che parte dal pulsante del menu
  (rosa dei venti o chip) e copre lo schermo in circa 0,9 s. Poi i chip o gli album entrano con la
  loro animazione.
- Il pulsante del menu sta nello stesso punto nelle due pagine: la rosa si trasforma nel chip.
- Solo tra `/fotografia` e `/software`. Verso Contatti, un album o un progetto si cambia pagina come
  oggi. Con "riduzione movimento" non c'è animazione.

## Come

### Menu condiviso

La logica di `AtlasMenu` esce da `PhotoAtlas.jsx` e diventa un componente solo,
`custom/navigation/SiteMenu.jsx`, con un `material`: `paper` o `board`. Piega, tempi, tastiera e
chiusura restano scritti una volta, quindi i due menu non possono divergere. Ogni materiale ha solo il
suo CSS. Piedini, cavo e pista sono decorazioni CSS, invisibili ai lettori di schermo.

### Pagina

| File | Compito |
| --- | --- |
| `custom/software/entry.jsx` | avvio: legge i dati e disegna la pagina |
| `custom/software/data/public.js` | documento pubblicato o, in anteprima, la bozza; indirizzi delle foto |
| `custom/software/board/` | scheda, chip, sfondo, pulsante del menu |
| `custom/software/ProjectList.jsx` | elenco e filtri |
| `custom/software/ProjectOverlay.jsx` | pagina del progetto, su `PersonalDialog` |
| `custom/navigation/page-transition.css` | il passaggio animato, incluso nelle due pagine |

- Lo sfondo a circuiti della prova diventa due file SVG fissi, computer e telefono.
- La cronologia degli album (`createAlbumHistory`) riceve come opzioni indirizzo di base e nome dello
  stato, e serve anche ai progetti. I test di oggi degli album devono passare senza modifiche.
- Il filtro nell'indirizzo si condivide allo stesso modo.
- I testi dei progetti sono sempre testo, mai HTML.

### Il passaggio, con i ruoli di React separati

- React non anima il cambio pagina: lo fa il browser, da CSS. React sa solo se la pagina è pronta e se
  l'ingresso è in corso, come già per la carta (`useEntrance`).
- Lo sfondo di ogni pagina (mare o scheda) sta nell'HTML e nel CSS iniziali, prima di React: il
  cerchio non si apre mai su una pagina bianca.
- La transizione si accende solo tra le due pagine principali, negli eventi `pageswap` e `pagereveal`.
- **Primo passo del lavoro:** una prova isolata su Chromium e WebKit. Se il risultato non convince,
  mi fermo e te lo mostro prima di costruirci sopra.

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
- **Zoom al 200% e schermi bassi:** stesse regole e stesse prove della carta.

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
- **Menu:** stessa sequenza nei due materiali, tastiera, Esc, ritorno del fuoco, riduzione movimento.
- **Pagina:** 0, 1, 3 e molti progetti; titoli al limite; errore di rete; filtri; "indietro"; link
  diretto; accessibilità automatica (axe).
- **Worker:** titolo, immagine e indirizzo per progetto, 404, documento illeggibile, mappa del sito.
- **Passaggio:** Chromium e WebKit nei due sensi, "indietro" del browser, riduzione movimento, browser
  senza supporto.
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
