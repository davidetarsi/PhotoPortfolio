# QA05 Chromium AppArmor: procedura amministrativa temporanea

Questa procedura descrive il pilot limitato al binario `chrome-headless-shell`
1243 e alla policy `portfolio-qa-chromium-1243`. Non autorizza altre policy,
browser, servizi, dati reali o runner permanenti. La policy abilita user namespace
per quel percorso; non sostituisce il sandbox Chromium né i confini systemd.

## Gate prima dell'applicazione

Procedere solo dopo review del commit locale, focus QA e suite completa verdi,
approvazione esplicita del pilot temporaneo e verifica del recovery da una
seconda sessione SSH. Se la seconda sessione non è usabile, fermarsi prima di
caricare la policy.

Con accesso amministrativo read-only, ricontrollare RAM/disco, sysctl
`kernel.apparmor_restrict_unprivileged_userns=1` e
`kernel.unprivileged_userns_clone=1`, ABI/parser AppArmor e stato dei servizi
baseline. Registrare i nomi dei profili già caricati senza raccogliere processi,
argomenti o environment di altri servizi. Rifiutare collisioni con il nome
profilo/file previsto, runtime già presente, unità QA05 attiva o qualsiasi
variazione delle due sysctl. Non modificare il profilo distro `chrome`.

Verificare che il binario sorgente sia regolare, root-owned, readonly e SHA256
uguale al pin riportato in `ops/qa/pilot/apparmor-policy.js`. Creare solo la
copia runtime nuova nel percorso assoluto pinned; niente overwrite o symlink.
Verificare tree digest, inventario Playwright esattamente `chromium` e
`chromium-headless-shell` revision 1243, e SHA dell'eseguibile headless-shell.
Non copiare Node, npm, snapshot, credenziali, cache o file personali.

Usare stage/state nuovi per run ID. Trasferire solo archive e SHA della revisione
approvata, confrontando gli hash local/remote; escludere `.git`, file env,
credenziali, configurazione personale e Wrangler reale. Usare `wrangler.example`
per generare il placeholder. Le modalità CLI accettano solo `--mode`, `--run-id`
e `--sha`; argv, browser path, profilo, environment e evidence path sono fissi
nel codice revisionato.

Il controller costruisce argv solo con `buildPilotArgv({mode, runId, sha,
stageRoot})`. La forma finale è `/usr/bin/systemd-run --wait`, unità
`portfolio-qa-pilot-<run-id>-<mode>`, `DynamicUser=yes`, `User=qa-pilot`,
`RootDirectory=<stageRoot>/root`, `StateDirectory=portfolio-qa-pilot-<run-id>`,
`NoNewPrivileges=yes`, `CapabilityBoundingSet=` vuoto, `ProtectSystem=strict`,
`ProtectHome=yes`, `PrivateTmp=yes`, `PrivateDevices=yes`, `ProtectProc=invisible`,
`ProcSubset=pid`, `MountAPIVFS=yes`, `KillMode=control-group`, limiti cgroup
approvati e mount readonly prodotti dal builder; dopo `--` esegue solo
`/runtime/bin/node /input/ops/qa/pilot/chromium.js --mode <mode> --run-id
<run-id> --sha <sha>`. Non aggiungere proprietà/argv a mano. Prepare reuse usa
rete pubblica solo per il bootstrap npm; canary e sito usano `PrivateNetwork=yes`
e runtime pinned readonly. Non sono montati home, credenziali o `/etc` host.

Eseguire `prepare-chromium-reuse` nel DynamicUser e confrontare il nuovo
manifest con il commit, run ID, SHA, tree digest, executable SHA e inventory.
Il controller sigilla il manifest root-owned `0444` nella directory state
privata `0700` prima della canary. Se un controllo fallisce, non caricare policy.

## Verifica parser e caricamento circoscritto

Il testo policy deve provenire solo da `renderUsernsProfile()` revisionato e il
relativo hash va registrato. Verificare prima che `/usr/sbin/apparmor_parser` sia
il file regolare root-owned approvato e non un symlink non verificato. Il
preflight parser usa esclusivamente input stdin e queste invocazioni senza
caricare kernel policy o scrivere cache:

```text
/usr/sbin/apparmor_parser --skip-kernel-load --skip-cache
/usr/sbin/apparmor_parser --names --skip-kernel-load --skip-cache
```

