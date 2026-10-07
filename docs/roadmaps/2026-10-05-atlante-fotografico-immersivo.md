# Atlante fotografico immersivo — roadmap in due fasi

**Data:** 2026-10-05. **Ambito:** sito personale `PhotoPortfolio`, area Fotografia.
**Stato:** F1.1–F1.5 implementate e revisionate, QA tecnica locale verde. Il 2026-10-07 Davide approva spec, cinque piani e scelte T01–T04 della Fase 2, autorizzando il ciclo locale Luna 6 → Codex; stato corrente nell'indice F2. Le note di mancata approvazione sotto sono storico della stesura. Confronto visivo finale, verifiche manuali su device e staging ancora aperti.
**Baseline locale:** branch `codex/personal-autonomous-prep-2026-10-05`, commit `26a872c` prima di questi documenti.

**Chiusura tecnica locale F2 (2026-10-07):** F2.1–F2.5 implementate e revisionate; verifica finale indipendente Codex sul commit `4c914ed` verde. [Report QA](../qa/2026-10-07-photography-f2-local.md). Nessun push/deploy; accettazione estetica, dispositivo, zoom reale, VoiceOver e staging rimangono aperti.

## Obiettivo

Trasformare la schermata fotografica in una carta immersiva: identità nel cartiglio,
navigazione riconoscibile nella bussola, serie esplorabili sulla mappa e scheda di
dettaglio aperta solo su richiesta. In seguito rendere geograficamente coerenti
costa e griglia, conservando lo stile illustrato. Scelta aggiornata 2026-10-07:
posizioni degli album puramente visive, non legate al luogo delle fotografie.

Questa roadmap dettaglia la parte fotografica di C1, non sostituisce le roadmap
[qualità/release](2026-10-01-sito-personale-design-system-qualita-release.md) e
[A0–A4/C1–C5](2026-10-05-indice-piani-autonomi.md). La preparazione tecnica locale
A0–A4 è conclusa; il nuovo design e i gate di accettazione restano aperti.

## Decisioni confermate

- Conservare il cartiglio con nome e descrizione: è parte dell'identità visiva.
- Togliere dalla schermata fotografica la barra nera superiore, non il cartiglio.
- Integrare la navigazione nella bussola con etichetta permanente «Menu».
- Estendere la carta fino ai bordi della finestra, senza cornice esterna da foglio.
- All'ingresso non selezionare alcuna serie e non aprire il giornale di bordo.
- Conservare le piccole fotografie/segnaposto delle serie sulla carta; il pannello
  inferiore è l'anteprima che deve scomparire all'arrivo.
- Aprire una scheda dal basso al click su una serie nella prima fase; rivalutarne la
  resa dopo la prova, soprattutto su desktop.
- Restare sul riferimento geografico Adriatico/Marche. Copertura di altre aree e
  modifica dell'area sono decisioni successive; gli album possono raccontare
  qualunque luogo perché la loro disposizione è compositiva, non geografica.
- Software resta la home `/`; Fotografia resta autonoma. About include i contatti.
- Conservare le rotte attuali; `/fotografia` oppure `/photography` è una decisione
  aperta separata, non risolta da questo redesign.

## Punto di partenza verificato

`PhotoAtlas.jsx` seleziona già la prima serie e ripiega su di essa anche quando la
selezione non corrisponde a un record. Il pannello è quindi aperto all'ingresso.
`AtlasArtwork.jsx` contiene costa e pin illustrativi, non dati geografici reali.
La bussola è decorativa. La navigazione personale è montata separatamente dalla
pagina; sostituirla richiede coordinare shell e componente, non soltanto nascondere
una barra via CSS.

Le regole precedenti sono in [R3A](../design/r3/photography-spec.md). Questa roadmap
le aggiorna per navigazione, cornice, selezione iniziale e futuro significato
geografico; gli altri requisiti di robustezza e accessibilità restano validi.

## Fase 1 — Composizione immersiva e interazioni

**Dipendenza:** lettura e conferma della [specifica fondativa](../superpowers/specs/2026-10-05-photography-immersive-phase-1-design.md),
poi piano esecutivo con task, test e file precisi.

