# Ritocco fotografico — design approvato e verifica

Davide approva il 2026-10-07 il design breve in chat. Modifica circoscritta: non una nuova fase architetturale. Base `efc9888`, branch `codex/personal-autonomous-prep-2026-10-05`; solo lavoro locale.

## Requisiti approvati

- Ingrandimento visivo uniforme 2× rispetto al fit precedente, centrato sulla costa marchigiana; carta fissa e ritaglio periferico consentito. Non dichiarare una scala cartografica 1:5, né introdurre pan/zoom interattivo. Geometria, bounds delle fonti, maschere, isobate e disclaimer invariati.
- Cartiglio più piccolo, in alto a sinistra; conservare carta e nastro, nome/bio leggibili e reflow. Ridurre ingombro anche sul mobile senza nascondere identità.
- Fonti e limiti: piccolo testo sottolineato, senza card/bordo/sfondo permanente; disclosure esistente leggibile quando aperta e riserva aggiornata per evitare collisioni.
- Menu: bussola e scritta Menu, senza card/bordo/sfondo rettangolare; mantenere button, aria-expanded, navigazione e focus.
- Tutte le serie ↓: link testuale sottolineato senza stile bottone, conservando hash nativo, focus al catalogo e click modificati. Il catalogo completo sotto rimane.
- Aree cliccabili almeno44px, outline visibile, contrasto leggibile, primo viewport e safe-area invariati. Stampe/label non devono sovrapporsi a identità/controlli; griglia, album, history e software invariati.

## Verifica e review

Completato in locale su `codex/personal-autonomous-prep-2026-10-05`.

- Projection: zoom uniforme 2× centrato su 13.5°E, 43.62°N; `fitAtlasViewport` senza opzioni conserva il fit storico. Bounds e JSON geometrico invariati.
- UI: cartiglio ridotto; Menu senza personal-action; disclosure fonti senza card chiusa e con contenuto in flusso; link sottolineato “Tutte le serie ↓” sia nella carta sia nel menu. Hit area Menu e catalogo almeno 44px.
- Collisioni label aggiornate anche al variare di scala e offset. Configurazione vista separata dalla configurazione consumata dal generatore.
- TDD: test prima per zoom/focus, fit predefinito, validazione; test dello stage verifica scala e centratura con calcolo indipendente. Oracolo QA geografico indipendente aggiornato.
- `npm test`: 135 file, 1067 passati, 3 skipped.
- `npm run build`: PASS; `atlas:check` conferma geometria deterministica, 200647 byte.
- QA Playwright Chrome standard 390×844 e 1440×900: 14 pagine, zero errori/overflow, zero violazioni axe. QA focalizzato 320×568 e 844×390: 2 pagine, zero errori/overflow, zero violazioni axe. Verificati menu aperto, fonti aperte, catalogo, album e visualizzatore foto; allineamento geografico massimo <0.00005px, nessuna collisione tra stampe.
- Follow-up review: cartiglio limitato a 20rem su mobile, titolo proporzionato e bio visibile; screenshot 390×844 e 320×568 verificati. Primo screenshot catturato prima del focus da tastiera. QA con 8 serie: 2 stampe su 1440×900 senza collisioni, 0 stampe a 390×844 perché i tre slot non rispettano gli spazi minimi con quei contenuti/controlli; tutte le 8 restano nel catalogo.
- Il preview 61646 non era attivo; preview demo riavviato su 54277, catturato dopo font pronti e copertine delle stampe caricate: 2 stampe desktop, zero errori, zero overflow. L'attribuzione visibile “Scala cartografica 1:10m” è la descrizione della fonte Natural Earth, non una scala dichiarata per il rendering 2×.
- Screenshot e report ignorati: `.superpowers/qa/photography-visual-tuning/standard/`, `reflow/`, `review-fix/` e `live-eight/`; preview live in `live-54277-1440x900.png`.

Non verificati: VoiceOver, telefono reale, zoom browser 200% e accettazione estetica finale.

## Gate aperti

Bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging. VoiceOver, telefono reale, zoom browser200% e accettazione estetica rimangono manuali/non verificati.

## Follow-up costa e riga fonti/catalogo — 2026-10-08 (review Codex completata)

Intervento circoscritto sul focus e sui controlli inferiori, senza rigenerare geometrie: zoom resta 2; focus renderer da `[13.5, 43.62]` a `[13.7, 43.72]`; il test indipendente confronta la stessa coordinata portuale e dimostra che il nuovo framing la porta a sinistra e più in basso. Stage, costa, terra, isobate, griglia e coordinate usano la stessa trasformazione. Bounds e hash dei dati geografici sono invariati.

