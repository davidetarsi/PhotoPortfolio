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

## Coda e criteri di uscita

| Step | Dipende da | Piano | Uscita richiesta | Stato iniziale |
| --- | --- | --- | --- | --- |
| V1 — WebKit/Safari | baseline | [V1](../superpowers/plans/2026-10-08-v1-webkit-compatibility.md) | Riproduzione documentata, motore identificato, regression test se fix; altrimenti limite concreto registrato | QUEUED |
| V2 — schermi grandi | review V1, anche se Safari reale rimane non verificabile | [V2](../superpowers/plans/2026-10-08-v2-wide-responsive.md) | Matrix ampia, screenshot e assert indipendenti di geometria/overflow/accessibilità; review verde | QUEUED |
| V3 — audit integrato e handoff | review V2 | [V3](../superpowers/plans/2026-10-08-v3-local-readiness-audit.md) | Test/build aggiornati, risultati locali security/SEO/CLS, report con gate umani e live distinti | QUEUED |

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