| Step | Risultato | Criterio di completamento |
| --- | --- | --- |
| F1.1 | Shell fotografica e menu nella bussola | Barra superiore assente solo qui; cartiglio conservato; Software, Fotografia, About e home raggiungibili anche durante caricamento/errore. |
| F1.2 | Carta senza cornice, adattata alla finestra | Sfondo fino ai bordi, controlli con margini sicuri, nessun contenuto tagliato a schermi piccoli, landscape breve o testo ingrandito. |
| F1.3 | Selezione esplicita e scheda dal basso | Nessuna serie selezionata all'arrivo; click apre una sola scheda; chiusura, tastiera e ritorno del focus verificati. |
| F1.4 | Tutte le serie e stati robusti | Serie oltre le prime tre sempre raggiungibili; zero record, errori, titoli lunghi, immagini mancanti e aggiornamenti dati gestiti. |
| F1.5 | Verifica integrata e confronto visivo | Test/build e browser sui percorsi reali; regressioni fuori Fotografia escluse; feedback estetico di Davide registrato. |

Gli step sono blocchi di lavoro, non dichiarazioni di implementazione già eseguita.
L'ordine suggerito limita le regressioni: navigazione prima della sua rimozione,
layout prima della scheda, copertura completa prima dell'accettazione.

**Fuori fase:** dati GIS, nuova libreria cartografica, zoom/pan, migrazione R2,
redesign Software/About/album, nuovi slug, deploy e modifica infrastrutturale.
L'artwork resta illustrativo dell'Adriatico/Marche; non presentare profondità o
coordinate inventate come misurazioni.

**Uscita:** la fase può essere approvata localmente dopo QA e prova visiva. Non
equivale alla certificazione del telefono reale o alla release in staging.

## Fase 2 — Geografia reale e valutazione dell'interazione

**Dipendenza:** Fase 1 verificata; approvazione della nuova specifica geografica e
dei piani esecutivi. [Indice F2, decisioni e cinque piani](2026-10-05-photography-f2-index.md)
e [specifica](../superpowers/specs/2026-10-05-photography-geography-phase-2-design.md)
approvati da Davide il 2026-10-07. F2.1–F2.4 revisionati; F2.5 completata in locale,
in attesa della review finale Codex. Esiti e limiti: [report QA F2.5](../qa/2026-10-07-photography-f2-local.md).

| Step | Risultato | Criterio di completamento |
| --- | --- | --- |
| F2.1 | Area e fonti definite | Estensione Adriatico/Marche, livello di dettaglio, proiezione, licenze e attribuzioni registrati; nessuna fonte scelta solo per somiglianza estetica. |
| F2.2 | Costa e batimetria reali stilizzate | SVG locale con isobate/fasce/maschere verificate nello stesso frame; generazione offline senza pin. Implementata e APPROVED localmente. |
| F2.3 | Primo viewport e catalogo | Mappa/cartiglio/bussola, massimo tre stampe; elenco completo sotto, scroll naturale. Link standalone funzionanti fino a overlay F2.4; nessun legame con luoghi reali. |
| F2.4 | Album diretto | [Nuovo piano](../superpowers/plans/2026-10-07-photography-f2-4-direct-album.md): galleria sovrapposta, griglia attuale riusata, URL/history/focus/scroll, visualizzatore nello stesso dialogo; API core additive limitate. |
| F2.5 | Demo, QA e regressione | Preview8 album locali, coerenza geografica/bath, browser/immagini/accessibilità e budget misurati; manuale/live separati. |

**Stato locale aggiornato 2026-10-07:** i cinque step sono implementati; F2.1–F2.4
sono stati revisionati, la QA F2.5 è completa e la review finale del coordinatore
è pendente. Nessun risultato locale chiude i gate manuali o di release.

**Approccio raccomandato, ancora da dettagliare:** SVG georeferenziato generato da
dati reali, con stile editoriale e controlli HTML. Un motore con zoom/pan entra
nel piano soltanto se emerge un bisogno di navigare la mappa, non per disporre
le stampe. Artwork geografico e layout compositivo degli album sono separati.

La carta serve a esplorare fotografie, non alla navigazione nautica. G07 confermata
il 2026-10-07: isobate da dati reali e fasce leggere, con fonti/datum/limiti verificati.
Bussola mantenuta; pin tolti, fari/boe rimandati. Nessuna profondità inventata o
modello interpolato presentato come scandaglio certificato.
Le posizioni delle serie non sono dati geografici: non presentarle come luoghi
di scatto o punti rappresentativi. Questa scelta supera la proposta iniziale.

