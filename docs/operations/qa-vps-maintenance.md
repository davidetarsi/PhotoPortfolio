# QA04 — backup VPS e manutenzione

Questo documento descrive il comportamento locale preparato da QA04; non attesta
un backup remoto, una copia di recupero o un aggiornamento della VPS. Il bucket R2
privato `vps-portfolio-qa-backups` è ora creato e il margine account è stato
osservato in dashboard; resta il budget complessivo di 1.000.000.000 byte.
Accesso ristretto, password Restic operativa, prima copia offsite e
avvio/collaudo del servizio non sono provati. Davide
ha approvato l'orario export giornaliero delle 05:00 Europe/Rome (dopo le 04:30);
il timer resta comunque non installato e non abilitato.
Finché questi gate restano aperti, l'export e la manutenzione remoti restano
bloccati.

**Eccezione approvata12ottobre, verificata13ottobre:** i test deterministici
temporanei del sito non dipendono dal backup offsite. Il pilot QA05 ha eseguito
unit/build reali in sandbox transitoria, senza installare runner permanente o
modificare servizi esistenti. [Risultati e limiti](../qa/2026-10-12-qa05-temporary-pilot.md).
QA04 rimane aperto/rimandato; non riutilizzare i risultati del pilot come prova
di backup recuperabile o autorizzazione alla manutenzione/attivazione permanente.

## Controllo locale

Eseguire il controllo soltanto su una fixture o su un packet non segreto:

```sh
node ops/qa/operational-check.js --mode dry-run --evidence /percorso/evidence.json --out /percorso/output
```

La CLI accetta solo `--mode dry-run`; legge JSON di evidenza, crea `readiness.json`
e non avvia Restic, SSH, Wrangler, apt o un reboot. Essendo una verifica locale,
la CLI non attribuisce autorità operativa alla policy letta dal file: il suo
report rimane BLOCKED anche con dati formalmente validi. Un exit code `2` significa
`BLOCKED`; il fatto che il timer sia attivo o che l'ultimo task sia verde non prova
la freschezza dell'archivio. Il readiness passa solo con backup offsite verificato
da non più di 24 ore, hash sorgente/ripristino concorde, recovery confermato,
destinazione registrata e policy valida. Il differimento manutenzione conserva
la motivazione e lascia `postBootVerified` falso.

## Pacchetto locale del controller

Task4 prepara un pacchetto npm separato per il controller di backup, senza deploy.
Da una checkout revisionata, passare uno SHA Git di 40 caratteri e una directory di
output che non esista. La CLI valida il formato e registra il valore, ma non verifica
che coincida con il commit della checkout: chi prepara il payload deve fornire lo SHA
revisionato corrispondente ai byte copiati.

```sh
node ops/qa/admin/package-controller.js --source-sha <SHA> --out <directory-nuova>
```

La CLI copia soltanto `ops/qa/backup-args.js` e i dieci moduli amministrativi
allowlistati dal brief Task4. Il package principale è `private`, `type: module`,
senza script e dichiara una sola dipendenza runtime: `@aws-sdk/client-s3` esatta
alla versione `3.1083.0`. Il lock separato contiene solo la chiusura selezionata
dal lock v3 già revisionato: 26 pacchetti, con versioni, URL registry e integrity
conservati. Vite, React, Playwright, Wrangler e le dipendenze del sito restano fuori.

La CLI copia byte da file regolari, rifiuta symlink e non sovrascrive directory
esistenti. Il manifest registra lo SHA fornito e gli hash SHA-256 dei file di codice,
`package.json` e `package-lock.json`; il manifest non include un hash di sé stesso.
Lock incompleto, range peer/dependency non soddisfatto, registry diverso da
`https://registry.npmjs.org/`, integrity assente o non SHA-512, link/workspace,
hook lifecycle e pacchetti nativi bloccano la generazione. La CLI non usa rete,
processi, configurazioni private o credenziali; senza argomenti stampa l'uso e termina
con exit 2 senza creare file.

Questo è un pacchetto locale da revisionare. Non attesta un archivio, l'installazione
Linux, permessi sul target, dry-run root o stato dei servizi VPS. Nessun deployment
è stato eseguito da Luna; Codex lo valuterà solo dopo review indipendente e preflight.

