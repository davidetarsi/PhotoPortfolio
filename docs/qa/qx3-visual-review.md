# QX3 — verifica visuale e responsive

Esito codice: matrice e adapter integrati; `npx vitest run --config vite.config.js scripts/qa/quality scripts/qa/visual scripts/qa/viewport-cases.test.js scripts/qa/pipeline/run.test.js scripts/qa/pipeline/report.test.js` → 11 file, 83 test passati.

La matrice contiene 25 casi per browser: mappa e album fotografia a 320×568, 390×844, 768×1024, 1440×900 e 3440×1440; home, indice Software e About a 390×844, 768×1024, 1440×900 e 3440×1440; dettaglio Software a 390×844, 768×1024 e 1440×900. L’album entra da `/fotografia` e registra la route osservata `/qa-photo-1`; route, stato, viewport e browser sono confrontati esattamente.

La capture corrente è in `.superpowers/qa/qx3-candidates/`: `CAPTURED`, 50/50 casi completati, 50 immagini candidate e 50 misure geometriche. Runtime osservati: Chrome 155.0.8059.40 (canale di sistema), WebKit 26.6, Playwright 1.63.0; digest font locale `15c4eacb139ef658b568818de48fd54635d73f2c818b5b54f8b55588a22546e3`. Google Fonts è bloccato dal runner; il fallback locale non rappresenta approvazione del design finale.

L’adapter produce 50 PASS geometrici dalle misure completate e 50 UNVERIFIED visivi: una capture non è un confronto pixel e non approva golden. Il confronto QA02 non è stato eseguito perché mancano baseline e approvazione umana per questo ambiente. Non è stato cambiato il runner di snapshot né la policy owner.

La geometria verifica dimensioni documentali, overflow orizzontale e rettangolo misurato dell’elemento principale o del dialogo album. Non valuta composizione, usabilità, Safari su dispositivo reale o accettazione umana. Non sono state cambiate UI o fixture del prodotto; gli artefatti restano fuori da Git.
