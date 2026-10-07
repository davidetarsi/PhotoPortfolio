# Fase 2 fotografica — indice, decisioni e coda Luna → Codex

**Data:** 2026-10-05. **Stato:** cinque piani scritti, proposta da approvare;
nessuna implementazione F2 avviata. Baseline `297cae5` in
`/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`.
**Aggiornamento 2026-10-07:** Davide conferma G01, Adriatico centrale con le Marche,
e G02, costa panoramica regionale senza dettaglio di singoli porti o spiagge.
G03 confermata con nuova direzione: album disposti solo visivamente, senza legame
geografico. Sostituisce i punti rappresentativi proposti in precedenza.
G04 confermata: apertura diretta dell'album, sovrapposto su desktop e quasi a
tutto schermo su mobile, senza scheda intermedia obbligatoria. Griglia attuale
conservata; su mobile foto in sequenza verticale. F2.4 va riscritto e F2.3/F2.5
allineati prima dell'approvazione esecutiva: il vecchio confronto non va implementato.
G05 confermata: carta fissa senza zoom/pan. Davide precisa «non deve essere una
mappa vera»: interpretato come esperienza illustrata/editoriale, non applicazione
cartografica navigabile. Non si cambia implicitamente la costa reale già concordata
in G01/G02; se la frase intende anche una costa inventata, occorre rivedere quelle scelte.
G07 confermata: isobate reali, fasce leggere e bussola; togliere pin decorativi,
rimandare fari/boe. Fonte batimetrica candidata T04; F2.1/F2.2/F2.5 da allineare,
non approvati automaticamente con la scelta visiva.
G08 confermata: massimo tre stampe, prima schermata con mappa a tutto viewport
e catalogo completo sotto tramite scroll normale su desktop/mobile. Superato
il fallback che allungava la carta; F2.3/F2.5 da allineare, demo solo locali.
Le scelte editoriali sono definite; proposte tecniche, approvazione complessiva
ed esecuzione restano aperte.

Questo è il punto di ingresso della Fase 2. Leggere prima la
[specifica proposta](../superpowers/specs/2026-10-05-photography-geography-phase-2-design.md).
La [roadmap generale](2026-10-05-atlante-fotografico-immersivo.md) resta valida;
qui se ne rendono eseguibili i cinque step, senza approvare al posto di Davide
le decisioni ancora aperte. La richiesta attuale autorizza i documenti, non gli agenti.

## Coda, dipendenze e completamento

| Piano | Dipende da | Uscita per review Codex |
| --- | --- | --- |
| [F2.1 — contratto e fonti, da allineare G07](../superpowers/plans/2026-10-05-photography-f2-1-geographic-contract.md) | Spec/piani aggiornati approvati; G01/G02/G05/G07 definite; T01–T04 accettate | Config area/proiezione, input costieri/batimetrici locali con licenza/revisione/hash/datum, acquisizione documentata e build offline. |
| [F2.2 — costa, isobate e griglia, da allineare G07](../superpowers/plans/2026-10-05-photography-f2-2-geographic-artwork.md) | F2.1 APPROVED; piano aggiornato G07 approvato | Geometria deterministica, costa/batimetria/griglia coerenti, resize uniforme; niente pin decorativi, fari/boe rimandati. |
| [F2.3 — composizione visiva degli album, da allineare G04/G08](../superpowers/plans/2026-10-07-photography-f2-3-editorial-composition.md) | F2.2 APPROVED; G03/G08 confermate; piano aggiornato approvato | Primo viewport con mappa/cartiglio/bussola e massimo tre stampe; elenco completo sotto, scroll normale su desktop/mobile, click diretto album; demo locali, nessuna geolocalizzazione album. |
| F2.4 — album diretto (nuovo piano da scrivere; [vecchio piano superato](../superpowers/plans/2026-10-05-photography-f2-4-desktop-interaction.md)) | F2.3 APPROVED; nuova spec e nuovo piano approvati | Album sovrapposto desktop/quasi fullscreen mobile, griglia attuale riusata; URL autonomi, chiusura/Indietro, focus e scroll coerenti, nessuna scheda intermedia obbligatoria. |
| [F2.5 — QA integrata e consegna](../superpowers/plans/2026-10-05-photography-f2-5-integrated-qa.md) | F2.1–F2.4 APPROVED | Test/build/HTTP/browser, controlli geografici indipendenti e budget misurati, screenshot e report del candidato; accettazione manuale e gate live distinti. |

## Decisioni che spettano a Davide

Non occorre che Davide scelga formule, librerie o formati tecnici. Occorre invece
decidere cosa racconta la mappa, cosa deve mostrare e quale compromesso visivo è accettabile.
G01–G05, G07 e G08 sono **CONFERMATE** il 2026-10-07.
Le altre proposte non sono approvate implicitamente. I limiti numerici sono una proposta tecnica
da verificare nella composizione, non coordinate approvate esplicitamente da Davide.

