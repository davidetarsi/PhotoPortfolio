# Checklist staging e release — sito personale

**Stato:** A4 locale **APPROVED dal coordinatore il 2026-10-05**; checklist preparata ma non eseguita. Nessun deploy è autorizzato da questa checklist.

## Snapshot storico A4 — 2026-10-05

- Commit codice A4: `a8c838fe48730fff454609a7339b54acf84e80c3` sul branch `codex/personal-autonomous-prep-2026-10-05`.
- Report: [accettazione QA A4](../qa/2026-10-05-a4-local-acceptance.md).
- Al 2026-10-05: test e build locali PASS, browser matrix 69/69, audit completo/runtime 0 advisory. Non è lo stato attuale dell'audit: consultare lo snapshot V3 sotto.
- Preflight production/staging: FAIL atteso finché bucket privato, Turnstile e rate limiter non risultano configurati e verificabili.
- Bundle Worker: generazione statica locale PASS con esbuild; runtime Cloudflare/binding live restano da verificare in staging.
- Baseline browser: fixture sintetiche in Vite dev; fotografia reale, font definitivi, QA manuale e Core Web Vitals live non verificati.
- Follow-up QA non bloccante: spostamento residuo `#site-footer` nel build statico locale; ricontrollarlo con i contenuti approvati prima di chiudere C5.

## Snapshot V3 locale — 2026-10-08

- Codice verificato: `edfda82c4df69a4f435127609393389ef05bc2e9`; report [V3 readiness locale](../qa/2026-10-08-local-readiness.md). Questa baseline non sostituisce il candidato A4 storico sopra e non è una decisione di release.
- `npm test`: 136 file, 1.071 passati, 3 skipped; `npm run build`: PASS. QA browser con `QA_BROWSER_CHANNEL=chrome`: 14/14 pagine, zero errori e violazioni axe. Esecuzione locale con Chrome di sistema, non certifica Safari/WebKit né accessibilità completa.
- Audit npm: 8 record pacchetto (4 moderate, 4 high), 3 advisory unici, tutti dev; `npm audit --omit=dev`: zero. Production/staging preflight FAIL per configurazione locale incompleta. Non leggere secret né assumere stato live.
- Footer layout-shift riprodotto 6/6 cold load; somme eventi nel report, non CLS session-window. Rivalutare con asset/font approvati. Le bozze progetto non sono contenuti approvati.
- In questo ambiente browser: `QA_BROWSER_CHANNEL=chrome` perché Chromium/WebKit bundled non sono disponibili. Safari/WebKit resta UNVERIFIED. Nessuna modifica a dipendenze/codice prodotto o ambiente live.
- Review finale Codex e controlli indipendenti completati nel report V3: suite/build PASS, fotografia ultrawide PASS isolata dopo un timeout nel controllo concorrente. I limiti restano dichiarati, nessun gate C1–C5 viene chiuso.

## Snapshot tecnico locale T1–T3 — 2026-10-10

- Verifica eseguita sul branch `codex/personal-autonomous-prep-2026-10-05`, base `cec2381`; report [T1 dipendenze](../qa/2026-10-10-t1-dependencies.md), [T2 footer](../qa/2026-10-10-t2-footer.md) e [T3 browser reliability](../qa/2026-10-10-t3-browser-reliability.md). Questo snapshot registra prove locali e non è accettazione di release.
- T1 audit aggiornato: zero advisory totali e runtime; runtime verificato con le dipendenze in lock. T3: suite completa 139 file, 1.084 test PASS, 3 skipped; build PASS.
- T3 Chromium headless e WebKit Playwright: 5/5 scenari per engine, axe strict zero violazioni; 390×844 e 3440×1440 ripetuti tre volte per engine. Failure controllate (geometria oscillante, SVG assente, RAF fermo) producono FAIL diagnostico con screenshot, exit nonzero, server chiuso e porta locale rilasciata.
- Queste fixture non certificano font remoti definitivi, Safari/iPhone/iPad reali, VoiceOver, zoom reale al 200%, contenuti/asset approvati o comportamento live. H1–H5 e C1–C5 restano OPEN; nessun deploy, migrazione, push o invio form reale è stato eseguito/autorizzato.