## Decisioni che restano aperte

| ID | Decisione | Quando affrontarla |
| --- | --- | --- |
| G01 | Adriatico centrale con le Marche, confermato da Davide il 2026-10-07; limiti numerici candidati da verificare | Area scelta; ritaglio tecnico in F2.1/F2.2, senza cambiare territorio implicitamente. |
| G02 | Dettaglio panoramico regionale confermato da Davide il 2026-10-07, senza porti/spiagge; Natural Earth generalizzato scelto in F2.1 | Fonte registrata, senza claim di precisione locale/nautica. |
| G03 | Posizionamento album esclusivamente visivo, confermato da Davide il 2026-10-07 | Semantica definita; nessun EXIF, coordinate, filtro territoriale o sidecar geografico per album. |
| G04 | Album diretto sovrapposto, senza scheda breve obbligatoria; griglia attuale mantenuta, confermato da Davide il 2026-10-07 | Implementato e revisionato in F2.4; dettaglio decorativo della carta resta rifinitura separata. |
| G05 | Carta illustrata fissa senza zoom/pan, confermata da Davide il 2026-10-07 | Non è un'app cartografica; costa concordata invariata salvo nuova scelta esplicita. |
| G07 | Isobate reali e fasce leggere, bussola; niente pin decorativi; fari/boe rimandati, confermato il 2026-10-07 | Fonti/pipeline/QA riallineati; verificare input/candidato senza affermare precisione nautica. |
| G08 | Massimo tre stampe, primo viewport con mappa e catalogo completo sotto tramite scroll desktop/mobile, confermato il 2026-10-07 | F2.3/F2.5 riallineati; meno stampe se manca spazio. Album di prova solo locali. |
| G06 | Estensione della navigazione integrata alle altre pagine | Lavoro futuro separato; per ora conservare la navigazione esistente fuori Fotografia. |

## Avanzamento e responsabilità

- [x] Direzione e area geografica generale concordate.
- [x] Roadmap e documento fondativo Fase 1 scritti.
- [x] Direzione del documento fondativo confermata da Davide con richiesta di esecuzione.
- [x] Piani esecutivi Fase 1 scritti e verificati: [coda e registro](../qa/2026-10-05-photography-f1-progress.md).
- [x] Fase 1 implementata e revisionata: [registro e risultati](../qa/2026-10-05-photography-f1-progress.md). Nessun push o deploy.
- [ ] Prova visiva Fase 1 e decisioni residue registrate.
- [x] Spec proposta, indice decisioni e cinque piani Fase 2 scritti.
- [x] Decisioni geografiche/editoriali G01–G05/G07/G08 definite da Davide.
- [x] Spec/cinque piani riallineati alle scelte G04/G07/G08; storico superato distinto.
- [ ] Spec/piani approvati; proposte tecniche ed esecuzione autorizzate.
- [ ] Fase 2 implementata e revisionata con QA locale.

I documenti vengono preparati dal coordinatore. Per la successiva implementazione
si conserva il metodo concordato: un solo agente Luna alla volta, con handoff
ristretto e review del coordinatore prima del piano successivo. La successiva
richiesta di Davide autorizza l'intera esecuzione locale F1.1–F1.5; nessun push,
merge o deploy è incluso. Avanzamento nel registro collegato sopra.

**Gate invariati:** bucket privati reali; protezioni configurate; eventuale
migrazione messaggi; verifica completa in staging. Restano inoltre aperti contenuti
pubblicabili, origine canonica/rotta fotografica, accettazione manuale e release.

## Fonti cartografiche e stato Fase 2

- [Natural Earth — coastline](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-coastline/): scelta T01 approvata e implementata per la costa panoramica regionale; non per il dettaglio di porti/spiagge o navigazione.
- [Natural Earth — condizioni d'uso](https://www.naturalearthdata.com/about/terms-of-use/): dati di pubblico dominio.
- [Leaflet](https://leafletjs.com/): alternativa da valutare soltanto se serviranno zoom/pan; non è una nuova dipendenza approvata.
