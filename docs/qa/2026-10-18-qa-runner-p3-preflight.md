# P3 — preflight del nuovo pilot Chromium

## Stato reale

P3 locale è revisionato (`c88816a`); il nuovo collaudo remoto non è avviato.
Luna6 ha eseguito il preflight read-only il 18 ottobre alle 18:40:46 UTC:
Node 24.21.0, npm 11.19.0 e Chromium1243 sono presenti; il digest del browser
concorda con il pin. RAM disponibile5511MiB, disco oltre107GiB liberi.
Docker, Tailscale e timer backup locale attivi. Nessuna installazione, staging,
canary o esecuzione del sito effettuata.

Un secondo controllo mirato ha collocato il processo Node osservato in uno scope
Docker, senza unità QA elencate. Non sono stati letti argomenti, environment o
dati applicativi. Il ruolo applicativo resta UNKNOWN, ma non è assunto come
conflitto QA; la quiet del futuro run va verificata sui suoi cgroup esatti.
Task1 concluso e revisionato; Luna non sta eseguendo test in background.

Il file `/etc/apparmor.d/portfolio-qa-chromium-1243` è assente. È coerente col
[rollback precedente](2026-10-15-qa05-cdp-native-pilot.md), non un nuovo guasto.
La lista dei profili kernel non è leggibile dall'utente SSH: stato caricato
UNVERIFIED, non prova di assenza. L'autorizzazione del precedente singolo pilot
è esaurita. Non si può applicare nuovamente la policy in base al solo runbook.

Il pacchetto locale preliminare resta review-only, non un comando amministrativo
approvato. Candidato sorgente `b1aa31d24885e67c634575416cb4be2003e3811e`,
archivio SHA256 `b5b7ebf6884e4b384b05e9638b061b92f3a854ffda911091fffa3dd408a6b82c`.
I successivi aggiornamenti documentali non cambiano questa identità candidato.

## Passaggio successivo

Nuova autorizzazione delimitata: un solo profilo temporaneo per l'eseguibile
Chromium pinned, una canary con osservazione kernel/CDP e un solo test sito
successivo esclusivamente se tutti i gate passano. Prima dell'esecuzione Codex
revisiona script/argv/hash esatti; Luna opera. Servono recovery SSH indipendente,
preflight fresco, nessuna collisione file/profilo e parser dry-run. Rollback del
solo profilo/unità del run e verifica da seconda SSH obbligatori anche su errore.
Niente retry, reload globale, sysctl, nuovi pacchetti o runner permanente.
Il profilo concede user namespace al binario pinned: non è confinamento AppArmor
completo e non sostituisce sandbox Chromium, isolamento systemd o probe kernel.

QA04/offsite resta separato: è necessario per P2 permanente, non è il motivo
di questo arresto del pilot. P2 codice nativo è revisionato ma non installato;
P4 disconnessione non è iniziato. Nessun PASS remoto viene inferito dai test locali.

Riferimenti: [piano P3](../superpowers/plans/2026-10-18-qa-runner-p3-chromium-pilot.md),
[roadmap](../roadmaps/2026-10-16-qa-runner-integration.md),
[review P2](2026-10-18-qa-runner-p2-native-review.md).

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging.