Aggiornamento Codex, 12 ottobre: review locale accettata e deployment **inattivo**
autorizzato/eseguito in `/opt/portfolio-qa/backup-controller`, SDK e 26 dipendenze
esatte del lock. Permessi/root ownership verificati da una seconda sessione; dry-run
exit2 BLOCKED atteso. [Evidenza completa](../qa/2026-10-11-qa04-review.md).
Nessuna configurazione credential, servizio, timer o prima copia R2 ancora attivi.
Per trasferimenti macOS/Linux usare archivio senza metadati:
`COPYFILE_DISABLE=1 tar --no-xattrs --format=ustar`, verificando elenco esatto/hash.
Per npm usare userconfig e globalconfig **distinti**, in staging isolato: usare due
volte `/dev/null` causa errore di double-loading. Ambiente minimo, registry ufficiale,
lock/integrity verificati e `--ignore-scripts`; non installare le dipendenze del sito.

Usare `vitest.qa.config.js` per i test standalone QA04. Non carica la configurazione
Vite, `wrangler.json` o file `.env` del checkout:

```sh
npm exec -- vitest run --config vitest.qa.config.js ops/qa --maxWorkers=1
```

## Confini backup

- La destinazione deve provenire da un registro amministrativo root-owned. Nessun
  URL, comando o percorso credenziale proviene da una JobRequest.
- Gli archivi VPS ammessi sono file regolari con nome controllato sotto
  `/var/backups/vps`; gli artefatti QA sono bundle verificati sotto il delivery
  root amministrativo. Niente symlink o path forniti dal job.
- Il trasferimento futuro userà la cifratura locale di Restic. Il contenuto della
  password resta nel credential store root-only; non inserirlo in repository,
  argomenti, log o report. L'argv contiene soltanto il riferimento al file protetto.
  Per SFTP sono obbligatori `BatchMode=yes`, timeout e `StrictHostKeyChecking=yes`
  con `known_hosts` dedicato.
- La simulazione locale percorre backup, selezione snapshot JSON, restore e hash
  usando soltanto gli adapter finti dei test; restituisce SIMULATED, mai prova
  offsite/PASS. Le funzioni con adapter iniettati non sono una sandbox: non collegare
  un executor reale alla modalità simulate. Il futuro restore di verifica userà
  uno snapshot ID esplicito e una directory UUID sotto
  `/var/lib/portfolio-qa-admin/restore`. Il risultato PASS prova solo la lettura e
  l'hash del singolo archivio esportato; non dimostra il ripristino di Coolify,
  SQLite o dei servizi VPS.
- La preview retention usa solo `forget --dry-run`, tag QA dedicato e 30 giorni per
  gli archivi VPS. Nessun `prune`, forget reale o `unlock` è previsto. Risultati QA
  seguono 7 giorni per PASS e 30 per gli altri esiti; patch non consegnate e ultimo
  backup valido restano protetti. Se budget o margine non bastano, bloccare upload
  e avvisare: non cancellare dati per rientrare nel limite.
- Il probe nativo enumera tutte le pagine `ListObjectsV2` senza prefix, somma oggetti
  e metadati Restic, e blocca se trova multipart upload incompleti, risposte malformate,
  timeout o superamento del limite di 100 richieste/60 secondi. Nessuna key o errore SDK
  viene riportato. Il factory S3 usa endpoint e credenziali espliciti e `maxAttempts: 1`.
- Sotto un lock esclusivo il controller controlla file root-owned 0600, hash e freschezza
  massima 24 ore, poi gzip/tar, backup, snapshot, restore in directory UUID nuova e hash.
  Preflight: `uso corrente + (dimensione archivio × 2) + 67.108.864 byte`; dopo l'export
  misura di nuovo l'uso e conserva lo snapshot id se il probe fallisce. È una stima
  conservativa, non un hard cap Cloudflare né una garanzia di costo zero. Nessun prune,
  abort multipart o retry automatico per recuperare spazio.
- Il lock verifica la catena completa degli antenati, non solo la directory
  immediata; non ruba né sostituisce lock esistenti. Cleanup restore richiede UUID
  e marker del run proprietario. L'executor accetta solo argv Restic costruiti
  per backup, snapshots e restore della request; `forget`, `prune`, `key` e altri
  comandi non sono eseguibili dal context export.
- Questi controlli sono stati provati solo con client/FS/processi finti. Non attestano
  quota, credenziali, copia offsite o restore reali. Il comando CLI senza argomenti e
  `--mode dry-run` non caricano contesto/segreti né eseguono processi; `apply` richiede
  il programma effettivamente root-owned e i soli file fissi `/etc/portfolio-qa/*`.
  Anche dopo il collaudo locale, il remoto resta bloccato finché bootstrap e prova reale
  della copia offsite non siano completati e verificati.

## Manutenzione

`prepareMaintenance` produce al massimo una simulazione
`apt-get --simulate install --only-upgrade` per l'elenco approvato. Un reboot
autorizzato non implica upgrade. In modalità defer il piano registra il rischio e
la motivazione senza affermare che il kernel è aggiornato. Il codice locale non
esegue apt né riavvia la macchina.

