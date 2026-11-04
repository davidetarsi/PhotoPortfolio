# Album fotografico — presentazione unica e link diretti

## Esito

Implementazione Luna6 revisionata da Codex su diff e preview locale. Album
completo nella stessa superficie sovrapposta da carta, catalogo, link diretto
e reload; rimossi «Apri pagina album» e «Album successivo». Chiude una X senza
bordo, con nome accessibile «Chiudi album». Griglia e viewer fotografico restano.

Il link nuovo usa la carta come sfondo. Un reload conserva invece l'origine
fotografica valida, hash e coordinate finite di scroll. La X di un ingresso
diretto/adottato torna nel sito senza un Back cieco; il normale Back/Forward
in-app resta operativo. L'esistente asset `album.html` monta l'atlante: nessun
nuovo router, libreria, endpoint o cambiamento Worker/meta/cache.

## Verifica

- Luna: RED reali prima delle correzioni; covering finale 13 file/124 test PASS.
  Un solo `npm test` finale: 207 file PASS/1 skip, 1877 test PASS/4 skip, exit0.
  Un solo `npm run build`: exit0, content:build (0 progetti in questa build),
  atlas:check deterministico 200647 byte e bundle Vite prodotti; stderr vuoto.
- I quattro output interni `UNVERIFIED` nel log unitario sono attesi dai test
  negativi di `scripts/qa/visual/run.test.js`: symlink, cancellazione SIGTERM e
  timeout di subprocess fixture. Non sono errori del collaudo fotografico né
  una baseline pixel reale. Timeout e asserzioni non sono stati indeboliti.
- Codex: review dell'intero diff, senza duplicare test CLI. Le vecchie sonde QA
  usano ora chiusura A/apertura B dal catalogo mantenendo la verifica delle
  risposte tardive; selettori cold aggiornati alla stessa overlay.
- IAB1440×900: apertura dalla carta, X, Back/Forward, catalogo da tastiera,
  reload e ritorno. Il difetto trovato nello scroll è stato corretto e riprovato:
  **780px prima del reload, 780px sotto l'album ricaricato, 780px dopo X**;
  URL `/fotografia#photo-albums`, focus al titolo catalogo e titolo pagina coerente.
- IAB390×844: link diretto e reload aprono l'album; X torna a `/fotografia`,
  scroll0. Una colonna, documento390px senza overflow orizzontale nel caso provato.
  X misurata48,63×44px, bordo0, sfondo trasparente e label corretta.
- Invio/Spazio aprono una foto; Successiva cambia foto. Escape chiude prima il
  viewer restituendo il focus alla foto, poi l'album. Menu mantiene «Chiudi».
- URL con slash finale, query e hash preservato per due reload consecutivi;
  uno slug assente mostra «Album non trovato» sopra la carta, non scompare.

Evidenza temporanea locale: `/private/tmp/photo-canonical-review-55qQ7m/`
(`desktop-direct-album.jpg`, `mobile-direct-album-390.jpg`, `album-current.jpg`).
Il confronto precedente è in `/private/tmp/photo-visual-review-2E9b4x/`.
Log raw ed exit separati nel workspace ignorato
`.superpowers/sdd/2026-11-04-photography-canonical-album-overlay/logs/`;
report implementatore nella stessa directory SDD. Viewport ripristinato e
anteprima lasciata disponibile. Le immagini sono demo sintetiche.

## Limiti e punti aperti

Questa è una verifica locale dei percorsi modificati, non un collaudo della
suite VPS o del runtime Cloudflare distribuito. Sonde browser automatiche
adattate ma non rieseguite come matrice completa. Safari reale, telefono/tablet,
VoiceOver e zoom reale200% richiedono ancora accettazione umana.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging. Restano separati
Linux scroll, QA04 backup/ripristino, P2 installazione, P3 suite VPS e P4 disconnessione.
