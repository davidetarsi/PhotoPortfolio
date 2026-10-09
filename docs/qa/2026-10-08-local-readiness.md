# V3 — Readiness locale (2026-10-08)

Aggiornamento successivo (2026-10-10): il limite del runtime WebKit è superato e il difetto della carta è corretto/revisionato nel [report di ripresa V1](2026-10-09-webkit-resumption.md). Le sezioni sotto restano lo snapshot dell'audit dell'8 ottobre; Safari reale, footer, dipendenze e gate live non vengono chiusi da questo aggiornamento.

## Esito

**Readiness locale parziale.** Suite e build sono PASS sul codice `edfda82c4df69a4f435127609393389ef05bc2e9`. Il rerun browser Chrome ha 14/14 pagine, zero errori e zero violazioni axe. L’audit dipendenze rileva 3 advisory unici (4 moderate, 4 high come record di pacchetto, tutti dev); l’audit runtime è a zero. I preflight production/staging restano FAIL per configurazione locale incompleta. Il residuo di layout della home è riprodotto e resta aperto. Nessuno di questi risultati chiude C1–C5 o H1–H5.

Il branch testato era `codex/personal-autonomous-prep-2026-10-05`; V3 non ha modificato codice prodotto, dipendenze o configurazioni. I risultati npm sono snapshot dell’8 ottobre 2026.

| Controllo | Esito | Evidenza |
| --- | --- | --- |
| Suite completa | PASS — 136 file, 1.071 test passati, 3 skipped | `npm test` |
| Build + atlas | PASS — build Vite; atlas deterministico, 200.647 byte | `npm run build` |
| Dist / bozze | PASS — 51 file totali, 6 shell HTML, indice Software `[]`, nessun Markdown o file draft/fixture | scansione locale di `dist/` dopo il build |
| Browser comune | PASS — 14 pagine, 0 errori, 0 violazioni axe | `QA_BROWSER_CHANNEL=chrome npm run qa:browser -- --strict-a11y --only baseline --out /private/tmp/v3-browser-smoke` |
| Audit completo | FAIL — 8 record di pacchetto: 4 moderate e 4 high; 3 advisory GHSA unici, tutti dev | `npm audit --json` |
| Audit runtime | PASS — 0 advisory | `npm audit --omit=dev --json` |
| Preflight production | FAIL atteso — bucket messaggi, sitekey e limiter incompleti | `npm run security:check -- wrangler.json production` |
| Preflight staging | FAIL atteso — stessi 4 rilievi production e 4 rilievi aggiuntivi nello staging | `npm run security:check -- wrangler.json staging` |
| Footer home su build statico | Misura completata; residuo riprodotto in 6/6 cold load | script temporaneo Chrome Playwright; output `/private/tmp/v3-static-smoke.json` |
| HTTP 404 arbitrario nel browser | UNVERIFIED — Vite Preview risponde con fallback SPA 200 | Worker non incluso nel preview statico; test Worker verificano il 404 di album inesistente |
| Safari/WebKit reale, telefono, VoiceOver, zoom 200%, font e foto definitivi | UNVERIFIED | richiedono runtime, dispositivi e contenuti approvati |

I tre skipped appartengono al gruppo HTTP opt-in, escluso intenzionalmente dalla suite completa; il piano V3 non richiedeva di chiamare l’integrazione HTTP live. Gli altri controlli di sicurezza qui descritti usano configurazioni e dipendenze locali. Non sono state effettuate chiamate Cloudflare, invii di form reali, deploy, migrazioni o accessi a segreti.

## Audit npm e follow-up tecnico

`npm audit --json` conteggia 8 record/package vulnerabili; non sono 8 advisory distinti. La risposta del registry contiene 3 GHSA distinti. `npm audit --omit=dev --json` restituisce zero e classifica i nodi segnalati nel grafo dev; questo risultato non dimostra da solo l’assenza dal bundle o la non sfruttabilità. L’ispezione degli import colloca `gray-matter`/`sanitize-html` nei soli `build-projects`/preview e `sharp` negli strumenti locali; l’effettiva composizione/sfruttabilità dei bundle non è certificata dall’audit npm.