| ID | Cosa decidere | Raccomandazione da confermare | Alternativa / conseguenza | Blocca |
| --- | --- | --- | --- | --- |
| G01 — CONFERMATA 2026-10-07 | Inquadratura geografica | Adriatico centrale con le Marche e contesto circostante, scelto da Davide. Rettangolo tecnico candidato 11.5–16°E / 42–45°N | Verificare il ritaglio mantenendo quest'area; non restringere alle sole Marche o estendere ad altre aree senza nuova scelta. | Area definita; limiti tecnici da verificare in F2.1/F2.2 |
| G02 — CONFERMATA 2026-10-07 | Quanto deve essere riconoscibile la costa | Panorama regionale illustrato, scelto da Davide; niente dettaglio di singoli porti, baie o spiagge | La fonte tecnica resta T01 da approvare/verificare; non introdurre dettaglio locale o precisione nautica implicitamente. | Livello di dettaglio definito; fonte da verificare in F2.1 |
| G03 — CONFERMATA 2026-10-07 | Significato della disposizione degli album | Puramente visiva/editoriale, scelto da Davide; nessun collegamento con luogo di scatto o progetto | Sostituisce la proposta di punti rappresentativi: eliminati sidecar geografico, EXIF, join/filtro per luogo e gruppi geografici. Base della carta reale invariata. | Semantica definita; implementazione compositiva in F2.3 |
| G04 — CONFERMATA 2026-10-07 | Apertura e presentazione dell'album | Album diretto sopra la mappa oscurata, margini desktop e quasi fullscreen mobile; conservare griglia attuale e sequenza verticale mobile | Supera sheet breve/laterale breve. Aspetto carta condiviso col design system; dettagli decorativi da rifinire senza rifare la griglia. Integrazione navigazione da progettare, non semplice CSS. | Riscrittura F2.4 e allineamento F2.3/F2.5 prima degli agenti |
| G05 — CONFERMATA 2026-10-07 | Carta fissa o navigabile | Carta illustrata fissa, senza zoom/trascinamento o funzioni di navigazione cartografica | Area Adriatico/Marche invariata; scelta non equivale automaticamente a inventare la costa. Nessun motore mappa runtime. | Comportamento definito; approvazione tecnica/esecutiva resta aperta |
| G07 — CONFERMATA 2026-10-07 | Dettagli nautici | Isobate da dati reali, fasce leggere e bussola; niente pin decorativi; fari/boe rimandati | Ampliamento del piano: fonte/datum/interpolazione, curve/fasce coerenti e QA aggiuntiva. Intervalli da verificare, nessuna precisione nautica dichiarata. | Allineamento F2.1/F2.2/F2.5 e proposta T04 |
| G08 — CONFERMATA 2026-10-07 | Compromesso stampe/affollamento e scoperta catalogo | Massimo tre stampe; mappa nel primo viewport su desktop/mobile, elenco completo inline sotto con scroll normale. Demo solo locali | Se manca spazio, meno stampe sulla carta, tutte accessibili sotto. Superato fallback in flusso dentro carta e lista solo modale; leggibilità/reflow prevalgono su altezza rigida a zoom 200%. | Allineamento F2.3/F2.5 prima degli agenti |

G06 (menu nella bussola sulle altre pagine) resta **rimandata, fuori Fase 2**.
Non bisogna risponderle per avviare questa coda. G03 non richiede più un fallback
geografico: raccolte generiche o fuori dall'Adriatico possono comparire liberamente
nella composizione, che non le attribuisce alle Marche.

### Input che non servono per iniziare

- Coordinate delle serie: non servono né ora né alla pubblicazione in questa fase;
  non vengono raccolte. Eventuale geolocalizzazione futura è un nuovo requisito.
- Foto definitive: copertine disponibili/fallback e fixture locali bastano per QA.
- Dominio delle foto, cambio `/fotografia` → `/photography`, origine canonica e
  testi Software finali: gate separati, non prerequisiti geografici.
- Disegno definitivo del bordo carta: rifinitura decorativa separata dalla griglia;
  non blocca la stesura del nuovo piano album, non è un asset già approvato.

## Proposte tecniche del coordinatore

