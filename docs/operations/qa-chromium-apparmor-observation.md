# QA05 Chromium AppArmor: osservazione e rollback

Questa procedura copre solo l'osservazione dei metadati della nuova canary e il
rollback del pilot. Non contiene comandi di installazione o caricamento policy.
L'osservazione è amministrativa e vale solo per il run indicato; non è una firma
vendor né certifica altre suite.

## Finestra e ambito

Usare esclusivamente il run ID, lo SHA, il tree digest e il `INVOCATION_ID`
riportati dalla nuova `canary-chromium-userns`. La finestra è quella indicata
nel report (massimo 8 secondi); il Chromium resta vivo durante questa finestra.
Individuare l'unità systemd esatta
`portfolio-qa-pilot-<run-id>-canary-chromium-userns` e il suo cgroup. Se l'unità,
l'invocation ID o il cgroup non corrispondono univocamente al report, fermarsi:
non cercare processi per nome globalmente e non usare la canary storica.

## Metadati consentiti

Dal solo cgroup della canary, identificare i PID Node, browser headless-shell e
renderer tramite i metadati del cgroup/process tree. Per quei PID leggere solo:

- `/proc/<pid>/attr/current` per il profilo AppArmor;
- `/proc/<pid>/status` per UID, `NoNewPrivs` e `Seccomp`;
- `/proc/<pid>/uid_map`;
- link `/proc/<pid>/ns/user` e `/proc/<pid>/ns/pid`.

Non leggere `cmdline`, `environ`, file descriptor, socket, home, log o processi
fuori dal cgroup. Associare i PID ai ruoli usando solo la gerarchia processi e
metadati già esposti dal cgroup; se il ruolo è ambiguo, registrare
`UNVERIFIED`.

L'evidence JSON può essere creato solo dopo avere osservato tutti questi fatti:

- browser con profilo esattamente `portfolio-qa-chromium-1243`; Node senza quel
  profilo;
- renderer con `Seccomp: 2`, `NoNewPrivs: 1` e namespace user distinto da Node;
- canary con rete privata e protected-path probe superati;
- run ID, SHA, digest runtime, SHA binario, hash policy e invocation ID uguali
  ai report del run.

L'evidence è `chromium-userns-evidence.json` nello state privato di questo run,
file regolare senza symlink, proprietà root e modo `0444`, dentro la directory
state privata di modo `0700`. Il processo DynamicUser la legge ma non può
crearvi o sostituirvi la prova root-owned. Deve riportare
`schemaVersion: 1`, `observedAt` entro la finestra canary e tutti i campi
booleani/valori richiesti dal validatore. Se manca una lettura o un valore non è
interpretabile, non creare evidence e non avviare il sito.

## Rollback

Alla fine della prova o in caso di errore, fermare solo l'unità del run e
verificare che il suo cgroup non contenga processi. Rimuovere dal kernel solo la
policy di questo pilot dopo aver verificato che file e hash corrispondano alla
policy approvata; archiviare quel singolo file fuori da
`/etc/apparmor.d` nello stage privato del run. Conservare runtime, state e log.

Verificare da una seconda sessione che il profilo del pilot non sia più caricato,
le sysctl siano invariate e i servizi baseline siano attivi. Se l'unità non si
ferma o la policy non si rimuove, marcare `ROLLBACK_BLOCKED`, preservare le
evidenze e riprendere dalla sessione di recovery. Nessun reload globale, reboot,
reset di unit altrui o nuovo tentativo per mascherare il rollback incompleto.
