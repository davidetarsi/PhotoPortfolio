# Roadmap V — compatibilità e preparazione locale

Richiesta di Davide del 2026-10-08: separare lavoro autonomo e passaggi umani, pianificare ed eseguire i controlli locali. Base: `0b50de9`, branch `codex/personal-autonomous-prep-2026-10-05`, worktree isolato. Questa roadmap è anche la specifica dei tre piani V1–V3. Non riapre A0–A4 o F2.1–F2.5.

## Chi fa cosa

| Area | Codex / un implementatore Luna 6 alla volta | Davide necessariamente |
| --- | --- | --- |
| Safari | Riprodurre su motore WebKit disponibile, confrontare Chromium, diagnosticare e correggere solo difetti dimostrati; distinguere WebKit automatizzato da Safari reale | Confermare il risultato nella propria Safari se non accessibile agli strumenti; eventuali permessi mancanti |
| Responsive | Controllare 320–1440 e 1920/2560/3440 CSS px, rotazione, menu, fonti, album, overflow e tastiera; correzioni tecniche circoscritte | Accettare l'aspetto visivo; prove sul proprio telefono/tablet |
| Qualità | Test/build, axe, link/rotte, controlli SEO e sicurezza locali, analisi footer/CLS con fixture | Accettazione con VoiceOver e zoom reale; fornire asset/font definitivi per verifica finale |
| Design e contenuti | Verificare coerenza dei componenti e predisporre bozze già esistenti | Scegliere design Software/About/galleria; approvare testi, risultati, CTA, foto, diritti e almeno due schede Software |
| Domini e dati | Preparare configurazioni e procedure dopo le scelte | Scegliere origine canonica, `/fotografia` o `/photography`, redirect e privacy/retention; dominio foto opzionale resta decisione aperta |
| Infrastruttura/release | Dopo autorizzazione e accessi: verificare/configurare bucket e protezioni, eventuale migrazione con backup, staging e rollback | Fornire login/secret senza pubblicarli; autorizzare modifiche live, migrazione e pubblicazione; accettare staging |

Non è necessario che Davide esegua manualmente Terraform, deploy o migrazioni: sono operazioni delegabili, ma non autorizzate da questa coda locale. I quattro gate storici restano aperti: **bucket privati reali, protezioni configurate, eventuale migrazione messaggi, verifica completa in staging**.

## Vincoli vincolanti

- Solo questa worktree; non modificare il checkout Desktop o il template upstream.
- Un agente `gpt-6-luna` alla volta, revisione Codex tra blocchi. Commit locali dopo verifiche; nessun push, merge, deploy, invio form reale o modifica Cloudflare.
- Concept approvato invariato: carta fissa Adriatico centrale/Marche, focus `[13.9, 43.82]`, zoom `2`, stampe puramente visive, massimo tre, catalogo completo sotto; album diretto con griglia corrente, nessuna preview persistente.
- Nessuna nuova dipendenza runtime, font definitivo scelto per supposizione, pubblicazione di bozze o inventata informazione geografica.
- Un controllo non eseguibile è **UNVERIFIED**, non PASS. Un preflight che rifiuta configurazioni locali incomplete è un gate aperto, non una richiesta di riempire placeholder.
- Le correzioni richiedono riproduzione e regressione prima/dopo. Decisioni creative nuove o cambiamenti architetturali sostanziali vanno separati, non implementati silenziosamente.
- Eccezione esplicita del 2026-10-09: Davide autorizza il download del solo runtime WebKit dal CLI Playwright locale per riprendere V1 headless. Nessun aggiornamento npm o accesso alle app native; Safari reale rimane gate distinto.

## Coda e criteri di uscita

| Step | Dipende da | Piano | Uscita richiesta | Stato dopo review Codex |
| --- | --- | --- | --- | --- |
| V1 — WebKit/Safari | baseline | [V1](../superpowers/plans/2026-10-08-v1-webkit-compatibility.md) | Difetto riprodotto/corretto, review e test WebKit/Chrome PASS; [report aggiornato](../qa/2026-10-09-webkit-resumption.md) | WEBKIT VERIFICATO — SAFARI REALE OPEN |
| V2 — schermi grandi | review V1, anche se Safari reale rimane non verificabile | [V2](../superpowers/plans/2026-10-08-v2-wide-responsive.md) | Matrix ampia, helper `--wide`/`--only` e bounds inspector; report e screenshot revisionati | COMPLETATO E REVISIONATO — CHROME |
| V3 — audit integrato e handoff | review V2 | [V3](../superpowers/plans/2026-10-08-v3-local-readiness-audit.md) | Snapshot test/build/audit e gate nel [report V3](../qa/2026-10-08-local-readiness.md); audit revisionato, non release | AUDIT COMPLETATO — READINESS PARZIALE |

Stima indicativa di lavoro tecnico: V1 2–4 ore, V2 2–4 ore, V3 1–3 ore; non una promessa di durata agentica. Dipende dalla riproducibilità WebKit e da eventuali difetti. Se il motore manca, non installarlo o cambiare impostazioni Safari silenziosamente: registrare il limite e proseguire con V2/V3 indipendenti.

