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
