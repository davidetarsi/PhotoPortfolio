# P3 — preflight del nuovo pilot Chromium

## Checkpoint corrente — 19 ottobre

**Singolo pilot eseguito e revisionato: canary/isolamento PASS, sito FAIL,
rollback/postflight PASS. Nessun test in esecuzione.** Il consenso esplicito
al trasferimento degli11file è stato ricevuto e il trasferimento è riuscito;
il precedente blocco non è più attuale. Prepare concluso, un'unica canary e
un unico sito eseguiti. Autorizzazione single-run consumata, nessun retry.

Risultati, errori concreti e hash dei22artefatti sono nel
[report finale del19ottobre](2026-10-19-qa-runner-p3-chromium-pilot.md).
P3 completo, P2 permanente/QA04 e P4 restano aperti. Il testo successivo è
storico: le cartelle non sono più vuote e non si deve ripartire dal trasferimento.

## Storico — checkpoint precedente al consenso specifico

**Preflight e pacchetto revisionati; trasferimento bloccato dal controllo di
autorizzazione dello strumento. Nessun test del nuovo pilot è in esecuzione.**

Luna ha eseguito il preflight amministrativo read-only e una seconda connessione
SSH indipendente: Node/npm/browser pinned concordanti, ABI4 e parser4.0.1
presenti, Docker/Tailscale/backup attivi, nessun job QA concorrente e nessuna
collisione sui target. RAM disponibile5637992448byte, disco111881636KiB liberi.
I contatori della radice cgroup non sono esposti: non è attestazione dei limiti
dei futuri processi. La query dell'esatta unità prepare ancora assente ha dato
`LoadState=not-found`, `ActiveState=inactive`, `MainPID=0`, `ControlGroup=` e exit0.

Create soltanto tre directory nuove: stage `/var/tmp/portfolio-qa-pilot.18d38c9e`
root:root0700, upload `/var/tmp/qa05-p3-upload.a0dec920` e operator upload
`/var/tmp/qa05-p3-operators.e8272df7`, entrambe1000:1000/0700. Nessun cleanup,
worker, profilo AppArmor o servizio permanente avviato.

Il primo archivio è stato rifiutato localmente perché includeva `.claude`;
conservato intatto. Il sostitutivo del medesimo commit
`b1aa31d24885e67c634575416cb4be2003e3811e` esclude soltanto
`source/.claude/` e `source/.claude/launch.json`:887entry, nessun file comune
modificato. SHA256 archivio pubblico
`713e20c644ea0084487da8ba370e3661625e3a424c1124794a37210a574a6cd3`.
Builder completo exit0; Codex ha revisionato manifest, tre argv e digest,
senza duplicare test o operazioni remote.

Il trasferimento degli11file (6payload e5operatori/manifest) è stato respinto
**prima dell'esecuzione** dal controllo di sicurezza. Non è un errore SSH,
Cloudflare o del sito. Non sono stati tentati altri trasporti o workaround;
nessun file è stato trasferito e le tre directory restano vuote. Il19ottobre
è stata chiesta a Davide l'autorizzazione specifica al trasferimento sulla
propria VPS Netcup/Tailscale, nei soli due upload sopra indicati. L'approvazione
del singolo pilot resta distinta da questo blocco dello strumento.

**Prossimo passo:** dopo la conferma richiesta e con gate dello strumento
risolto, Luna riprende dal solo trasferimento/seal già revisionato; non ricrea
directory, archivio o manifest. Poi prepare una volta, preflight fresco,
canary osservata e un solo sito se ammesso, rollback e raccolta verificata.
Nuovi errori di autorizzazione non permettono un trasporto alternativo.

## Storico — preflight iniziale del 18 ottobre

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
Task1 concluso e revisionato. Davide ha poi autorizzato esplicitamente il singolo
pilot descritto sotto: Luna prepara il pacchetto operativo esatto, Codex lo
revisiona prima delle modifiche remote. Nessun test avviato a questo checkpoint.

Il file `/etc/apparmor.d/portfolio-qa-chromium-1243` è assente. È coerente col
[rollback precedente](2026-10-15-qa05-cdp-native-pilot.md), non un nuovo guasto.
La lista dei profili kernel non è leggibile dall'utente SSH: stato caricato
UNVERIFIED, non prova di assenza. L'autorizzazione del precedente singolo pilot
è esaurita. Non si può applicare nuovamente la policy in base al solo runbook.

Il pacchetto locale preliminare resta review-only, non un comando amministrativo
approvato. Candidato sorgente `b1aa31d24885e67c634575416cb4be2003e3811e`,
archivio SHA256 `b5b7ebf6884e4b384b05e9638b061b92f3a854ffda911091fffa3dd408a6b82c`.
I successivi aggiornamenti documentali non cambiano questa identità candidato.

## Perimetro del pilot autorizzato

Autorizzazione delimitata ricevuta da Davide: un solo profilo temporaneo per l'eseguibile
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
