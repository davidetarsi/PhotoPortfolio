# Fotografia — prima review visiva di ripresa

## Esito del primo batch

Aggiornamento successivo: la seconda UI standalone e i comandi album descritti
qui sono superati dalla [presentazione unica con URL proprio](2026-11-04-photography-canonical-album-overlay.md).
Il presente documento conserva l'evidenza del primo batch.

**Implementazione698534b approvata da Codex:** pulsanti foto nominati e
spaziatura tra azioni/griglia corretti. Le tabelle successive conservano i
riscontri iniziali: i due FAIL trattati non sono più lo stato corrente.

- Luna: RED reale2asserzioni semantiche fallite; GREEN39test mirati.
  Suite completa1862PASS/4skip,207filePASS/1skip, exit0 acquisito nel secondo
  run. Il primo log aveva già lo stesso riepilogo verde ma l'exit non era stato
  acquisito: il rerun duplicato era evitabile ed è dichiarato, non un test rosso.
  Gli output visuali sintetici UNVERIFIED non certificano una baseline pixel.
- Codex: review diff dei soli3file e verifica IAB senza ripetere i test CLI.
  A390×844 e1440×900: rolebutton, nome `Apri foto …`, popupdialog,
  gap misurato16px e nessun overflow orizzontale del documento.
- Invio mobile e Spazio desktop aprono il viewer; Escape restituisce il focus
  alla stessa foto. Il secondo Escape riporta all'album di origine nel catalogo,
  con URL/hash e focus corretti. Anche la pagina album autonoma espone i pulsanti.
- Mappa, composizione e griglia conservate. La shell autonoma resta scura e la
  sua rifinitura estetica è rimandata ad About/galleria, non introdotta di nascosto.
- Rilievo da isolare: in un percorso misto clic→Escape del menu il focus è stato
  osservato su BODY nel browser integrato; chiusura con Chiudi e percorso completo
  da tastiera restituiscono invece il focus alla bussola. Non attribuito a causa
  prodotto, non corretto speculativamente e non presentato come accettazione totale.

Prove finali locali: `/private/tmp/photo-visual-review-2E9b4x/after-checks.json`,
`mobile-album-after.jpg`, `desktop-album-after.jpg`, `desktop-standalone-after.jpg`
e `photography-current.jpg`. Log/unit report nella directory ignorata
`.superpowers/sdd/2026-11-04-photography-first-polish/`.
Preview lasciata aperta su loopback; override viewport ripristinato. Nessun push,
deploy, build, accesso VPS o accettazione di foto/font reali.

## Materiale iniziale

Preview demo locale, candidato `ee72b47`, browser integrato: desktop1440×900
e mobile390×844. Non è un audit completo, una prova Safari/device reale o una
decisione editoriale. Nessuna risorsa live/VPS modificata.

## Sintesi

La struttura approvata è presente: carta nel primo viewport, catalogo inline,
album diretto sovrapposto e visualizzatore nello stesso livello modale.
Il rischio concreto trovato è la semantica delle miniature cliccabili, non la
carta geografica. L'apertura/chiusura desktop e il catalogo mobile funzionano
nel percorso provato; non occorre ridisegnarli per iniziare.

## Riscontri per categoria

Gli item fuori dal percorso provato sono esplicitamente N/A, non PASS impliciti.
Le convenzioni di app native non sostituiscono le scelte web già approvate.

### Visual design

| Item | Verdetto | Evidenza | Gravità |
| --- | --- | --- | --- |
| Gerarchia testo, coerenza carta/overlay | PASS nel percorso osservato | Cartiglio, h2 album e superficie carta nei due viewport | — |
| Spaziatura comandi/foto | FAIL | Mobile: actions.bottom e grid.top entrambi269,1875px; CSS margin-bottom0. Anche desktop senza separazione | Minor |
| Touch target | PASS sul link misurato; altri N/A | Tutte le serie:115×44px, testo12px; non certifica tutti i target | — |
| Dialoghi/livelli e vista immagine ingrandita | PASS desktop | Album su carta oscurata, viewer sopra album; Escape in due passaggi | — |
| Stile della pagina album autonoma | FAIL rispetto alla continuità visiva | La stessa serie aperta come pagina usa shell scura invece della carta | Minor, rinviato alla fase About/galleria |
| Font leggibilità finale, colori semantici/stati, error colors, active/inactive, row spacing, microinteractions, excessive animation, RTL/LTR, grid8pt, notch/safe area, dark mode, pinch zoom, swipe, transition animation, empty state | N/A — needs testing o fuori scope | Font/asset definitivi, stati e dispositivi non accettati; nessuna nuova modalità richiesta | — |

