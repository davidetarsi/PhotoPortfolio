# R3A — Atlante fotografico: composizione e artwork

> Aggiornamento di direzione del 2026-10-05: la [roadmap dell'atlante immersivo](../../roadmaps/2026-10-05-atlante-fotografico-immersivo.md)
> e la [specifica fondativa Fase 1](../../superpowers/specs/2026-10-05-photography-immersive-phase-1-design.md)
> prevedono cartiglio conservato, rimozione della sola barra superiore fotografica,
> menu nella bussola, carta senza cornice e scheda aperta solo al click. La Fase 2
> introduce geografia reale Adriatico/Marche. Sono documenti di evoluzione, non codice
> già implementato: quanto segue descrive la baseline R3A precedente.

## Intento e autorità

Portare il sito personale verso il concept desktop/mobile fornito da Davide, mantenendo album reali, navigazione e lettura utilizzabili. R1 ha approvato la direzione, R2 ha centralizzato i temi; Davide ora richiede piano → un solo Luna 6 → review Codex. Questa richiesta autorizza l'esecuzione senza ulteriori round di approvazione del piano. Non trasforma il nuovo SVG in artwork finale approvato.

Riferimento locale: `/Users/davide/Downloads/photo_2026-09-30_10-54-20.jpg`, ispezionato il 2026-10-01. Non copiarlo né estrarre le sue fotografie. Confronto: carta avorio con mare/costa in basso a sinistra, batimetria discreta, rotta tratteggiata, nota d'identità con nastro, tre stampe distribuite, bussola decorativa, giornale di bordo sotto la carta. La nav rimane quella personale attuale, non si replica il falso menu del mockup.

## Decisione esecutiva

R3 è divisa in R3A fotografia e R3B Software, come ordine già previsto dalla roadmap. In questa esecuzione si completa soltanto R3A. Software desktop richiede una composizione da definire: non si chiude R3 intera. Font distribuiti, artwork definitivo, teaser, shell About/galleria e slug restano decisioni aperte.

Ricostruire un SVG vettoriale originale locale, non una mappa GIS e non una posizione geografica reale. Costa, curve, rotta, pin e bussola sono decorazione senza handler, link, tooltip o coordinate presentate come dati. Interazioni restano HTML. Non servono librerie GIS, UI kit, canvas o animazione.

## Architettura e adattamento

`PhotoAtlas` resta proprietario unico di selezione per slug e di Next. Estrarre `AlbumPrint` presentazionale per prima carta e lista; `AtlasArtwork` possiede solo SVG decorativo. Props pubbliche e URL restano invariati.

La carta contiene in flusso nota d'identità e apertura opzionale, poi i primi tre album. Non posizionare testi o controlli con coordinate assolute: una griglia può creare una disposizione irregolare con allineamenti e piccole rotazioni delle stampe, ma deve espandersi con titoli e bio lunghi. Soltanto artwork, nastro e bussola possono stare fuori flusso. Non troncare titoli o usare `overflow:hidden` per mascherare sovrapposizioni.

- Base <44rem: identità, hero e stampe in colonna; nessuna miniaturizzazione dell'intero desktop. CTA e giornale in flusso normale.
- Da 44rem: header e stampe in griglia a due colonne, terza stampa su riga successiva, carta che cresce coi contenuti.
- Da 64rem e viewport landscape con altezza >520px: disposizione ampia a tre colonne sfalsate. Se landscape breve (≤520px) o portrait, niente layout ampio: stampe in colonna. Nessuna altezza fissa sui contenuti.
- Primo pannello subito dopo la carta, PRIMA della lista delle serie aggiuntive. Quarta–ottava serie sempre selezionabile e collegata direttamente all'album. Next attraversa tutte le serie e fa wrap senza navigare né spostare focus a sorpresa.

Usare token R2 per testo, controlli, focus, dimensioni e spazi; colori supplementari limitati a decorazione. Focus visibile fuori dai bordi, selezione distinguibile anche senza colore. Target principali almeno44×44 CSS px, corpo16px e didascalie12px. Nessun testo significativo solo nell'SVG.

## Asset e stati

Conservare hero configurato come foto d'apertura (non attribuire una cover al sito), copertina reale di ogni album e anteprima del selezionato. Dichiarare aspect-ratio per evitare salti. Un URL immagine non caricabile deve dare fallback testuale: cover/anteprima «Copertina non disponibile», hero omesso o «Fotografia in evidenza non disponibile». Non lasciare icone rotte. Cambiando URL/slug il tentativo di caricamento deve essere resettato, senza memorizzare per sempre il fallimento precedente.

Zero, una, tre, otto serie; titoli lunghi anche senza spazi; errore dati; cover/hero assenti o falliti; selezione rimossa dai dati: tutti conservano identità e struttura leggibile. Il pannello esiste solo con serie reali, errore/empty conservano azioni già esistenti. Nessuna nuova fetch, localStorage o forma di raccolta dati.

## Confini e gate

Soltanto `custom/photography/`, documenti e preview dedicati. Non cambiare `src/`, `theme/`, primitive/token R2, Software, config, contenuti, infra, CSP, rotte o dipendenze. Niente migrazione, push, merge, deploy o chiamate Cloudflare. Nessuna foto demo pubblicata: illustrazioni sintetiche locali sono consentite solo nel harness docs escluso da dist.

Uscita R3A: test/build, review diff, browser su componenti reali a320/390/768/1024/1440, ai lati delle soglie704/1024, portrait/landscape breve; nessun overflow/sovrapposizione di controlli, focus visibile, CTA e tutte le serie raggiungibili, SVG nascosto alle tecnologie assistive. Confronto visivo col concept motivato, non promessa pixel-perfect. Zoom reale, VoiceOver, telefono reale, budget con foto vere e staging restano R5/R6 e non sono dedotti dai test jsdom.

**Da chiudere:** bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging. Stato canonico: [baseline R0](../../security/r0-baseline.md).