| ID | Proposta | Evidenza / arresto |
| --- | --- | --- |
| T01 | Natural Earth Land 1:10m locale; revisione/hash/licenza bloccati in F2.1 | Pubblico dominio, dati generalizzati. Verificare resa nell'area: nessun claim di accuratezza locale/nautica. Fonte diversa richiede nuovo gate G02. |
| T02 | Mercator nord in alto per la base SVG offline; `d3-geo` solo devDependency esatta, nessun motore nel browser | Frame condiviso tra costa/griglia/etichette. Stampe in layout CSS indipendente, non geolocalizzate. Winding/clipping testati; nessun import d3 runtime. |
| T03 | ≤150 KiB gzip geometria, ≤15 KiB gzip JS runtime aggiuntivo, nessuna richiesta cartografica esterna | Budget proposti, non misure già raggiunte. Superamenti richiedono correzione o decisione esplicita; mai PASS alzando la soglia. |
| T04 | EMODnet DTM 2024 candidato, ritaglio locale e geometrie offline | Documentazione consultata, nessun campione scaricato. Verificare condizioni/attribuzione, versione/hash, datum/segno, NoData, allineamento costa e budget. Modello non per navigazione, non scandagli certificati. |

Prima dell'esecuzione riscrivere F2.4, allineare F2.3/F2.5 alla nuova G04 e
F2.1/F2.2/F2.5 alla batimetria G07 e F2.3/F2.5 al primo viewport/catalogo G08.
Poi Davide approva spec/piani aggiornati e T01–T04 e autorizza il ciclo.
Prima degli agenti Codex aggiorna lo stato delle righe,
riporta le eventuali scelte diverse in spec/piani e verifica tutti i contratti.

## Protocollo del ciclo autonomo (dopo autorizzazione)

1. Verificare Git/checkout isolato, nessuna modifica estranea; non usare la copia
   principale su `staging` e non fare reset, merge, push o deploy.
2. Consegnare a **un Luna 6** la spec, il solo piano corrente e il checkpoint base.
   Contesto breve; l'implementatore non crea altri agenti. Le microtask TDD del
   piano sono svolte dallo stesso agente senza una nuova review ad ogni test.
3. Luna consegna diff, RED/GREEN reali, comandi/exit, limiti e commit locali.
4. Codex fa review del diff/contratti e ripete verifiche pertinenti. Se ci sono
   finding, correzione con lo stesso Luna; nessun piano successivo durante il fix.
5. Solo dopo APPROVED e checkpoint pulito, avviare un nuovo Luna per il piano
   successivo. Regressione completa in F2.5, non giro integrale per ogni microtask.
6. STOP su scelta di prodotto non approvata, fonte inadeguata/licenza incerta,
   budget non rispettato, dato privato necessario o scope remoto. Registrare il
   punto e fare una sola domanda mirata; non inventare dati geografici della base
   né reintrodurre geolocalizzazione album o chiudere gate.

## Avanzamento

- [x] Spec proposta e cinque piani scritti; collegati dal README.
- [x] Contratti e link controllati dal coordinatore sul pacchetto documentale.
- [x] G01: Davide sceglie Adriatico centrale con le Marche (2026-10-07).
- [x] G02: Davide approva il dettaglio panoramico regionale (2026-10-07).
- [x] G03: disposizione album puramente visiva, non geografica (2026-10-07).
- [x] G04: album diretto, griglia esistente conservata, verticale su mobile (2026-10-07).
- [x] G05: carta illustrata fissa, nessuno zoom/pan (2026-10-07).
- [x] G07: isobate/fasce reali/bussola, niente pin; fari/boe rimandati (2026-10-07).
- [x] G08: massimo tre stampe, primo viewport mappa, elenco completo sotto su desktop/mobile; demo locali (2026-10-07).
- [ ] Riscrivere F2.4 e allineare F2.3/F2.5 alla nuova apertura album.
- [ ] Allineare F2.1/F2.2/F2.5 alla batimetria reale G07.
- [ ] Allineare F2.3/F2.5 al primo viewport e catalogo inline G08.
- [ ] Davide approva le proposte tecniche T01–T04.
- [ ] Spec e piani aggiornati alle scelte, approvati; esecuzione locale autorizzata.
- [ ] F2.1 implementata / review.
- [ ] F2.2 implementata / review.
- [ ] F2.3 implementata / review.
- [ ] F2.4 implementata / review; scelta estetica distinta dalla review tecnica.
- [ ] F2.5 implementata / review.
- [ ] Accettazione visuale finale, telefono, zoom reale 200% e VoiceOver.

**Storico:** il [vecchio F2.3 geografico](../superpowers/plans/2026-10-05-photography-f2-3-series-locations.md)
è superato e non eseguibile. Handoff degli agenti usa soltanto il nuovo F2.3;
non bisogna implementarli entrambi né conservare contratti del vecchio per compatibilità.

**Gate permanenti da ricordare:** bucket privati reali; protezioni configurate;
eventuale migrazione messaggi; verifica completa in staging. Fase 1 tecnica è
revisionata, ma accettazione manuale resta aperta. Contenuti, origine canonica,
slug della pagina e release non vengono risolti automaticamente dalla Fase 2.