| Advisory | Nodo vulnerabile e catena rilevata | Condizione descritta dall’advisory | Rimedi riportati da npm |
| --- | --- | --- | --- |
| [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w), high | `wrangler@4.146.0 → miniflare@5.20261001.0-alpha → sharp@0.35.4`; il progetto ha anche un `sharp@0.35.5` diretto già corretto | Problema di memoria nella libreria librsvg; in condizioni runtime specifiche può arrivare a RCE su Linux glibc. L’advisory indica `sharp@0.35.5` come patch. | Aggiornamento compatibile disponibile; nessuna modifica applicata. |
| [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q), high | `source-map-js@1.2.1`, transitive da `postcss` (Vite e sanitize-html) e da `css-tree` (jsdom); tutto nel grafo dev | Una source map indicizzata con offset di sezione estremamente grande può bloccare sincronicamente l’event loop. Patch advisory `1.2.2`. | Aggiornamento compatibile disponibile; nessuna modifica applicata. |
| [GHSA-hp3w-g68c-fv3c](https://github.com/advisories/GHSA-hp3w-g68c-fv3c), moderate | `gray-matter@4.0.3 → js-yaml@3.15.2 → argparse@1.0.10 → sprintf-js@1.0.3`; 4 nodi del grafo propagano lo stesso advisory | Una format string controllata dall’attaccante con precisione oltre i limiti ECMAScript può causare `RangeError` non gestita; l’advisory non dichiara una versione patched di `sprintf-js`. | npm propone `gray-matter@2.0.1` marcato semver-major. Non è un aggiornamento compatibile da applicare automaticamente. |

Il follow-up dipendenze è distinto dai gate umani: una task tecnica può valutare il refresh compatibile di `wrangler`/`miniflare`/`sharp` e il lockfile per `source-map-js`, poi ripetere audit e suite. La catena `gray-matter` richiede un’analisi di compatibilità separata; l’output npm non giustifica il downgrade major proposto. Nessuna remediation è stata applicata in V3.

## Preflight sicurezza

Production termina con exit 1 e quattro rilievi: `MESSAGES_BUCKET` assente/non valido, `TURNSTILE_SITEKEY` assente, lista `ratelimits` assente e `CONTACT_RATE_LIMITER` non valido. Staging termina con exit 1 per gli stessi quattro rilievi e altri quattro sul blocco `env.staging`.

Il controllo è locale e statico. Non legge né verifica il secret remoto `TURNSTILE_SECRET` e non può provare che un bucket R2 esistente sia privato, né che binding e limiter siano configurati nell’ambiente live. Le failure sono gate aperti, non placeholder da completare in questa task.

La suite passata comprende i test di Access/JWKS, Turnstile, limiter/form, header, routing, SEO e sitemap: i test usano chiavi, bucket, binding e risposte `fetch` sintetiche/iniettate. Non viene effettuata una chiamata esterna nei test. La produzione di header statici viene verificata separatamente dal preflight.

## SEO, rotte e bozze

Il build senza `PUBLIC_SITE_ORIGIN` non inserisce canonical nelle shell home, Software e About; i test `publicPageSeo` e `sitemap` verificano canonical opt-in e sitemap fail-closed. La scelta dell’origine canonica e `/fotografia` versus `/photography` rimane aperta.

Il rerun `--strict-a11y --only baseline` usa Chrome headless e fixture intercettate, con richieste esterne bloccate: comprende home, Fotografia, Software, due dettagli, About e album a 390×844 e 1440×900. Risultato 14/14, zero errori console/route, zero overflow o violazioni axe; il harness verifica tastiera, focus e interazioni pertinenti. È una QA locale sintetica, non una certificazione WCAG.

Il probe sul build statico ha aperto home, Software, About, Fotografia, album diretto e album inesistente. Tutte le shell note hanno risposto 200; l’album inesistente ha mostrato “Album non trovato.”. Il path arbitrario `/v3-route-not-found` è tornato alla shell home con HTTP 200 perché Vite Preview usa il fallback SPA e il plugin `devRouteFallback` è applicato solo al server di sviluppo. Il risultato non dimostra il comportamento del Worker in produzione; resta UNVERIFIED nel browser statico. Il Worker ha test locali per il 404 dell’album sconosciuto.

L’indice generato è vuoto (`[]`) e `dist/` non contiene file Markdown, cover bozza o fixture. La matrice browser con due schede sintetiche non è una pubblicazione: usa API intercettate, mentre build e probe statico usano indice Software vuoto. Nessuna bozza è stata copiata in `content/projects/`.

## Footer e limiti della misura

Chrome `155.0.8059.39` ha eseguito tre cold load con nuovo browser context per viewport, sul build statico loopback e con le API di fotografia intercettate da fixture. `PerformanceObserver` per `layout-shift` era supportato in tutti i run. La pagina home non contiene immagini; il CSS Google Fonts è stato intercettato e restituito vuoto. Risorse trasferite: 100.777–101.077 byte, solo build locale e fixture; i tempi osservati non descrivono una visita reale.

| Viewport | Somma eventi Layout Shift per run* | Eventi con sorgente nel footer | Footer a fine misura |
| --- | --- | --- | --- |
| 390×844 | 0,014771 · 0,019496 · 0,019496 | 0,014771 in tutti i run | `y=916,44`, documento 937 px |
| 1440×900 | 0,010130 · 0,010130 · 0,010130 | 0,010130 in tutti i run | `y=1029,20`, documento 1.050 px |

\* Somma di tutti gli eventi senza `hadRecentInput`, senza raggrupparli in finestre di sessione: non è CLS standard né un Core Web Vital. A 390×844, un ulteriore evento da 0,004725 riguarda la card di fotografia in due run. L’evento attribuito al footer lo sposta dal bordo iniziale del documento a una posizione fuori dal viewport, coerente con il residuo A4.

La traccia riproduce la gara di montaggio già documentata: la home monta landing e chrome in parallelo; il chrome può inserire il footer mentre la landing è vuota o ancora in caricamento. La misura usa contenuto Software vuoto e font fallback; non dimostra quale presentazione finale sia preferibile con copy, immagini e font approvati. Non ho modificato il prodotto né scelto una soluzione visiva. Un follow-up tecnico agente-eseguibile può diagnosticare/proporre e validare una correzione del mount/layout preservando il design; la verifica finale con asset approvati e accettazione restano parte di C5 in staging.

## Bozze da approvare

Entrambe le schede sono bozze locali non pubblicabili e usano cover placeholder. Per ciascuna Davide deve decidere titolo/slug, riepilogo, tecnologie da mostrare, ruolo personale, stato reale, risultato da raccontare e immagine/diritti della cover. La CTA disponibile è il link alla repository; README e bozza non provano una demo o uno store.

- PackLog: proposta `PackLog` / `packlog`; riepilogo su inventario di più case e checklist di viaggio; stack citato Flutter, Dart, Riverpod, Drift, SQLite, GoRouter, Freezed, Geoapify. Ruolo, stato e risultato sono da verificare; sostituire `packlog-draft-cover.svg` con screenshot autorizzato.
- Photo Portfolio Template: proposta `Photo Portfolio Template` / `photo-portfolio-template`; riepilogo su template portfolio, album e dashboard protetta; stack JavaScript, Vite, Cloudflare Workers/R2 e Terraform. Ruolo, stato e risultato sono da verificare; la demo live non è indicata come disponibile; sostituire la cover placeholder con screenshot autorizzato.

## Gate e handoff

| Gate | Stato dopo V3 | Evidenza/decisione ancora necessaria |
| --- | --- | --- |
| C1 / H1 — design | OPEN | Accettazione di Software, About, galleria e font definitivi. |
| C2 / H2 — contenuti | OPEN | Approvare testi, ruolo, risultati, CTA, foto/diritti e almeno due schede Software. |
| C3 / H3 — dominio e rotte | OPEN | Scegliere origine canonica, rotta fotografica/redirect, privacy e retention; dominio foto opzionale. |
| C4 / H5 — sicurezza live | OPEN | Bucket privati, Turnstile, limiter/Access, eventuale migrazione con backup e autorizzazione. |
| C5 / H4–H5 — staging e accettazione | OPEN | Verifica completa staging e stesso SHA, dispositivo reale, Safari, VoiceOver, zoom 200%, footer con asset approvati e accettazione prima della promozione. |

V1 resta **UNVERIFIED** su WebKit/Safari; V2 ha 57 casi Chrome PASS nel report, con limite dell'uscita del primo processo documentato e accettazione visuale umana ancora aperta. L'audit V3 è revisionato da Codex; readiness parziale, non approvazione di release. Nessun push, merge, deploy, migrazione, modifica Cloudflare o pubblicazione è stato eseguito.

## Review finale indipendente — Codex

Diff della coda locale dalla base `0b50de9` letto; ultimo commit implementatore `8ce81fb`. Sono cambiate documentazione e strumenti QA, non prodotto, dipendenze, focus/zoom o dati geografici.

- Test mirati indipendenti: `npx vitest run scripts/qa/viewport-cases.test.js scripts/qa/photography-geography.test.js`, 2 file/6 PASS.
- `npm test -- --reporter=dot`: exit 0, 136 file, 1.071 PASS e 3 skipped. L'output contiene warning React `act` nei test fotografici preesistenti; non è un'esecuzione senza warning. Da ripulire come debito di test, non da scambiare per errori runtime.
- `npm run build`: exit 0, atlas deterministico 200.647 byte, indice Software 0, 138 moduli trasformati.
- Browser indipendente con suite concorrente: About 1920×1080 e album 1920×1080 PASS; fotografia 3440×1440 timeout al ready selector di 15 secondi. Report `/private/tmp/photo-v-root-final/report.json` (FAIL, non occultato). Causa non determinata.
- Ripetizione isolata dello stesso caso fotografia: exit 0, 1 pagina PASS, 0 errori/violazioni axe. Report `/private/tmp/photo-v-root-photography-recheck/report.json`. Non prova una causa né cancella il timeout precedente; resta un follow-up di robustezza della QA sotto carico.
- Screenshot viewport ultrawide controllato: costa e isobate estese, coerenti con la trasformazione. La cattura full-page dà un risultato diverso e non è usata come prova della composizione. Nessun fix prodotto giustificato da questa discrepanza.

Verdetto: **requisiti dell'audit locale e qualità del diff approvati**, con limiti/follow-up dichiarati. Safari, footer, bonifica dipendenze e infrastruttura live non sono dichiarati risolti.

### Copertura accessibilità e privacy della review

Le checklist delle skill accessibilità/privacy distinguono prove da assenze di prova, non certificano conformità normativa.

| Controllo accessibilità | Stato e confine |
| --- | --- |
| WCAG completa; screen reader; controllo motorio/Switch Control; thumb-zone | UNVERIFIED: accettazione manuale, non coperta da axe |
| Contrasto testo | PASS per casi axe con fixture/font fallback; asset definitivi da ricontrollare |
| Contrasto icone/bordi e sicurezza per daltonismo | UNVERIFIED complessivamente; SVG decorativo non certificato da axe |
| Target primari | PASS nella matrix a 44 CSS px; non prova di ogni controllo possibile |
| Focus, ordine primario e non oscuramento | PASS nei flussi automatizzati/overlay; VoiceOver aperto |
| Reduce motion | PASS negli assert; impostazioni OS reali non modificate |
| Testo/zoom 200% | UNVERIFIED: ridurre viewport non equivale a zoom reale |
| Dark/light come preferenza globale | N/A: nessuna preferenza tema introdotta; due identità visive testate nei rispettivi casi |
| Autenticazione accessibile | UNVERIFIED per Access live; nessun login pubblico proprio in questa coda |
| Ridondanza entry | N/A nei flussi di navigazione verificati; form reale non inviato |

| Controllo privacy/sicurezza UX | Stato e confine |
| --- | --- |
| Biometria e gestione dispositivi account | N/A per portfolio pubblico; provider Access esterno non auditato live |
| Permessi storage/location e spiegazioni | N/A nei flussi pubblici verificati: nessun permesso OS richiesto; pipeline admin non auditata live |
| Dati a riposo/in transito, campi sensibili, 2FA Access | UNVERIFIED live: C4; test locali non provano configurazione remota |
| Preferenze notifiche | N/A per centro notifiche utenti assente; destinatario form fuori scope |
| Policy privacy, consenso/export/cancellazione e retention | UNVERIFIED: H3/C4, nessuna policy inventata o conformità GDPR certificata |
| Dichiarazione analytics/font esterni | UNVERIFIED sul deploy finale; richieste esterne bloccate/intercettate nella QA |

Priorità: compatibilità Safari (major segnalato, non riprodotto qui); protezioni e bucket live prima della release (gate bloccante); accettazione manuale/asset/privacy. Bonifica advisory e fix footer sono follow-up agente-eseguibili, non compiti da eseguire a mano per Davide.