La bussola Menu resta nella riga superiore a destra. Nella riga inferiore condivisa, “Tutte le serie ↓” è a sinistra e la disclosure “Fonti e limiti” a destra. I controlli chiusi sono da 12px e conservano hit area da almeno 44px; i paragrafi aperti mantengono il token body (16px). La riga chiusa resta a una linea a 320px; da aperta, la disclosure prende tutta la larghezza utile e può crescere in altezza.

Verifiche:

- TDD: test DOM del footer e test stage/oracolo fallivano prima dell’implementazione; sono verdi dopo. Oracolo Mercator indipendente aggiornato al focus nuovo e confronto prima/dopo osservabile.
- Suite completa, eseguita una volta: 135 file passati; 1068 test passati, 3 skipped.
- Build finale: PASS; `atlas:check` deterministico, 200647 byte.
- Chrome con 8 album e axe strict: PASS a 320×568, 390×844, 844×390, 1440×900; 4 casi, 0 overflow, 0 violazioni axe, 0 collisioni geografiche. Footer/hit areas verificati via bounding box. Allineamento oracolo misurato sotto 0,001px in tutti i casi.
- Disclosure aperta a 320px nel build: 288×396px, bordo destro 304px su viewport 320px, 2 paragrafi, summary 12px, testo 16px, nessun overflow. Il primo QA aveva rilevato un falso fallimento nel solo controllo `right` (Playwright `boundingBox` espone `x` e `width`); la verifica è stata corretta e ripetuta con esito PASS.
- Screenshot del build a 320×568, chiuso e aperto: `/private/tmp/photography-dist-320-closed.png` e `/private/tmp/photography-dist-320-disclosure-open.png`. Il preview build con 8 fixture è disponibile localmente su `http://127.0.0.1:54279/fotografia` per la review.

Review finale Codex sul commit `85a321c`: requisiti e qualità approvati, diff e screenshot desktop/mobile controllati. Test mirati indipendenti: 3 file, 27 passati (restano warning React `act` preesistenti). QA Chrome indipendente: 4 casi PASS, zero errori, overflow o violazioni axe; report `/private/tmp/photography-footer-root-review/report.json`. Disclosure aperta verificata visivamente a 320px, testo leggibile su tutta la larghezza utile.

Con la nuova riga inferiore, le 8 fixture producono 1 stampa a 390×844 e 2 a 1440×900; 0 a 320×568 e 844×390 per mancanza di spazio nei tre slot ammessi. Il dato precedente di 0 stampe a 390×844 descrive il commit precedente, non questa versione. Il catalogo resta completo; logica di composizione invariata.

Stato: completato e revisionato in locale; nessun push, merge o deploy. VoiceOver, dispositivo fisico, zoom browser 200%, accettazione estetica e i quattro gate di staging/infrastruttura restano aperti.

## Follow-up focus costa verso sud-ovest — 2026-10-08 (review Codex completata)

Unico cambiamento: focus renderer `[13.7, 43.72]` → `[13.9, 43.82]`; zoom resta 2 e UI/footer/album non cambiano. La trasformazione comune mantiene costa, terra, isobate, griglia e coordinate allineate; bounds e geometria restano invariati. Il test stage ha dato RED sul centro precedente (34,7px di errore X), poi GREEN. L’oracolo Mercator indipendente confronta il medesimo punto portuale prima/dopo e verifica movimento dello artwork a sinistra e in basso, senza aspettative assolute sulla y rispetto al centro.

Suite completa: 135 file, 1068 passati, 3 skipped. Build PASS, `atlas:check` deterministico (200647 byte). Preview build esistente `http://127.0.0.1:54279/fotografia` verificato via asset `page-fotografia-C7kSihfC.js` su Chrome con 8 fixture: 390×844 e 1440×900, zero errori/overflow/collisioni; allineamento oracolo <0,001px. Screenshot per review: `/private/tmp/photography-coast-390x844.png` e `/private/tmp/photography-coast-1440x900.png`. Committato localmente; nessun push, merge o deploy.

Review Codex sul commit `11d029c`: diff circoscritto al focus e alle aspettative indipendenti, screenshot mobile/desktop controllati, test mirati indipendenti 2 file/7 passati e `git diff --check` pulito. Nessuna modifica alla composizione degli album; il numero di stampe nei precedenti screenshot descrive quei singoli rilevamenti, non una garanzia di numero minimo. Restano aperti i gate manuali e infrastrutturali già elencati.