La prima deve terminare con exit 0; la seconda deve produrre solo
`portfolio-qa-chromium-1243`. Se esiste già un file o profilo con quel nome,
fermarsi: non sostituirlo. Installare atomicamente il singolo file policy
root:root `0644` (oppure `0444` sigillato, come nel pilot CDP) nel percorso pinned e caricare solo quel file con parser `--add
--skip-cache`; non usare `--replace`, reload globale, servizio AppArmor o sysctl.
La lista profili deve aggiungere soltanto il nome atteso rispetto al baseline.

## Canary, osservazione e evidence

**Checkpoint14ottobre:** le due canary autorizzate sono concluse con rendering
riuscito, renderer non attestato e rollback completo. Il Task6 autorizza solo
una correzione/verifica locale dell'osservatore, non una terza canary. Non
riapplicare la policy in base a questo runbook senza nuova autorizzazione.

**Storico15ottobre, terza canary:** Davide ha poi autorizzato una terza canary; eseguita
una volta con rendering riuscito. Catturati Node e Chromium, ma tutti i processi
Chromium etichettati browser: ruoli ancora inaffidabili. Nessuna evidence o
suite sito, rollback completo. [Report storico](../qa/2026-10-15-qa05-third-canary.md).
Non ripetere la prova senza aver rivalutato l'identificazione dei ruoli e
ottenuto una nuova autorizzazione. I test locali non certificano il metodo.

Preparazione amministrativa: dopo la copia verificare **esplicitamente** uid0 e
mode0444 dei pacchetti argv; `copyFile` non ne ha garantito la proprietà root
in questo collaudo. Controllare prima di caricare la policy; non correggere
il problema rimuovendo il guard dell'osservatore.

Il [piano CDP/kernel](../superpowers/plans/2026-10-15-qa05-cdp-process-roles.md)
ha completato Task1 e Task2 locali: integrazione e correlatore revisionati,
394QA verdi, suite generale1570PASS/3skip preesistenti.
[Review Task2 e limiti](../qa/2026-10-15-qa05-cdp-task2-review.md).
L'unico probe Chrome155 Mac già eseguito non certifica Chromium153 Linux.
Quei risultati locali non autorizzavano da soli una quarta canary.
CDP è una fonte di candidati, non una prova di isolamento o un writer root444.

**Risultato corrente15ottobre, successiva autorizzazione esplicita:** eseguita
una sola nuova canary CDP/kernel sullo SHA `f118f5d`: identificazione browser e
renderer verificata, gate kernel/systemd/protected-path completi, evidence
root0444 validata. Solo allora16casi sito Chromium sintetici PASS/axe0.
Rollback automatico e seconda SSH: baseline116esatta, nessun PID/cgroup delle
due unit, policy assente e servizi esistenti attivi.
[Report nativo e limiti](../qa/2026-10-15-qa05-cdp-native-pilot.md).
Autorizzazione esaurita; nessun retry, altro browser o runner permanente
implicito. Le canary storiche mantengono i propri esiti incompleti.

Solo dopo una nuova autorizzazione nativa, eseguire una sola
`canary-chromium-userns` nel nuovo run attestato. Il report PASS
certifica solo pagina/screenshot sintetici (`chromium-render-canary-only`), non
la sicurezza. Durante la finestra fissa di 8 secondi osservare esclusivamente il
cgroup dell'unità systemd il cui nome e `INVOCATION_ID` coincidono col report.
Per PID Node, browser e renderer leggere solo:

- `/proc/<pid>/attr/current`;
- `/proc/<pid>/status` una sola volta per UID, `NSpid`, `NoNewPrivs` e `Seccomp`;
- `/proc/<pid>/stat` prima e dopo i metadata, per start time invariato (campo22),
  e membership del cgroup prima e dopo. PID cambiato/uscito => nessun campione;
- `/proc/<pid>/uid_map`;
- link `/proc/<pid>/ns/user` e `/proc/<pid>/ns/pid`;
- link `/proc/<pid>/ns/net` per confrontare la rete privata con quella host;
- metadata `stat('/proc/<pid>/exe')` confrontati con dev/ino dei due eseguibili
  attesi readonly, acquisiti prima del lancio. I nomi comm, argv0 e i path
  riportati attraverso bind mount non sono identità affidabili;
- Nessuna lettura di `cmdline` o `comm` per attribuire ruoli. Per l'eseguibile
  Chromium atteso l'osservatore emette `unknown` e `role-not-attested`; i ruoli
  candidati provengono soltanto dallo snapshot CDP della propria canary.

