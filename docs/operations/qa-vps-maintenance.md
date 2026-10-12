# QA04 — backup VPS e manutenzione

Questo documento descrive il comportamento locale preparato da QA04; non attesta
un backup remoto, una copia di recupero o un aggiornamento della VPS. Il bucket R2
privato `vps-portfolio-qa-backups` e il limite complessivo di 1.000.000.000 byte
sono decisioni già prese, ma quota, credenziali ristrette, custodia della password
Restic, prima copia offsite e approvazione dell'orario del timer non sono provate.
Finché questi gate restano aperti, l'export e la manutenzione remoti restano
bloccati.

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
- Prima di ogni upload il controller deve misurare l'uso complessivo R2 corrente,
  aggiungere la stima dell'upload e l'overhead, e fermarsi se il totale supera il
  budget decimale di 1 GB o se i metadati sono assenti/stale. QA04 include il calcolo
  conservativo ma non interroga l'account Cloudflare: per questo `apply` resta
  bloccato anche con flag booleani verdi. Il budget non è un hard cap Cloudflare.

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
invece la prova offsite. Il template systemd resta da copiare e configurare solo
dopo i gate; il timer non contiene una cadenza ed è deliberatamente un template
non installabile/non abilitabile finché l'owner non approva un orario.
L'entrypoint restituisce `BLOCKED` con exit 2
finché il probe live del budget non esiste, quindi non dà un falso exit 0. Per il pilot
sono necessari l'accesso recovery verificato, lavori salvati, necessità attuale del
riavvio, backup offsite verificato e approvazione separata per i pacchetti OS.

Fonti ufficiali: [preparazione repository Restic](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html),
[ripristino Restic](https://restic.readthedocs.io/en/stable/050_restore.html),
[formati JSON/NDJSON](https://restic.readthedocs.io/en/stable/075_scripting.html).
