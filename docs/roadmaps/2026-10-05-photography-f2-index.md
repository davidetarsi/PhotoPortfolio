# Fase 2 fotografica — indice, decisioni e coda Luna → Codex

**Data:** 2026-10-05. **Stato corrente 2026-10-07:** F2.1–F2.5 implementate e APPROVED da Codex per il perimetro locale autorizzato da Davide. Review finale sul commit `4c914ed`, suite indipendente 1062 pass/3 skip, build/atlas:check, budget e Chrome sul bundle verdi. Evidenze e limiti nel [report integrato](../qa/2026-10-07-photography-f2-local.md). Le note storiche sotto non riaprono le approvazioni; accettazione manuale e gate remoti restano aperti.
Checkpoint documentale `2b8d95a`; baseline prestazioni F1 `297cae5` in
`/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`.
**Aggiornamento 2026-10-07:** Davide conferma G01, Adriatico centrale con le Marche,
e G02, costa panoramica regionale senza dettaglio di singoli porti o spiagge.
G03 confermata con nuova direzione: album disposti solo visivamente, senza legame
geografico. Sostituisce i punti rappresentativi proposti in precedenza.
Aggiornamento 2026-11-04: la [presentazione unica dell'album](../qa/2026-11-04-photography-canonical-album-overlay.md)
si applica anche a link diretti e reload. Nessuna seconda UI standalone:
nuovo link sopra carta; origine fotografica/scroll validi conservati su reload.
Rimossi i due comandi album ridondanti, chiusura con X. Questa decisione supera
la precedente differenza tra ingresso in-app e pagina autonoma; griglia invariata.

G04 confermata: apertura diretta dell'album, sovrapposto su desktop e quasi a
tutto schermo su mobile, senza scheda intermedia obbligatoria. Griglia attuale
conservata; su mobile foto in sequenza verticale. Nuovo F2.4 scritto, F2.3/F2.5
riallineati: il vecchio confronto non va implementato.
G05 confermata: carta fissa senza zoom/pan. Davide precisa «non deve essere una
mappa vera»: interpretato come esperienza illustrata/editoriale, non applicazione
cartografica navigabile. Non si cambia implicitamente la costa reale già concordata
in G01/G02; se la frase intende anche una costa inventata, occorre rivedere quelle scelte.
G07 confermata: isobate reali, fasce leggere e bussola; togliere pin decorativi,
rimandare fari/boe. Fonte batimetrica candidata T04; F2.1/F2.2/F2.5 riallineati,
non approvati automaticamente con la scelta visiva.
G08 confermata: massimo tre stampe, prima schermata con mappa a tutto viewport
e catalogo completo sotto tramite scroll normale su desktop/mobile. Superato
il fallback che allungava la carta; F2.3/F2.5 riallineati, demo solo locali.
Le scelte editoriali e le proposte tecniche T01–T04 sono approvate; l'esecuzione
locale F2.1–F2.5 è conclusa, con review finale Codex ancora pendente.

Questo è il punto di ingresso della Fase 2. Leggere prima la
[specifica](../superpowers/specs/2026-10-05-photography-geography-phase-2-design.md).
La [roadmap generale](2026-10-05-atlante-fotografico-immersivo.md) resta valida;
qui sono tracciati i cinque step locali e i gate distinti di accettazione/staging.

## Coda, dipendenze e completamento

| Piano | Dipende da | Uscita per review Codex |
| --- | --- | --- |
| [F2.1 — fonti costiere/batimetriche e frame](../superpowers/plans/2026-10-05-photography-f2-1-geographic-contract.md) | Spec/piani approvati; T01–T04 accettate | Config/frame, input locali con licenza/revisione/hash/LAT/NoData, acquisizione esplicita e build offline. |
| [F2.2 — costa, isobate e griglia](../superpowers/plans/2026-10-05-photography-f2-2-geographic-artwork.md) | F2.1 APPROVED | Geometria deterministica, maschere e soglie coerenti, resize uniforme, budget geometria; niente pin/fari/boe. |
| [F2.3 — primo viewport e catalogo inline](../superpowers/plans/2026-10-07-photography-f2-3-editorial-composition.md) | F2.2 APPROVED | Mappa/cartiglio/bussola, massimo3 stampe e elenco completo sotto; nessun flow che allarghi la carta; link standalone funzionanti senza scheda breve fino a F2.4. |
| [F2.4 — album completo sovrapposto](../superpowers/plans/2026-10-07-photography-f2-4-direct-album.md) | F2.3 APPROVED | Griglia esistente riusata tramite API additive; history canonica, focus/scroll e visualizzatore nello stesso top-layer. |
| [F2.5 — demo, QA integrata e consegna](../superpowers/plans/2026-10-05-photography-f2-5-integrated-qa.md) | F2.1–F2.4 APPROVED | Preview8 demo locali, browser rotta/bundle, oracle indipendenti e budget misurati; screenshot/report e accettazione manuale/live distinti. |

Le decisioni di prodotto e tecniche sono approvate. F2.1–F2.5 sono implementate
localmente e revisionate dal coordinatore. Il nuovo
F2.4 usa un'estensione core additiva, non una migrazione del template: resolver
e mount galleria pubblici, container lightbox opzionale; default invariati.

## Decisioni che spettano a Davide

Non occorre che Davide scelga formule, librerie o formati tecnici. Occorre invece
decidere cosa racconta la mappa, cosa deve mostrare e quale compromesso visivo è accettabile.
G01–G05, G07 e G08 sono **CONFERMATE** il 2026-10-07.
Le altre proposte non sono approvate implicitamente. I limiti numerici sono una proposta tecnica
da verificare nella composizione, non coordinate approvate esplicitamente da Davide.

| ID | Cosa decidere | Raccomandazione da confermare | Alternativa / conseguenza | Blocca |
| --- | --- | --- | --- | --- |
| G01 — CONFERMATA 2026-10-07 | Inquadratura geografica | Adriatico centrale con le Marche e contesto circostante, scelto da Davide. Rettangolo tecnico candidato 11.5–16°E / 42–45°N | Verificare il ritaglio mantenendo quest'area; non restringere alle sole Marche o estendere ad altre aree senza nuova scelta. | Area definita; limiti tecnici da verificare in F2.1/F2.2 |
| G02 — CONFERMATA 2026-10-07 | Quanto deve essere riconoscibile la costa | Panorama regionale illustrato, scelto da Davide; niente dettaglio di singoli porti, baie o spiagge | Natural Earth regionale, generalizzato; nessun claim di precisione locale/nautica. | Scelta e fonte registrate in F2.1; limiti nel report QA. |
| G03 — CONFERMATA 2026-10-07 | Significato della disposizione degli album | Puramente visiva/editoriale, scelto da Davide; nessun collegamento con luogo di scatto o progetto | Sostituisce la proposta di punti rappresentativi: eliminati sidecar geografico, EXIF, join/filtro per luogo e gruppi geografici. Base della carta reale invariata. | Semantica definita; implementazione compositiva in F2.3 |
| G04 — CONFERMATA 2026-10-07 | Apertura e presentazione dell'album | Album diretto sopra la mappa oscurata, margini desktop e quasi fullscreen mobile; conservare griglia attuale e sequenza verticale mobile | Supera sheet breve/laterale breve. Superficie carta; dettagli decorativi separati. Nuovo F2.4 include riuso core/history/lightbox, non solo CSS. | Implementato e revisionato in F2.4; estetica resta separata. |
| G05 — CONFERMATA 2026-10-07 | Carta fissa o navigabile | Carta illustrata fissa, senza zoom/trascinamento o funzioni di navigazione cartografica | Area Adriatico/Marche invariata; scelta non equivale automaticamente a inventare la costa. Nessun motore mappa runtime. | Implementata e revisionata localmente; accettazione estetica aperta |
| G07 — CONFERMATA 2026-10-07 | Dettagli nautici | Isobate da dati reali, fasce leggere e bussola; niente pin decorativi; fari/boe rimandati | Fonte/datum/interpolazione e QA nei piani riallineati. Intervalli da verificare, nessuna precisione nautica dichiarata. | Scelta definita; T04/candidato da verificare |
| G08 — CONFERMATA 2026-10-07 | Compromesso stampe/affollamento e scoperta catalogo | Massimo tre stampe; mappa nel primo viewport su desktop/mobile, elenco completo inline sotto con scroll normale. Demo solo locali | Se manca spazio, meno stampe sulla carta, tutte accessibili sotto. Superati flow dentro carta e lista solo modale; leggibilità/reflow prevalgono a zoom200%. | QA automatica locale PASS; zoom reale 200% resta UNVERIFIED. |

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
| T02 | Mercator e geometria SVG offline; `d3-geo@3.1.1`/`d3-contour@4.0.2` devDependency esatte | Frame condiviso costa/bath/griglia, stampe CSS separate. Winding/cell-center/NoData testati; nessun d3 runtime, versioni da confermare prima dell'installazione. |
| T03 | ≤150 KiB gzip geometria, ≤15 KiB gzip JS runtime aggiuntivo, nessuna richiesta cartografica esterna | Budget proposti, non misure già raggiunte. Superamenti richiedono correzione o decisione esplicita; mai PASS alzando la soglia. |
| T04 | EMODnet DTM 2024 candidato, ritaglio locale e geometrie offline | Documentazione consultata, nessun campione scaricato. Verificare condizioni/attribuzione, versione/hash, datum/segno, NoData, allineamento costa e budget. Modello non per navigazione, non scandagli certificati. |

L'allineamento G04/G07/G08 è completato nei documenti il 2026-10-07.
Prima dell'esecuzione Davide revisiona/approva spec, cinque piani e T01–T04,
incluse le limitate estensioni additive descritte in F2.4, e autorizza il ciclo.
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
- [x] Nuovo F2.4 scritto, F2.3/F2.5 allineati alla nuova apertura album.
- [x] F2.1/F2.2/F2.5 allineati alla batimetria reale G07.
- [x] F2.3/F2.5 allineati al primo viewport e catalogo inline G08.
- [x] Davide approva le proposte tecniche T01–T04 (2026-10-07).
- [x] Spec e piani aggiornati alle scelte, approvati; esecuzione locale autorizzata (2026-10-07).
- [x] F2.1 implementata / review APPROVED: 998 test pass, 3 skip, build verde; Codex ripete 20 test mirati e verifica 5 hash/estensione dei 196.204 campioni.
- [x] F2.2 implementata / review APPROVED: checkpoint ead0ec0, 1015 test pass/3 skip e build; Codex ripete 52 test e atlas:check. Asset locale separato dal JS: 200647 B, gzip level9 65824 B. Landscape con scroll ancora da chiudere in F2.3; QA complessiva e budget JS restano F2.5.
- [x] F2.3 implementata / review APPROVED: checkpoint 443d0d9, 1003 test pass/3 skip e build; Codex ripete 13 regressioni e ispeziona screenshot390/1440. Chrome verifica focus/hash da carta e menu e Cmd-click nativo. Primo viewport misurato390/1440/844/320; zero stampe su schermi senza spazio resta fallback conforme, catalogo completo sotto.
- [x] F2.4 implementata / review APPROVED: checkpoint4cbc043, suite1045 pass/3 skip e build; Codex ripete11 file/93 test e riproduce conservazione dello stato history estraneo. Chrome dev server verifica apertura mappa/catalogo, unico dialogo nativo+viewer contenuto, focus settled, Escape/Back/Forward/Meta-click e standalone639/640. Bundle distribuibile e matrice completa restano F2.5; scelta estetica distinta dalla review tecnica.
- [x] F2.5 implementata / review APPROVED: checkpoint `4c914ed`; Codex ripete 135 file/1062 pass/3 skip, HTTP preview5/5, build con atlas:check, budget e Chrome sul bundle con 5 cold+5 reused-context per build. Geometria gzip65824B e delta JS+7219B entro i budget. Report e limiti in `docs/qa/2026-10-07-photography-f2-local.md`.
- [ ] Accettazione visuale finale, telefono, zoom reale 200% e VoiceOver.

**Storico:** il [vecchio F2.3 geografico](../superpowers/plans/2026-10-05-photography-f2-3-series-locations.md)
è superato e non eseguibile. Handoff degli agenti usa soltanto il nuovo F2.3;
non bisogna implementarli entrambi né conservare contratti del vecchio per compatibilità.
Anche il [vecchio F2.4 sheet/side](../superpowers/plans/2026-10-05-photography-f2-4-desktop-interaction.md)
è storico e non eseguibile; usare solo il nuovo F2.4 album diretto.

**Gate permanenti da ricordare:** bucket privati reali; protezioni configurate;
eventuale migrazione messaggi; verifica completa in staging. Fase 1 tecnica è
revisionata, ma accettazione manuale resta aperta. Contenuti, origine canonica,
slug della pagina e release non vengono risolti automaticamente dalla Fase 2.
