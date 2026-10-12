# Runbook — QA autonoma (stato locale/mock)

Questo runbook descrive i contratti preparati in locale. Non certifica un servizio
VPS installato, un riavvio, una sessione SSH disconnessa, un accesso da telefono,
una notifica o l'accettazione unattended. Il pilot QA08 remoto resta aperto e
dipende dai gate QA05 e operativi indicati nell'indice QA.

## Prima di dichiarare un'esecuzione accettata

Ogni run deve avere un `runId` UUID, uno SHA Git preciso e un profilo consentito.
Il report Markdown e il manifest QA01 restano sotto la directory privata del run;
il consulto previsto è tramite SSH/SFTP su Tailscale o recupero su richiesta. Questa
modalità di consultazione non è stata provata nel pilot. Non avviare Vite, un viewer
web o una porta per leggere gli artefatti.

L'acceptance locale richiede evidenza regolare presente sotto `outDir` per ogni
check, senza symlink o escape. L'output ammette solo check e path noti; HTML/SVG/JS
e campi sconosciuti rendono il risultato `UNVERIFIED` prima di invocare i probe. Il
renderer richiede tutti i check unici e i gate di provenienza; uno status PASS
forgiato non basta. Produce soltanto Markdown escaped. Tutti i probe locali sono
`MOCK`: anche un risultato `PASS` è
solo un pass dei probe sintetici. Mac disconnesso, VPS indipendente dalla sessione
di lancio, consultazione reale e ripresa dopo reboot restano `UNVERIFIED`.

La modalità `deterministic` comprende continuità dopo il lancio, persistenza del
report, recovery, serialità, retention e consultazione. `agentic` aggiunge diagnosi,
fix/review e provenienza; i probe locali agentic restano `UNVERIFIED` fino al pilot
autorizzato, salvo un check FAIL che prevale. Non inferire l'attivazione del modello da policy booleane o dalla
presenza di artefatti sintetici.

## Recovery

Il coordinatore confronta il manifest RUNNING con una `UnitState` fidata che porta
run ID/SHA, unit/cgroup, boot ID, PID e start time attesi e osservati. L'evidenza
deve essere fresca entro cinque minuti e appartenere alla stessa run. Se stato o
identità sono incompleti, diversi o obsoleti, il risultato è `UNVERIFIED` e si ferma
per review e gate aggiuntivo; eventuali FAIL/BLOCKED già presenti nell'aggregato
restano invariati. Un manifest RUNNING irrecuperabilmente malformato produce un
TypeError categorizzato (`Invalid recovery manifest`), mai un TypeError incidentale.
Una unit morta con identità concorde diventa `CANCELLED`, con gate e
report; non si riprende da metà run, non si termina un PID e non si rilancia. Una
nuova richiesta usa un nuovo ID e uno SHA autorizzato. Lo stato terminale passa per
il validatore QA06; il validatore terminale non viene usato per attestare RUNNING.

## Retention e spazio

Il planner è puro e genera soltanto un piano dry-run. `PASS` scade a sette giorni;
ogni altro stato terminale e ogni backup scadono a trenta, anche se il backup è
PASS. Run attivi, patch non consegnate e backup valido più recente rimangono
protetti. Latest backup assente/ambiguo o data futura blocca tutto e conserva ogni
run. Root o antenati non verificati, symlink,
duplicati, metadati assenti o digest/SHA discordanti, policy legacy e inventario
malformato producono `BLOCKED`, senza quarantine plan. Il modulo non sposta né
cancella file.

Il tetto remoto condiviso resta **1.000.000.000 byte** per backup e risultati. Il
planner locale non osserva il consumo totale dell'account Cloudflare né garantisce
la franchigia gratuita: mostra `budgetStatus: UNVERIFIED`. Non considerare budget
residuo l'assenza di misurazione. Se l'uso totale non è verificato o supera il
limite, fermare gli upload e segnalare; non eliminare patch o l'ultimo backup valido
per recuperare spazio.

## Notifiche

Le notifiche sono `DISABLED` per default. Il solo adapter predisposto accetta un
fake in test, con payload limitato a ID consegna/run, SHA, stato e path protetto.
Il timeout fake è al massimo cinque secondi, i retry dei rifiuti noti sono limitati
a tre e la deduplica in memoria vale soltanto per il processo corrente. Solo risposta
esatta `{ok:false}` booleana consente retry; throw, risposta malformata e timeout
significano esito incerto: nessun retry e nessun nuovo invio con la stessa delivery ID.
Un fallimento di consegna non modifica l'esito QA. Non configurare o
chiamare un provider reale, non includere errori completi, messaggi o dati dei form.

## Arresto e gate residui

Con stato `UNVERIFIED`, `BLOCKED` o `CANCELLED`, conservare il report e fermare il
passo dipendente. Non trasformare uno stato incompleto in `PASS`, non fare retry
automatici e non eliminare il run per liberare spazio. Il pilot richiede verifiche
separate dei gate di backup/recovery/isolation, dell'identità dello SHA, della
consultazione SSH/SFTP e dell'eventuale prova da telefono. Notifiche push non fanno
parte della consegna approvata.

Restano aperti i gate PhotoPortfolio di design/contenuti, dominio/rotte/privacy,
prove su dispositivi e Safari reali, VoiceOver e zoom 200%, oltre a staging e
pubblicazione. QA unattended locale non li chiude.