## Gate e responsabilità

T1–T3 revisionati da Codex il2026-10-10 sul codice `92b16a5`: [report finale indipendente](../qa/2026-10-10-technical-fixes-review.md). I follow-up dipendenze/footer/runner sono chiusi localmente; gli stati OPEN sotto restano invariati. L'accettazione con asset/font reali e in staging non è sostituita da queste prove.

| Gate | Owner | Dipendenze ed evidenza richiesta | Stato |
| --- | --- | --- | --- |
| C1 — design finale | Davide | Decisioni D01/D02: artwork e composizione Software, font distribuiti, teaser e shell About/galleria; approvazione visuale del build | OPEN |
| C2 — contenuti | Davide | Testi, ruolo/risultati, CTA, progetti, immagini con diritti e About approvati; almeno due percorsi Software reali | OPEN |
| C3 — SEO e rotte | Davide | Origine canonica HTTPS, `/fotografia` o `/photography`, manifest album e redirect decisi; anteprime social raggiungibili | OPEN |
| C4 — sicurezza live R0 | Davide + owner infrastruttura | Bucket messaggi privato per ambiente; Turnstile, limiter e Access verificati; decisione sull'eventuale migrazione dei messaggi, con backup e lettura verificata prima di ogni rimozione | OPEN |
| C5 — staging e promozione R6 | Davide | C1–C4, zoom/VoiceOver/telefono, flussi pubblici e admin in staging, stesso SHA testato e promosso, accettazione esplicita | OPEN |

Prima di qualsiasi release va decisa anche la policy di privacy e retention del form: non introdurre copy legale o durate di conservazione per supposizione.

## Sequenza staging → produzione

1. Chiudere le decisioni C1–C4 e registrare dominio, percorsi, contenuti e configurazione d'ambiente approvati. Mantenere staging separato da produzione.
2. Prima di modifiche a dati o configurazione, registrare lo stato corrente e predisporre backup verificabili. Per i messaggi, accertare se la migrazione serve; non rimuovere dati finché copia e lettura del backup non sono state verificate.
3. Verificare che bucket e protezioni siano corretti per ogni ambiente e che `security:check` superi production e staging senza valori placeholder. Non includere valori segreti nei report.
4. Costruire e distribuire in staging un commit identificato; annotare SHA, configurazione non sensibile e riferimento alla distribuzione. Eseguire smoke test di home, Software, Fotografia, About/contatti, galleria, URL profonde/404, SEO, CSP, accesso admin, invio controllato del form e gestione errori. Gli invii e i dati usati devono essere esplicitamente autorizzati e non confondersi con messaggi reali.
5. Completare zoom al 200%, VoiceOver e telefono reale. Ricontrollare la home e gli spostamenti di layout con font, contenuti e immagini approvati. Conservare report, screenshot, log senza PII e decisione di accettazione.
6. Prima della promozione, identificare la versione live corrente e quella precedente recuperabile, verificare dove si trova l'artefatto build e provare la procedura di rollback nell'ambiente di staging. Il metodo operativo effettivo dipende dal workflow scelto e va registrato; non assumere una CLI non verificata.
7. Solo dopo accettazione esplicita, promuovere lo stesso SHA validato in staging. Eseguire smoke test post-promozione e monitorare errori e form. In caso di regressione, interrompere la promozione e applicare il rollback verificato alla versione precedente; registrare esito e dati preservati.

## Condizioni di stop

Fermare la release se il candidato differisce dallo SHA accettato, un gate C1–C5 non è chiuso, i backup/rollback non sono verificabili, il preflight non passa, i percorsi principali falliscono, i controlli manuali richiesti non sono stati eseguiti, il follow-up layout home non è stato rivalutato su asset/font approvati o la privacy/retention del form non è stata decisa. Le bozze e le fixture locali non diventano contenuti pubblici senza approvazione.
