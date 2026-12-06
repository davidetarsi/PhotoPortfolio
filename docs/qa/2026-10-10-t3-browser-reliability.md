# T3 — Readiness e diagnostica QA browser

Data: 2026-10-10 · branch locale `codex/personal-autonomous-prep-2026-10-05` · base `cec2381`.

## Problema e modifica

Il controllo precedente terminava il loop a 45 frame senza fallire quando la geometria non aveva raggiunto quattro frame stabili. Inoltre, il runner salvava il full-page prima della verifica geografica. Non è emersa evidenza che attribuisca il timeout storico alla CPU o a un difetto del prodotto.

`page-readiness.js` ora attende, entro 5 secondi, stage e SVG visibili, layer geografico e CTM leggibili, tema caricato, `document.fonts.status === "loaded"` e viewport atteso. Campiona al massimo 45 frame e accetta solo se gli ultimi cinque campioni hanno quattro transizioni consecutive stabili entro 0,01 px. Il campionamento RAF ha una deadline indipendente di 2,5 secondi: se i callback si fermano, il runner fallisce senza attendere una promise RAF indefinita. Dopo il campionamento, ricontrolla viewport, misure e allineamento stage/SVG, tema, font e CTM.

La prima schermata fotografia è ora `viewportScreenshot`, catturata subito dopo la readiness e prima di axe o altri inspector; è l’evidenza della carta. Il campo `screenshotScope` identifica il normale screenshot full-page come overview/catalogo. Gli errori includono fase, route, viewport, URL, page/console/request/HTTP e screenshot viewport diagnostico acquisito prima di chiudere il context. Il report marca anche la chiusura del preview server.

Il runner accetta `QA_BROWSER_ENGINE=chromium|webkit`, senza fallback silenzioso. Chromium Playwright bundled è il default; il canale Chrome di sistema viene usato solo con `QA_BROWSER_CHANNEL=chrome` esplicito. WebKit rifiuta un channel incompatibile. `--wide`, `--matrix`, `--only`, axe strict e il filtro fail-closed restano disponibili. Le prove T3 non hanno eseguito la matrice completa.

## Regressioni e verifiche

- RED osservato: il nuovo test con sei frame stabili seguiti da oscillazione terminava `stable: true` col primo algoritmo. GREEN: la decisione ora considera il run stabile finale; altri test coprono geometria stabile e oscillazione per tutto il cap.
- Caso placeholder: dopo aver atteso e verificato l'SVG, il probe rende temporaneamente non disponibile `getScreenCTM()` per 150 ms e poi lo ripristina. Il report asserisce la transizione osservata `CTM unavailable → available`; readiness termina solo dopo la geometria stabile.
- Failure CLI controllati: geometria oscillante, SVG assente e `requestAnimationFrame` bloccato. `node scripts/qa/page-readiness-smoke.js` verifica JSON `FAIL`, motivo/fase, screenshot esistente, exit code nonzero, server chiuso e porta locale non più in ascolto. Tutti e tre i casi hanno superato questo contratto; i limiti osservati sono 45 frame (~750 ms), 5 s e 2,5 s rispettivamente.
- Chrome headless (`QA_BROWSER_ENGINE=chromium QA_BROWSER_CHANNEL=chrome`): 390×844, 1440×900, 3440×1440, probe CTM ritardato, resize 390→1440→390 e reload; 5/5 PASS, axe strict 0 violazioni. I viewport 390 e 3440 hanno inoltre passato 3 run ciascuno.
- WebKit Playwright: stessi 5 casi, 5/5 PASS, axe strict 0 violazioni; 390 e 3440 ripetuti 3 volte ciascuno.
- Readiness dei run principali: Chromium 755–889 ms; WebKit 763–908 ms. È il tempo del gate in queste fixture, compreso il campionamento di 45 frame (~0,75 s), non una misura del cold build, né una spiegazione dei timeout storici.
- Verifica finale: `npm test` 139 file, 1.084 test PASS e 3 skipped; `npm run build` PASS. Lo snapshot audit T1 aggiornato resta 0 advisory complessivi e 0 runtime. Non è un audit di sicurezza generale.
- Screenshot viewport e full-page sono stati prodotti nello stesso caso, con campi distinti. Esempi: `.superpowers/qa/t3-chromium-final/photography-390x844-390x844-viewport.png` e `fotografia-390x844-photography-390x844.png`. I report e le schermate QA restano in `.superpowers/qa/` ignorato da Git.

Comandi riproducibili:

```sh
node scripts/qa/page-readiness-smoke.js
QA_BROWSER_ENGINE=chromium QA_BROWSER_CHANNEL=chrome npm run qa:browser -- --strict-a11y --only photography-390x844 photography-delayed-geometry photography-1440x900-eight photography-3440x1440-eight photography-resize-reload --out .superpowers/qa/t3-chromium-final
QA_BROWSER_ENGINE=webkit npm run qa:browser -- --strict-a11y --only photography-390x844 photography-delayed-geometry photography-1440x900-eight photography-3440x1440-eight photography-resize-reload --out .superpowers/qa/t3-webkit-final
```

## Limiti

Le fixture bloccano i font remoti sostituendo il CSS Google Fonts con CSS vuoto: `document.fonts.status` verifica che non ci siano caricamenti pendenti, ma questi run non certificano Sora, IBM Plex Mono o Fraunces distribuiti. Restano da valutare font e foto definitivi, Safari su dispositivo reale, VoiceOver e zoom reale 200%. Axe e WebKit headless non chiudono questi gate. Nessun CSS di prodotto è stato modificato; nessuna azione live, rete esterna, form reale, push o deploy.

Riferimenti: [T1 dipendenze](2026-10-10-t1-dependencies.md), [T2 footer](2026-10-10-t2-footer.md), [checklist release](../release/personal-release-checklist.md). H1–H5 e C1–C5 restano aperti.