Non leggere `environ`, file descriptor, socket, home, log o processi fuori dal
cgroup. Node richiede MainPID systemd, identità del suo eseguibile e UID nonroot
validi; `MainThread` è un comm osservato sul runtime reale, non un motivo per
scartarlo. Il PID Chromium non diventa browser per assenza di un flag argv.
I PID propri non riconosciuti
restano campioni `unknown` con motivo a enum fisso, mai prove di sicurezza;
gli errori riportano solo PID/stadio/codice, mai argomenti o testo libero.
InvocationID è HEX32 e resta fissato alla prima esecuzione osservata.

Il report render include `processRoles`: unica query browser-level
`SystemInfo.getProcessInfo` dopo screenshot e prima dell'attesa8s, budget
1000ms più detach massimo250ms. Non usare `getInfo`, endpoint remoti o dati
di browser personali. CDP non disponibile => render può essere PASS ma ruoli
UNVERIFIED, senza evidence o autorizzazione al sito.

Per il confronto diagnostico, nel solo script amministrativo revisionato:

```js
const candidates = correlateProcessRoles({
  canary, observations: observerReport.observations, hostNet: observerReport.hostNet,
});
```

Importare `correlateProcessRoles` da `ops/qa/pilot/process-roles.js` della stessa
snapshot attestata; i due oggetti sopra sono i report correnti verificati,
non input CLI arbitrari. Il helper non legge file o processi. Richiede identità
run/SHA/invocation concordanti e campioni stabili prima/dopo la query, incluso
ogni campione intermedio del PID Node. Restituisce CANDIDATES o UNVERIFIED;
PID interni/non presenti nel dataset, riciclo, campioni o identità mancanti
non ammettono offset/mapping automatici. I vecchi report non sono certificabili.

**CANDIDATES non è securityPASS:** confrontare indipendentemente profili,
Seccomp/NoNewPrivs, user/net namespace e rete host, policy e protected-path
probe. Il parametro hostNet non costituisce da solo una prova di rete privata;
il correlatore non applica questi gate di sicurezza né sigilla i suoi input.
Se ruoli,
namespace o profilo non sono univoci, registrare
`UNVERIFIED` e non avviare il sito. Per produrre evidence devono risultare tutti
i gate: browser col profilo esatto, Node senza quel profilo, renderer
`Seccomp: 2`, `NoNewPrivs: 1`, user namespace distinto da Node, rete privata e
protected-path probe passati, identità/hash/invocation ID coincidenti. Verificare
nuovamente che il profilo sia caricato subito prima di eseguire il sito.
La unità canary deve avere un namespace di rete privato (`PrivateNetwork=yes`)
attivo per i soli processi canary; verificarne la presenza prima del probe,
senza cambiare configurazioni globali o condivise.

Solo allora il controller crea `chromium-userns-evidence.json` nello state
privato del run: file regolare non-symlink, root-owned `0444`, directory `0700`.
L'oggetto contiene i campi schema 1 definiti dal validatore, inclusi
`observedAt` nella finestra canary e tutti i risultati osservati. È un'attestazione
amministrativa del run, non una firma vendor. Se il file manca, è scrivibile,
non root-owned o non corrisponde esattamente a run/SHA/tree/runtime/policy,
`run-chromium-userns` deve bloccare il child.

Avviare il sito sintetico solo dopo tutti i gate e conservare report/log con
permessi privati. Timeout significa `UNVERIFIED`; errori applicativi restano
visibili come FAIL e non vanno reinterpretati come pass sicurezza. Scope report:
`chromium-site-only`, `completeCore:false`.

## Rollback

Al termine, errore o interruzione, fermare solo l'unità di questo run e
verificare che il suo cgroup non abbia processi residui. Rimuovere dal kernel
solo il profilo QA05 dopo aver confrontato nome e hash del file pinned; spostare
quel singolo file fuori da `/etc/apparmor.d` nello stage protetto del run come
evidenza recuperabile. Conservare runtime, state e log; niente cancellazioni
ricorsive.

Da una seconda sessione verificare che il profilo QA05 non sia più caricato,
entrambe le sysctl siano invariate e i servizi baseline siano attivi. Se l'unità
non si ferma o la rimozione policy fallisce, dichiarare `ROLLBACK_BLOCKED`,
preservare evidenze e riprendere dalla sessione di recovery. Niente reload
globale, reboot, reset di unità altrui o nuovi tentativi per nascondere un
rollback incompleto. La chiusura del pilot richiede conferma della rimozione e
controllo finale dalla seconda sessione.