### Accessibilità

| Item | Verdetto | Evidenza | Gravità |
| --- | --- | --- | --- |
| Semantica/azione delle foto | FAIL | Figure con tabindex0 ma role e aria-label assenti, esposte come container/immagine; `PhotoGrid.js` ha click/Enter/Space | Major |
| Focus management / focus non nascosto | PASS nel ritorno desktop osservato | Escape viewer→album→mappa ripristina il link originale e URL /fotografia, scrollY0 | — |
| Target minimo | PASS solo link catalogo | Rettangolo44px misurato; non esteso a tutti i controlli | — |
| WCAG AA complessivo, contrasti testo/UI, screen reader reale, color blindness, reduce motion, text200%, dark/light, switch control, thumb zone | N/A — needs testing | Nessun VoiceOver, device fisico, contrast audit o zoom reale in questa ricognizione | — |
| Accessible authentication, redundant entry | N/A | Nessuna autenticazione o form nel percorso | — |

### Contenuti

| Item | Verdetto | Evidenza | Gravità |
| --- | --- | --- | --- |
| Plain language / accuratezza della demo | PASS per le fixture | Demo dichiarata; nomi e album corrispondono al catalogo. Non sono contenuti editoriali approvati | — |
| UGC distinction, read/unread | N/A | Non sono superfici del percorso | — |
| Localizzazione e freshness editoriale | N/A — needs content | Italiano di lavoro e fixture; nessuna accettazione di testi o traduzioni | — |

### Navigazione

| Item | Verdetto | Evidenza | Gravità |
| --- | --- | --- | --- |
| Home accessibile, navigazione disponibile | PASS come affordance | Link nel cartiglio e bussola Menu; niente nuova barra obbligatoria | — |
| Max3tap / flow logico / posizione riconoscibile | PASS nel percorso demo | Catalogo→album→foto; titoli e URL della serie; non misura ogni percorso del sito | — |
| Back/close e deep link | PASS nei casi provati | Escape annidato, URL restituito, apertura pagina album autonoma funzionante | — |
| Android back, badge, scroll padding/safe area reali, status bar nativa | N/A | Non verificati su piattaforme fisiche; assenza di tab bar non è difetto del design approvato | — |

### Architettura informativa

| Item | Verdetto | Evidenza | Gravità |
| --- | --- | --- | --- |
| Titoli e gerarchia | PASS per le fixture | Carta→catalogo→album senza livelli aggiuntivi di raccolte | — |
| Critical info / minimal scrolling | PASS secondo decisione G08 | Carta nel viewport; catalogo completo sotto, richiesto esplicitamente. Meno stampe su mobile è fallback approvato | — |
| Categorie editoriali, ordinamento, filtri, timestamp, settings, checkout | N/A | Nessun nuovo controllo previsto; contenuti sintetici non validano tassonomia reale | — |
| F-pattern | N/A come regola universale | Cartiglio a sinistra e bussola in basso seguono la composizione già approvata | — |

## Tre priorità

1. Dichiarare le foto come pulsanti con nome d'azione e apertura dialogo,
   conservando clic, Enter/Spazio, ordine, immagini e focus.
2. Separare comandi e griglia nell'overlay con il token di spazio esistente.
3. Allineare la shell album autonoma solo nella fase About/galleria: nessuna
   riscrittura del template o nuova direzione grafica in questo primo batch.

Screenshot iniziali locali: `/private/tmp/photo-visual-review-2E9b4x/`
(`desktop-map.jpg`, `desktop-album.jpg`, `desktop-lightbox.jpg`,
`mobile-map.jpg`, `mobile-catalog.jpg`, `mobile-album.jpg`).
I contenuti sintetici non sono difetti del prodotto; la carta e la posizione
degli album restano editoriali e non indicano luoghi di scatto.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging.