Un'applicazione futura richiede packet, programma e registro root-owned, senza
symlink, con digest invariato e i relativi gate remoti esplicitamente verificati.
Il primo export può produrre la prova offsite richiesta per i passi successivi;
non richiede che la prova esista già. Manutenzione e export di artefatti richiedono
invece la prova offsite. Il timer non contiene ancora `OnCalendar`: la cadenza 05:00
Europe/Rome è approvata ma resta non installabile/non abilitabile fino al bootstrap e
collaudo isolato del servizio. Il template service usa Node dedicato e timeout runtime;
non presume che Node o Restic siano installati. Nessun install, attivazione o accesso
remoto è stato eseguito in QA04 locale. Per il pilot
sono necessari l'accesso recovery verificato, lavori salvati, necessità attuale del
riavvio, backup offsite verificato e approvazione separata per i pacchetti OS.

Il file `offsite-request` e l'approvazione/digest sono legati a path e SHA statici:
il timer, quando sarà abilitato, non sceglie da solo un backup giornaliero nuovo.
Prima dell'attivazione serve un refresh/picker root-trusted, approvato, che identifichi
l'archivio corrente e produca una nuova approval digest-bound. Questo gap non è
implementato da Task3 ma è lavoro tecnico residuo di QA04 prima dell'attivazione
giornaliera, non una scelta umana mancante. Non aggiungere helper privilegiati o
usare input del job per aggirarlo. Il bootstrap autorizzato dei soli Node/Restic è
ora verificato; non autorizza implicitamente il deployment di questo controller.
[Evidenza e limiti del bootstrap](qa-restic-installation-preflight.md).

## Prossimi passaggi operativi — checkpoint del 12 ottobre

1. **Login e margine verificati il 12 ottobre** nel browser integrato: dashboard
   R2 con 7,86 MB totali (3,91 MB foto prod + 3,95 MB staging), Class A 0,
   Class B 50, consumo fatturabile 0 USD nel periodo 9 ottobre–9 novembre.
   Sono valori visualizzati dalla dashboard, non una quota hard o una garanzia
   di gratuità futura. La [franchigia Standard](https://developers.cloudflare.com/r2/pricing/)
   è condivisa dall'account; resta il nostro budget complessivo di 1 GB decimale.
2. **Bucket `vps-portfolio-qa-backups` creato e verificato**: Standard, 0 B,
   Public Access Disabled; location Automatic, senza giurisdizione specifica,
   nessun dominio pubblico, binding, upload o modifica ai bucket del sito.
   Il repo Restic non è ancora inizializzato. Davide deve ora generare una
   credenziale S3 dedicata con **Object Read & Write**, applicata soltanto a
   questo bucket (non Admin, non tutti i bucket), e salvare Access Key ID e
   Secret Access Key nel gestore password. Nessun riuso di chiavi generali.
   La [guida ufficiale R2](https://developers.cloudflare.com/r2/api/tokens/)
   distingue queste credenziali S3 dal normale API token Cloudflare. Non inviare
   valori o screenshot con segreti a Codex; l'accesso ristretto è ancora da provare.
3. Inserimento password Restic e credenziali R2 da parte di Davide nel proprio
   terminale, con file protetti sul server e prompt verificato. Codex prepara i
   passaggi ma non riceve/stampa/salva i valori; controlla soltanto esiti/metadati.
   Non scrivere packet di approval con gate veri per supposizione.
4. Configurazione amministrativa revisionata, primo export manuale cifrato e restore
   del singolo archivio con hash concorde. Repo Restic non inizializzato: inizializzare
   solo dopo verifica della destinazione nuova/vuota e autorizzazione del passo,
   mai come fallback a un errore di autenticazione. Nessun restore di servizi live.
5. Completare selection/refresh giornaliero e collaudo prima del timer delle 05:00
   Europe/Rome. Il controller attualmente installato è la variante manuale statica:
   non abilitarne il timer per simulare una schedulazione completa.
6. Solo con readiness reale QA04: QA05 provisioning/pilot isolato, poi attivazione
   condizionale delle parti agentiche e QA08 unattended. Nel frattempo QA06/07 mock
   e QA08 locale possono procedere secondo l'indice; non sono prova Mac-spento.

Stato corrente: strumenti e controller inattivo installati; credential/config/unit
assenti. Sito, produzione, altri servizi VPS e timer del backup locale invariati.

Fonti ufficiali: [preparazione repository Restic](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html),
[ripristino Restic](https://restic.readthedocs.io/en/stable/050_restore.html),
[formati JSON/NDJSON](https://restic.readthedocs.io/en/stable/075_scripting.html).
