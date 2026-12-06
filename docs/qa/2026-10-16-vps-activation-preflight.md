# Preflight attivazione QA sulla VPS

**16 ottobre 2026 — esito: DONE_WITH_CONCERNS.** Il preflight read-only è completo; il pilot QX successivo resta bloccato fino a un piano aggiornato e revisionato. [Report dettagliato ed evidenze sanificate](../../.superpowers/sdd/2026-10-16-qa-vps-activation-preflight/task-1-report.md).

## Verificato

SSH via alias `vps`, host `vps-agent`, utente `davide`, host key attesa; due sessioni indipendenti riuscite (10:51:53 e 10:53:42 UTC). Docker, Tailscale e backup giornaliero attivi; nessuna unità fallita o job systemd in corso. RAM disponibile 5.85 GB; 115.9 GB liberi su `/` e `/var/tmp`.

Node 24.21.0, Restic 0.19.1, controller QA04 e Chromium Playwright 1.63.0/1243 sono presenti sotto `/opt/portfolio-qa`, root-owned. Il backup locale più recente è fresco (circa 8 h 20 min), 1.91 MB, `root:root` 0600; ne sono stati letti solo i metadati. La configurazione `/etc/portfolio-qa` e i riferimenti offsite non esistono. Export, budget R2 e restore non sono verificati.

AppArmor attuale: 116 profili caricati, 23 enforce e 4 complain; nessun nome di profilo QA/PhotoPortfolio trovato. `kernel.unprivileged_userns_clone=1`, ma anche `kernel.apparmor_restrict_unprivileged_userns=1`: la restrizione AppArmor è attiva. Non è stato dimostrato alcun avvio Chromium né il funzionamento della sandbox; un futuro browser run richiede un nuovo gate e la review di un eventuale profilo circoscritto. Non è stata ricaricata o modificata alcuna policy.

## Gate e prossimo passo

| Fase | Esito |
| --- | --- |
| Pilot temporaneo sul codice QX | Candidato `93a05af49cc8281149b99553c0e144fd2e44a706`; richiede un nuovo piano che definisca suite, limiti e percorsi temporanei unici. Nessun run eseguito. |
| QA04 offsite | Bloccato: mancano configurazione privata, export e prova di restore/hash; R2 non interrogato. |
| QA05 permanente | Manca ancora il codice/integrazione del runner unattended e non risultano provisioning o unità sulla VPS; il pilot transitorio non lo sostituisce. |
| QA08 disconnessione/report | Non provato sul nuovo SHA; nessuna prova Mac-spento o consultazione reale. |

Il commit corrente è `9dbef19dce65ec8f01e7870f6c870a02e053bb4f`; il solo cambiamento rispetto al candidato `93a05af` è il piano di preflight, senza differenze di codice. Il vecchio pilot usava una snapshot senza `.git`: non attribuire a quella copia QX4/QX5, che richiedono HEAD pulito verificabile. Il pilot storico di 16 casi Chromium non è un core completo. Distinguere `FAIL` di prodotto da `BLOCKED` infrastrutturale; suite omesse restano `NOT_RUN/UNVERIFIED`, non PASS.

Cap già codificati nel pilot (`CPUQuota=200%`, `MemoryHigh=2G`, `MemoryMax=3G`, `TasksMax=256`, `RuntimeMaxSec=20min`) non sono approvati automaticamente per la suite QX ampliata. Il prossimo piano deve valutarli esplicitamente e generare stage/state nuovi; non riusare directory storiche. Policy AppArmor/CDP e helper di rollback richiedono review della proposta concreta. Nessun pacchetto OS, policy, installazione o run è autorizzato da questo preflight.

Restano aperti i gate PhotoPortfolio: design/contenuti; dominio/rotte e privacy; prove reali su telefono/tablet, Safari, VoiceOver e zoom 200%; bucket/protezioni, eventuale migrazione e staging.

Riferimenti: [piano di preflight](../superpowers/plans/2026-10-16-qa-vps-activation-preflight.md), [specifica QA VPS](../superpowers/specs/2026-10-11-vps-autonomous-qa-design.md), [contratti](2026-10-11-autonomous-qa-contracts.md), [QA04](../superpowers/plans/2026-10-11-qa04-operational-readiness.md), [QA05](../superpowers/plans/2026-10-11-qa05-vps-isolated-runner.md), [QA08](../superpowers/plans/2026-10-11-qa08-unattended-acceptance.md), [pilot del 15 ottobre](2026-10-15-qa05-cdp-native-pilot.md).
