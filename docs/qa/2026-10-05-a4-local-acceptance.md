# A4 — QA locale integrata e accettazione candidata

**Stato:** **APPROVED dal coordinatore il 2026-10-05** come audit locale A4. Il finding layout della home è classificato follow-up non bloccante per questa QA e da chiudere prima di C5.

**Commit codice verificato:** `a8c838fe48730fff454609a7339b54acf84e80c3` (`codex/personal-autonomous-prep-2026-10-05`). Il commit documentale successivo aggiorna soltanto questo report, la checklist e i registri collegati.

**Ambiente:** macOS; Node `v25.8.1`; npm `11.11.0`; Google Chrome `154.0.8037.97`; Vitest `4.1.11`; Vite `8.1.3`. La matrice usa il server di preview locale Vite e fixture sintetiche isolate.

## Esito

| Controllo | Esito | Evidenza |
| --- | --- | --- |
| Suite completa | PASS — 112 file, 959 test passati, 3 skipped | `npm test` |
| HTTP preview opt-in | PASS — 5 test | `RUN_PROJECTS_PREVIEW_HTTP=1 npm test -- scripts/projects-preview.integration.test.js` |
| Build standard | PASS — 0 progetti indicizzati | `npm run build`; `dist/generated/software/projects-index.json` è `[]` |
| Chrome + axe strict | PASS — 69/69 casi, 0 errori e 0 violazioni | `QA_BROWSER_CHANNEL=chrome npm run qa:browser -- --matrix --strict-a11y` |
| Audit completo dipendenze | PASS — 0 advisory riportati | `npm audit --json`, esito corrente del registry |
| Audit dipendenze runtime | PASS — 0 advisory riportati | `npm audit --omit=dev --json`, esito corrente del registry |
| Bundle Worker A3 | PASS — bundle statico locale, 42.185 byte | esbuild `0.28.1`, 21 file locali, 0 import esterni; non verifica runtime Cloudflare |
| Preflight sicurezza production/staging | FAIL atteso — configurazione incompleta | `npm run security:check` e `npm run security:check -- wrangler.json staging` |
| Zoom 200%, VoiceOver, telefono reale, contrasto manuale | UNVERIFIED | da eseguire su dispositivi e contenuti approvati |
| Font definitivi e Core Web Vitals live | UNVERIFIED | foglio Google Fonts intercettato con CSS vuoto; nessuna misura live |

I tre test saltati nella suite completa appartengono al gruppo HTTP esplicitamente opt-in; il successivo comando opt-in ha eseguito la suite interessata con 5/5 pass. Nessun test è stato omesso dalla matrice: i casi coprono sette viewport, i percorsi pubblici richiesti e fixture zero/uno/quattro/più record, titoli lunghi, cover mancanti/guaste, loading ed errore. Nessun overflow, problema di focus/tastiera, target primario sotto 44 CSS px, violazione reduced-motion o violazione axe (critical, serious, moderate, minor).

## Build, leakage e baseline locale

Il build standard ha creato 49 file in `dist/` e sei shell HTML; non vi sono file Markdown, cover o pagine generate dalle bozze. L'indice pubblicato contiene zero record e la scansione dei marker noti di QA/bozza non ha trovato fixture nel bundle. La dimensione gzip aggregata degli asset JavaScript è 141.528 byte (27 file); quella CSS è 13.712 byte (10 file). Sono totali degli asset di build, non il peso iniziale di una pagina specifica.

Nel browser, la mediana per caso di `domContentLoaded` è 99,2 ms e quella di `load` 99,7 ms. La mediana `transferSize` è 3.931.959 byte nel server Vite di sviluppo usato dalla matrice: include il grafo di moduli trasformati per la preview e non rappresenta il bundle di produzione. Le 83 risorse immagine registrate totalizzano 33.100 byte di trasferimento Resource Timing; sono richieste intercettate e servite con lo stesso SVG sintetico da 110 byte, non fotografie reali.

La somma osservata degli eventi Layout Shift (escludendo quelli con input recente, senza raggrupparli in finestre CLS) ha mediana `0,0095` e massimo `0,3643`. Il massimo è la home baseline a `844×390`; altri valori sopra `0,1` compaiono sulla home baseline a `768×1024`, `390×844`, `320×740` e `1024×768`, oltre alla fixture quattro progetti a `320×740` e alla cover guasta di Fotografia a `390×844`.

