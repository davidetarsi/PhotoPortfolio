# QX2 — review percorsi e accessibilità

Stato: implementazione locale, evidenze miste; non è un gate di release né un’accettazione completa.
Checkout di riferimento: `11b94020b197b945f166b418fa2f8b55f93de3ca` (modifiche QX2 non committate; report prodotto sul relativo working tree).

## Esito sintetico

I tre journey sono ora registrati come passi distinti e mappati solo su celle con engine, browser/versione, rotta, scenario e viewport corrispondenti. Software e fotografia risultano PASS nelle prove complete Chromium/WebKit conservate; il menu globale passa a 390 px, ma a 1440 px la preview locale copre il link di navigazione e Playwright conferma che il banner intercetta il click. Quindi QX2 non è interamente PASS. Nessuna modifica alla UI del prodotto.

| Prova | Comando / browser | Esito e artefatto |
| --- | --- | --- |
| Chromium completo, passaggio intermedio | `QA_BROWSER_CHANNEL=chrome node scripts/qa/public-pages-browser.js --engine chromium --out .superpowers/qa/qx2-chromium-final` | Exit 1; 19 pagine, 3 errori. Software e album PASS; Global usava un link non disponibile nello stato ready; readiness loading contaminata dallo scroll al catalogo. [report](../../.superpowers/qa/qx2-chromium-final/report.json) |
| Chromium completo, dopo ripristino scroll | `QA_BROWSER_CHANNEL=chrome node scripts/qa/public-pages-browser.js --engine chromium --out .superpowers/qa/qx2-chromium-final2` | Exit 1; 20 pagine, 2 errori. Loading readiness torna a `stage.top=0`; Software e fotografia PASS. Global ancora non corretto in quel run. [report](../../.superpowers/qa/qx2-chromium-final2/report.json) |
| WebKit completo, prima delle ultime correzioni helper | `node scripts/qa/public-pages-browser.js --engine webkit --out .superpowers/qa/qx2-webkit` | Exit 1; 20 pagine, 3 errori; WebKit 26.6. Software/fotografia PASS, Global non ancora corretto. La smoke `/fotografia` loading rileva una richiesta API slow cancellata dal reload del journey; il helper successivo evita il reload quando la pagina è già sulla rotta, con test Vitest, ma non è stato ripetuto il browser run. [report](../../.superpowers/qa/qx2-webkit/report.json) |
| Chromium Global mirato | `QA_BROWSER_CHANNEL=chrome node scripts/qa/public-pages-browser.js --engine chromium --only journey-global-navigation --out .superpowers/qa/qx2-global-chromium-final2` | Exit 1; 2 pagine. 390×844 PASS; 1440×900 FAIL esplicito: `div[aria-label="Stato della preview"] intercepts pointer events`, URL resta `/software`, link presente/visibile, menu Fotografia non raggiunto. La verifica ha motivato di non manipolare scroll/layout per mascherare l’intercettazione. Il report è stato scritto prima dell’ultima correzione del live envelope; le osservazioni journey interne contengono il PASS/FAIL, ma l’aggregazione runner le aveva marcate UNVERIFIED. [report](../../.superpowers/qa/qx2-global-chromium-final2/report.json) |

La review indipendente finale ha reimportato i raw con l’adapter aggiornato: ciascun run completo (Chromium e WebKit) mappa 7 celle journey PASS e 2 celle Global FAIL; il probe Global Chromium produce una cella PASS mobile e una FAIL desktop. Le celle non eseguite sono UNVERIFIED. Non è stato avviato un nuovo browser run dopo la diagnosi dell’intercettazione.

Una prima esecuzione Chromium aveva terminato exit 0 e riportato 19 pagine PASS, ma la review ha dimostrato un falso PASS (Response Playwright con `status()` funzione, passi NOT_RUN e Global FAIL). Il report raw fu sovrascritto accidentalmente dal run interrotto successivo; il riepilogo storico verificato è in [first-browser-review.md](../../.superpowers/sdd/2026-10-15-qx2-journeys-accessibility/first-browser-review.md). Non è accettato come evidenza verde.

## Review dei cinque focus

- Reload/Back: il percorso software attraversa home → indice → PackLog → reload → Back → About. Il link del progetto deve essere raggiungibile con la navigazione da tastiera dopo Back; i passi successivi non passano se un passo fallisce.
- Loading/errore: nel loading menu e uscita sono provati prima del rilascio del gate slow. Errore e catalogo vuoto verificano menu operabile e assenza di marker obsoleti; il journey non richiede controlli che lo stato non mostra.
- Overlay album: il link del catalogo apre l’album; Axe scansiona contenuto iniziale e overlay; Escape chiude e verifica focus sull’opener e URL della mappa.
- Stati vuoti/lenti: fixture sintetiche; niente dati obsoleti nella risposta error/empty. Il riuso della route corrente evita la cancellazione intenzionale dell’API slow. La correzione non ha ricevuto un nuovo run WebKit integrale, quindi il risultato smoke loading WebKit resta da confermare.
- Axe: violazioni sono FAIL; scanner non disponibile o evidenza mancante è UNVERIFIED. Un array vuoto senza scansione registrata non passa. Test mirati coprono il comportamento.

Il target negativo controllato rimuove la scheda progetto in una fixture: il passo `find-project-card` è FAIL e le dipendenze sono NOT_RUN; la sonda verifica il FAIL atteso senza rendere verde il journey normale. Gli esiti dei flow indipendenti restano isolati.

## Limiti e accettazione residua

La causa del Global desktop è nel banner `Bozza locale` aggiunto dal server preview del test: l’evidenza browser mostra pointer interception, non un difetto accertato della UI pubblicata. Il probe WebKit eseguito prima delle ultime correzioni documenta lo stesso link errato originario e non certifica la causa banner per WebKit. Nessun browser run aggiuntivo è stato avviato dopo la diagnosi su indicazione della review; il Global a 1440 px resta FAIL/da risolvere nel perimetro preview.

Chrome è stato opt-in tramite `QA_BROWSER_CHANNEL=chrome`: versione riportata 155.0.8059.40, browser di sistema; non certifica il browser Linux pinned. WebKit Playwright 26.6 non sostituisce Safari reale. Font remoti bloccati, contenuti sintetici, dati editoriali non approvati e accettazione con Safari/VoiceOver, device reali e zoom 200% restano fuori da questa prova. Nessun submit reale, link esterno, download o deploy.