## Promemoria umano persistente

H1. Accettare design finale, soprattutto Software/About/galleria e font.
H2. Approvare contenuti e diritti: foto, About, almeno due schede Software (bozze PackLog e PhotoPortfolioTemplate già disponibili).
H3. Decidere dominio canonico, rotta fotografica/redirect, privacy e retention; dominio foto ancora opzionale/aperto.
H4. Fare accettazione su telefono/tablet reali, Safari reale, VoiceOver e zoom reale al 200%; non confonderla con axe o emulazione.
H5. Dare accessi/autorizzazioni per bucket privati, protezioni, eventuale migrazione con backup, staging/rollback e pubblicazione. Nessuna credenziale in memoria/documentazione/chat.

Ripetere in ogni messaggio il promemoria sintetico finché Davide dichiara i punti chiusi. La chiusura tecnica locale non chiude H1–H5 o C1–C5.

## Registro

- 2026-10-08, Codex: verificata worktree pulita a `0b50de9`; definiti tre blocchi locali e confini di autorizzazione.
- 2026-10-08, V1: Safari/WebKit UNVERIFIED; nessun browser installato e nessun fix prodotto.
- 2026-10-08, V2: QA wide 57 casi PASS con Chrome; primo processo interrotto dopo aver prodotto JSON, rerun con cleanup corretto e 4 casi exit 0. Nessun cambiamento prodotto.
- 2026-10-08, V3: suite 1.071 PASS/3 skipped, build PASS, browser baseline Chrome 14/14, audit/preflight e footer registrati nel report. In questo ambiente usare `QA_BROWSER_CHANNEL=chrome`; Chromium/WebKit bundled assenti. H1–H5 e C1–C5 restano aperti; review coordinatore pending.
- 2026-10-08, review finale Codex: diff V1–V3 e report letti; suite indipendente 136 file/1.071 PASS/3 skipped, build indipendente PASS. Browser finale: About/album PASS; fotografia ultrawide timeout durante suite concorrente, poi PASS isolato. Causa del timeout non provata; nessuna modifica speculativa. Risultati e limiti nel report V3; nessun push/deploy.
- 2026-10-10, ripresa V1: WebKit installato con autorizzazione del 2026-10-09; carta azzurra riprodotta per confronto esatto dei derivati floating point. Fix locale `342ef9a`, precisazione `5847c3e`: validazione condivisa con tolleranza scalata alla precisione macchina, geometria/design invariati. Luna: 1073 PASS/3 skipped, build PASS, WebKit cold/resize/reload PASS. Codex: diff/screenshot RED-GREEN e 29 test indipendenti PASS, WebKit 390/1440 PASS, Chrome 390/1440 con axe strict PASS. Nessuna app nativa, push/deploy; H1–H5 e C1–C5 restano aperti.

## Follow-up tecnici ancora aperti, non lavoro manuale obbligatorio

Esecuzione autorizzata da Davide il 2026-10-10: [piano T1–T3](../superpowers/plans/2026-10-10-local-technical-fixes.md), nell'ordine dipendenze → footer → QA. Un Luna 6 alla volta, review Codex fra task, nessuna azione live.

1. Safari reale: il difetto riprodotto in WebKit headless è corretto e revisionato; runtime installato, non serve un'altra installazione. Resta la conferma in Safari macOS/iOS con il build aggiornato. Nessun controllo delle app native; H4 resta aperto.
2. Dipendenze (T1, completato): bonifica compatibile delle catene e regressioni parser. Audit completo/runtime a zero advisory; vedere [report T1](../qa/2026-10-10-t1-dependencies.md).
3. Footer (T2, completato): ordine del primo mount corretto senza modificare CSS/design; vedere [report T2](../qa/2026-10-10-t2-footer.md). Asset reali e accettazione finale restano C5.
4. QA harness (T3, completato localmente): readiness con stabilità negli ultimi quattro intervalli, sampling RAF bounded, final state assertivo; screenshot viewport prima degli inspector e failure diagnostici preservati. Chromium bundled è default, Chrome di sistema richiede channel esplicito. Scenari Chromium/WebKit e ripetizioni selettive verdi; failure controllate restituiscono FAIL e cleanup. Nessuna causa del timeout storico attribuita alla CPU o al prodotto. Restano font/asset finali e accettazione umana; vedere [report T3](../qa/2026-10-10-t3-browser-reliability.md).

I tre follow-up tecnici autorizzati sono completati nel worktree locale; non implicano pubblicazione o chiusura dei gate H1–H5/C1–C5. I permessi per runtime mancanti, scelte creative e interventi live restano confini espliciti.

Review finale Codex completata sul codice `92b16a5`: [evidenze indipendenti e decisioni](../qa/2026-10-10-technical-fixes-review.md). Suite139file/1084PASS/3skip, buildPASS, auditfull/runtime0; smoke footer e controlli positivi/negativi browser PASS. Restano warning di test React preesistenti come debito minore, oltre ai gate umani/live; nessun deploy/push.