Una diagnosi locale ha confrontato Vite dev e `vite preview` sul build statico. Nel dev server gli eventi includono `personal-nav__links`/`personal-nav__brand` e `#site-footer`; nel build statico il footer contribuisce `0,0327` a `844×390` e `0,0148` a `390×844`.

Una riproduzione separata su Chrome `154.0.8037.97`, build statico e viewport `390×844` ha osservato questa sequenza: a `DOMContentLoaded` il contenitore `#landing` è ancora vuoto; il footer viene montato con il documento alto 21 CSS px, quindi si trova in cima; al successivo layout, mentre il landing si espande, il footer resta connesso al DOM ma finisce a `y=916`, fuori dal viewport. La voce `layout-shift` da `0,01477` rappresenta proprio il footer che esce dal viewport, non un elemento rimosso.

Il percorso del codice è coerente con la traccia: `src/pages/index.js` avvia il mount asincrono dello slot landing e quello del chrome in parallelo; `src/core/chrome.js` aspetta la risoluzione dei dati prima di montare nav e footer. Se il footer arriva mentre il contenuto React è ancora vuoto o parziale, compare in cima e poi viene spinto verso il fondo quando il landing si renderizza. La riproduzione indica quindi una gara nell'ordine di montaggio/aspetto tra landing e footer; non attribuisce il movimento alle regole di `footer.css`. Il dettaglio visivo della soluzione resta da scegliere durante la fase design, con font e contenuti definitivi. Questi valori non sono CLS session-window, non certificano le soglie Core Web Vitals e non vanno usati come claim di prestazione pubblica.

Report e screenshot matrix: `.superpowers/qa/browser/matrix-report.json` e `.superpowers/qa/browser/`. La diagnosi dev/build con le sorgenti degli shift è `.superpowers/qa/browser/layout-shift-diagnostic.json`. Log/evidenze A4 locali: `.superpowers/sdd/a4/`, incluso il ledger `progress.md`, i due JSON audit sanitizzati, il metafile del bundle Worker e il riepilogo dei comandi. Il report matrix intercetta il CSS Google Fonts con una risposta vuota: non certifica font finali, layout definitivo o prestazioni delle foto reali.

## Audit e preflight

Entrambi gli audit npm sono riusciti con rete disponibile al secondo tentativo: zero advisory nei risultati full e `--omit=dev`. Questo è il report di dipendenze corrente e non un'asserzione di assenza di vulnerabilità runtime sfruttabili.

Il preflight locale non è verde e non è stato corretto artificialmente. Production segnala bucket privato `MESSAGES_BUCKET` mancante/non valido, `TURNSTILE_SITEKEY` mancante e dichiarazione/lista `CONTACT_RATE_LIMITER` non valida. Staging riporta le stesse condizioni anche nel relativo blocco di ambiente. Nessun valore segreto è stato letto o stampato. Il Worker è stato bundlato localmente da `src/worker.js` con esbuild già installato: il controllo PASS attesta risoluzione statica degli import e generazione del bundle, non runtime, binding reali o deploy Cloudflare. Nessun dry-run Wrangler o operazione remota è stato eseguito.

## Limiti e gate

- A4 attesta solo verifiche locali sul commit codice sopra; non attesta il deploy, la configurazione Cloudflare reale, la privacy/retention del form o la release.
- Follow-up approvato ma ancora aperto per C5: ricontrollare layout/footer della home sul candidato di staging con font, contenuti e immagini definitivi. Il finding non blocca l'esito dell'audit locale A4 e non è dichiarato risolto.
- Da chiudere esplicitamente: bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging.
- C1 design/artwork/font, C2 contenuti e About, C3 origine canonica e scelta `/fotografia` o `/photography`, C4 verifiche live R0 e C5 accettazione/release restano condizionati. Il dominio foto custom è facoltativo.
- Prima di C5, ripetere il controllo layout shift della home con il build candidato e asset/font approvati, completare zoom, VoiceOver e telefono reale, e confrontare i percorsi live con lo stesso SHA che si intende promuovere.

Non sono stati eseguiti push, merge, deploy, comandi Cloudflare live, invii di form reali, migrazioni o cancellazioni.
