# Davide Tarsi — PhotoPortfolio

Questo repository alimenta il sito personale di Davide Tarsi.

Il progetto ha due aree distinte:

- **Software** — indice e pagine statiche dei progetti dichiarati in `content/projects/`.
- **Photography** — un portfolio autonomo per fotografia sportiva, di viaggio e altri
  lavori fotografici.

`/fotografia` è una pagina autonoma e condivisibile. Finché la parte Software non è
pronta, la home `/` rimanda lì (`public/_redirects`, redirect temporaneo 302); la home
Software resta nel codice (`custom/landing/`) per quando tornerà in `/`.
Il profilo e i contatti sono raccolti in `/about`.

## Fotografia e repository upstream

L'area Photography deriva da [PhotoPortfolioTemplate](https://github.com/davidetarsi/PhotoPortfolioTemplate)
e viene sincronizzata periodicamente. Il template contiene l'implementazione generica
della galleria, del dashboard e del deploy; questo repository mantiene invece il
contenuto e le decisioni specifiche del sito personale.

Le istruzioni generiche di installazione e personalizzazione sono mantenute nel
[repository upstream](https://github.com/davidetarsi/PhotoPortfolioTemplate), in
particolare nel suo `README.md`, `CUSTOMIZING.md` e nella documentazione del runbook.
Qui non vengono ripetuti valori specifici di deploy né segreti.

## Sviluppo locale

Richiede Node.js 22.12.0 o superiore. I comandi principali sono:

```bash
npm ci
npm run dev
npm test
npm run build
npm run qa:browser
npm run qa:all -- --profile core
```

`qa:all` esegue in serie unit test, build e controlli browser Chromium/WebKit,
footer e readiness; salva `report.md`, manifest e artefatti in
`.superpowers/qa/<runId>`. Exit 3 indica verifica incompleta, per esempio un
engine Playwright assente: il comando non installa browser. È una verifica locale
deterministica, non autorizza push/deploy e non sostituisce prove su Safari,
dispositivi reali, accessibilità manuale o staging.
Ogni run include anche `quality.json` e `quality.md`, con la matrice supplementare
per rotta e flusso. Il report distingue `coreStatus` dalla copertura: dati mancanti
restano `UNVERIFIED`, mentre un problema nello scrivere il supplemento lascia
recuperabili manifest e report QA01 e segnala la copertura incompleta senza
modificare l'exit code core.

La suite visuale si avvia separatamente con
`npm run qa:visual -- --mode capture --out /percorso/nuovo/visual`. Scrive PNG
candidati e SHA-256 nel run; non approva né aggiorna baseline. Il confronto richiede
`QA_VISUAL_APPROVAL_PATH` e `QA_VISUAL_BASELINE_ROOT` forniti da configurazione fidata
del coordinatore; se mancano, risponde UNVERIFIED senza avviare i browser. Il controllo
locale verifica schema, path, realpath, symlink e digest, ma sul Mac con lo stesso UID
non può provare ownership indipendente: l'enforcement root-owned è demandato al runner
Linux QA05. `--update-snapshots` è rifiutato. I font Google sono bloccati e si usano
fallback locali: i candidati servono per testare la pipeline, non rappresentano il
design finale né chiudono G-VISUAL.

La verifica browser -> Worker locale -> R2 locale si esegue con
`node scripts/qa/worker/run.js --out /percorso/nuovo/worker`. Usa Chromium e WebKit
in serie, senza scaricare browser; `QA_BROWSER_CHANNEL=chrome` abilita Chrome di
sistema in modo esplicito. Harness, cache configurabile e report restano isolati,
Siteverify/notifiche sono mockati e il test verifica che i messaggi restino nel
bucket privato. La suite entra nel profilo `extended`; nel profilo `core` non cambia.
Non verifica Cloudflare remoto, staging, Safari reale o l'accettazione di G-VISUAL.

La configurazione Cloudflare, gli identificativi degli ambienti e i secret restano
fuori da questo README e vanno gestiti secondo la procedura di sincronizzazione.

I canonical, `og:url` e `/sitemap.xml` sono opt-in tramite `PUBLIC_SITE_ORIGIN`, letto
dalla build Vite e dal Worker. Finché l'origine non viene scelta, canonical e `og:url`
personali sono omessi e la sitemap risponde `503` non cacheabile; la build rifiuta un
valore configurato non valido e il Worker risponde `503` senza divulgarlo. L'host della
request non viene usato come fallback. Configurare l'origine reale resta parte del gate
C3; non inserire hostname di preview o valori d'esempio in `wrangler.json`.

## Documentazione del sito personale

- [QA autonoma sulla VPS: decisioni e architettura](docs/superpowers/specs/2026-10-11-vps-autonomous-qa-design.md) · [audit iniziale di sola lettura](docs/qa/2026-10-11-vps-readonly-audit.md) — pipeline indipendente dal Mac ancora da collaudare. Node/Restic e controller backup installati **inattivi**; pilot transitorio separato, nessun nuovo servizio permanente/timer o riavvio.
- [Piani esecutivi QA01–QA08 e stato corrente](docs/roadmaps/2026-10-11-autonomous-qa-execution-index.md) · [contratti comuni](docs/qa/2026-10-11-autonomous-qa-contracts.md) — piani approvati, un Luna 6 alla volta e review Codex. Pilot Chromium VPS riuscito; QA04 live, altre suite native, runner permanente e QA06–08 remoti restano aperti: non è ancora una pipeline Mac-spento pronta.
- [Roadmap operativa P1–P4: runner e integrazione moduli](docs/roadmaps/2026-10-16-qa-runner-integration.md) — affidabilità unit/build, runner minimo, core/extended e QX, disconnessione/report. Un Luna 6 per punto; backup richiesto per attivazione permanente, non per preparazione locale.
- [Copertura integrata qualità, UX e SEO](docs/superpowers/specs/2026-10-15-quality-coverage-ux-seo-design.md) · [indice QX0–QX6 e rilievi aperti](docs/roadmaps/2026-10-15-quality-coverage-index.md) — implementazione locale revisionata con un Luna 6 per piano e review Codex. Verifica finale: 1694 test PASS/3 skip preesistenti e build PASS; non equivale a QA browser tutta verde o accettazione umana. Runner VPS permanente ancora separato.
- [Prestazioni production-preview](docs/qa/qx4-performance-review.md) (`qa:performance`) · [SEO tecnica locale](docs/qa/qx5-seo-review.md) (`qa:seo`) · [protocolli/ricevute umane](docs/qa/quality-human-protocol.md) · [SEO dopo pubblicazione](docs/qa/quality-seo-field-protocol.md) — misure e controlli diagnostici con limiti espliciti; nessun tracking, approvazione golden o attivazione live automatica.
- [Backup VPS: runbook e azioni operatore](docs/operations/qa-vps-maintenance.md) · [QA04: installazione verificata e limiti](docs/qa/2026-10-11-qa04-review.md) — bucket privato creato e margine account osservato; credenziali R2, export/restore e selezione giornaliera ancora aperti. Backup rimandato, non gate del pilot temporaneo.
- [Collaudo unattended: runbook](docs/operations/qa-unattended-runbook.md) · [QA08: review locale](docs/qa/2026-10-11-qa08-review.md) — recovery, retention e report con probe sintetici; nessuna notifica, cancellazione o prova di consultazione reale.
- [Pilot temporaneo VPS prima del backup: risultati reali e limiti](docs/qa/2026-10-12-qa05-temporary-pilot.md) — unit/build riusciti nello snapshot isolato; FAIL e BLOCKED storici conservati. Nessuna equivalenza con QA completa o accettazione umana.
- [Chromium privato: download verificato e blocco AppArmor](docs/qa/2026-10-13-qa05-chromium-pilot.md) — runtime installato solo nell'area QA, canary bloccata dalla policy user namespace; nessun bypass o modifica di sicurezza implicita.
- [Piano dell'eccezione AppArmor per il pilot Chromium](docs/superpowers/plans/2026-10-13-qa05-chromium-apparmor.md) — implementato e revisionato; gate renderer poi completato nel nuovo pilot CDP, con rollback. Non autorizza ripetizioni o servizi permanenti.
- [Collaudo AppArmor reale e limiti](docs/qa/2026-10-13-qa05-apparmor-pilot.md) · [runbook](docs/operations/qa-chromium-apparmor.md) — attachment e rendering PASS, renderer non osservato e sito NOT_RUN; policy rimossa, nessuna certificazione completa.
- [Seconda canary: esito storico del 14 ottobre](docs/qa/2026-10-14-qa05-second-canary.md) — 305 test QA locali PASS e rendering VPS riuscito; difetto di classificazione Node confermato, renderer allora UNVERIFIED e sito NOT_RUN. Rollback completo; autorizzazioni successive separate.
- [Correzione locale dell'osservatore](docs/qa/2026-10-14-qa05-observer-local-review.md) — identità eseguibile al posto dei nomi e campioni unknown espliciti; 324 test QA locali PASS. Non attesta il renderer VPS e non autorizza nuove canary.
- [Terza canary: esito storico del 15 ottobre](docs/qa/2026-10-15-qa05-third-canary.md) — rendering riuscito e processi raccolti, ma ruoli Chromium allora ambigui. Quel run resta sito NOT_RUN, rollback completo; nessuna certificazione retroattiva.
- [Piano CDP e verifiche kernel separate](docs/superpowers/plans/2026-10-15-qa05-cdp-process-roles.md) — Task1/2 implementati da Luna e revisionati da Codex:394 QA PASS, suite generale1570 PASS/3 skip preesistenti. Ruoli CDP correlati al kernel; gate evidence invariato. [Review locale](docs/qa/2026-10-15-qa05-cdp-task2-review.md) e [probe Mac storico](docs/qa/2026-10-15-qa05-cdp-task1-review.md).
- [Nuovo collaudo VPS CDP/kernel: risultato corrente](docs/qa/2026-10-15-qa05-cdp-native-pilot.md) — una canary autorizzata: sicurezza PASS,16casi Chromium mobile/desktop PASS, axe0, rollback esatto116profili. Report privato anche sulla VPS. WebKit/altre suite e pipeline permanente non collaudati da questo run; nessun nuovo tentativo implicito.
- [QA02 — regressioni visive e policy baseline](docs/qa/2026-10-11-qa02-review.md) — capture locale separata, comparatore sintetico, policy owner e limiti di fiducia same-UID; G-VISUAL resta aperto.
- [Coda locale V1–V3: Safari/WebKit, schermi grandi e audit](docs/roadmaps/2026-10-08-local-readiness.md) — responsabilità Codex/Davide, piani eseguibili e promemoria umano; nessun deploy autorizzato.
- [WebKit: causa e correzione della carta azzurra, review 2026-10-10](docs/qa/2026-10-09-webkit-resumption.md) — arrotondamenti del frame geografico, test RED/GREEN e verifica headless WebKit/Chrome. Safari reale resta da confermare.
- [Report readiness locale V3](docs/qa/2026-10-08-local-readiness.md) — snapshot test/build, audit dipendenze, preflight e limiti/gate aperti.
- [Roadmap: atlante fotografico immersivo in due fasi](docs/roadmaps/2026-10-05-atlante-fotografico-immersivo.md) · [documento fondativo Fase 1](docs/superpowers/specs/2026-10-05-photography-immersive-phase-1-design.md) — F1.1–F1.5 implementate, verificate localmente e revisionate da Codex; confronto visivo umano, dispositivo reale e staging ancora aperti.
- [Coda e registro Fase 1 fotografica](docs/qa/2026-10-05-photography-f1-progress.md): piani F1.1–F1.5, un implementatore Luna 6 alla volta e review Codex.
- [Fase 2 fotografica: indice dei cinque piani](docs/roadmaps/2026-10-05-photography-f2-index.md) · [specifica](docs/superpowers/specs/2026-10-05-photography-geography-phase-2-design.md). F2.1–F2.5 implementate, verificate localmente e revisionate da Codex; accettazione visiva, prove manuali e staging restano aperti. Demo a otto album disponibile solo nella preview isolata (`npm run photography:preview`). Scelte approvate allora: carta fissa Adriatico/Marche con isobate reali (dal 07/12/2026 sostituita dal foglio di rotta con le isole), massimo tre stampe nel primo viewport e catalogo inline; album diretto con griglia attuale. Nessun push/deploy automatico.
- [QA locale F2.5 — risultati, limiti e riproduzione](docs/qa/2026-10-07-photography-f2-local.md).
- [Roadmap attuale: design system, responsive, sicurezza e release](docs/roadmaps/2026-10-01-sito-personale-design-system-qualita-release.md)
- [Baseline di sicurezza R0 e gate di rollout](docs/security/r0-baseline.md)
- [Piano di implementazione R0](docs/superpowers/plans/2026-10-01-personal-r0-security-baseline.md)
- [Specifiche visive R1](docs/design/r1/visual-spec.md) · [review board locale](docs/design/r1/preview.html) · [piano R1](docs/superpowers/plans/2026-10-01-personal-r1-visual-spec.md)
- Avvio preview: `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`, poi `http://127.0.0.1:5173/docs/design/r1/preview.html`. Se la porta è occupata, usare `--port 5174` e la URL corrispondente.
- [Design system personale R2](docs/design/r2/design-system.md) · [preview locale con componenti reali](docs/design/r2/preview.html) · [piano R2](docs/superpowers/plans/2026-10-01-personal-r2-design-system.md)
- Avvio preview R2: `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`, poi `http://127.0.0.1:5173/docs/design/r2/preview.html`.
- [Specifica R3A Photography](docs/design/r3/photography-spec.md) · [QA storica R3A e note F1.5](docs/design/r3/photography-qa.md) · [report QA integrata F1.5](docs/qa/2026-10-05-photography-immersive-phase-1.md) · [preview locale F1](docs/design/r3/preview.html) · [piano R3A](docs/superpowers/plans/2026-10-01-personal-r3-photography.md)
- Avvio preview fotografica locale: `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`, poi `http://127.0.0.1:5173/docs/design/r3/preview.html`.
- [Specifica R3B Software](docs/design/r3/software-spec.md) · [QA locale R3B](docs/design/r3b/software-qa.md) · [preview locale R3B](docs/design/r3b/preview.html) · [piano R3B](docs/superpowers/plans/2026-10-02-personal-r3-software.md)
- Avvio preview R3B: `npm run dev -- --host 127.0.0.1 --port 5174 --strictPort`, poi `http://127.0.0.1:5174/docs/design/r3b/preview.html`.
- [Pagine e contenuti Software](docs/software-content.md)
- [Procedura e registro di sincronizzazione upstream](docs/upstream-sync.md)
- [Indice della coda autonoma A0–A4](docs/roadmaps/2026-10-05-indice-piani-autonomi.md) · [specifica](docs/superpowers/specs/2026-10-05-autonomous-local-preparation-design.md)
- Piani [A0 recupero](docs/superpowers/plans/2026-10-05-a0-workspace-recovery.md), [A1 preview browser](docs/superpowers/plans/2026-10-05-a1-browser-preview.md), [A2 responsive/accessibilità](docs/superpowers/plans/2026-10-05-a2-responsive-accessibility.md), [A3 SEO configurabile](docs/superpowers/plans/2026-10-05-a3-configurable-seo.md), [A4 QA locale](docs/superpowers/plans/2026-10-05-a4-integrated-local-qa.md)
- [Report di recupero A0](docs/qa/2026-10-05-a0-recovery.md)
- [Accettazione QA locale A4](docs/qa/2026-10-05-a4-local-acceptance.md) · [checklist staging/release](docs/release/personal-release-checklist.md)
- [Piano tecnico T1–T3](docs/superpowers/plans/2026-10-10-local-technical-fixes.md) · [report T1 dipendenze](docs/qa/2026-10-10-t1-dependencies.md) · [report T2 footer](docs/qa/2026-10-10-t2-footer.md) · [report T3 affidabilità QA](docs/qa/2026-10-10-t3-browser-reliability.md)
- [Review finale indipendente T1–T3](docs/qa/2026-10-10-technical-fixes-review.md) — interventi locali chiusi, audit completo/runtime 0, 1084 test PASS; gate umani/live ancora aperti.
- [Architettura Software + Photography](docs/superpowers/specs/2026-09-21-software-photography-portfolio-architecture-design.md)
- [Implementazione M7: home Software e navigazione condivisa](docs/superpowers/plans/2026-10-01-personal-m7-software-home-integration.md)
- [Punti di estensione del template](docs/superpowers/plans/2026-09-21-template-extension-points.md)
- [Portfolio personale Software/Photography](docs/superpowers/plans/2026-09-21-personal-software-portfolio.md)
- [Slot disponibili per la personalizzazione](docs/slots.md)
- [Pagine personalizzate e collezioni](docs/pages.md)
- [Aggiornare il sito derivato](docs/upgrading.md)
