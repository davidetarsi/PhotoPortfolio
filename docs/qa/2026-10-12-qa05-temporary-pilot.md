# QA05 — pilot temporaneo prima di R2

Autorizzazione di Davide: anticipare prove reali del sito su VPS, rimandando R2;
backup ancora necessario per runner permanente/manutenzione/unattended.
Un Luna6 implementatore, review Codex. Nessun push o deploy del sito.

## Review locale

Luna `caf556b61919921fae9a7214f548b8d72d6f9853`: argv systemd tipizzati,
DynamicUser/RootDirectory/StateDirectory, preparazione npm senza script, ambiente
child minimizzato e log privati senza overwrite. Pipeline limitata a unit/build:
non rimuove dal profilo core i quattro controlli browser ancora BLOCKED.
Review Codex: spec/qualità accettate per il pilot; suite indipendente **25 file,
222 test PASS, 8,48 s**, diff-check. I test locali usano child simulati e non
certificano l'isolamento Linux. Source SHA/byte-match restano attestazione del
controller, non una proprietà auto-verificata dal runner senza `.git`.

## Prima prova reale — evidenza e limiti

Preflight SSH/Tailscale **21:25:27 UTC / 23:25 Europe/Rome**: 4957 MiB RAM
disponibili; Docker/Tailscale/backup locale attivi, nessuna unit fallita preesistente
e nessun altro pilot. Node24.21.0 root-owned con hash già verificato; nessun browser
predisposto, alcune librerie host assenti. Nessun apt, upgrade o reboot.

- RunID: `0c5eca7a-d81b-4371-ba8c-28cae208f7c2`.
- Stage nuovo: `/var/tmp/portfolio-qa-pilot.b5zwhEjg`, poi root:root0700.
- Archive Git di `caf556b`: SHA256
  `2172c3ce3e0fbe9395496194dfb2bccd3c5dfec576cffc9e1f6b65b0def89e31`.
- Runner e builder remote byte-match con locale; input sigillato readonly.
- Prima preparazione rifiuta correttamente `wrangler.json` tracciato, prima
  dei child. Il controller lo sposta nel solo stage privato fuori dal mount
  `/input`, mode0600, senza leggerne valori o cancellarlo. Input effettivo:
  commit meno quel file runtime, poi Wrangler sintetico dall'example nella copia.
  Archive/stage originali conservati; questa esclusione va applicata prima del
  trasferimento nei prossimi pilot, non aggirando `inspectSnapshot`.
- Seconda preparazione reale: **PASS**, 224 pacchetti in9s, `npm ci
  --ignore-scripts`; log e marker0600. Rete soltanto per package manager nel
  root filesystem dedicato; nessuna credenziale, servizio o repo preesistente usato.
- Primo run: **BLOCKED prima di unit/build**, UID62815 e rete privata verificati.
  Il probe confonde `lstat('/root')` con accesso effettivo: systemd ha creato una
  directory privata mode750 root:root, distinta dalla home host, inaccessibile
  al DynamicUser. Nessun host root/home montato. Fix Luna limitato al probe:
  distinguere metadata da possibilità di lettura/attraversamento, non togliere
  ProtectHome/RootDirectory. Il primo manifest BLOCKED resta conservato.

Risultati di questa prova in
`/var/lib/private/portfolio-qa-pilot-0c5eca7a-d81b-4371-ba8c-28cae208f7c2/`:
marker/log preparazione, `pilot-run.json`, `qa/report.md` e `qa/manifest.json`.
Consultazione con accesso amministrativo SSH/Tailscale o tramite Codex. Nessuna
porta pubblica, token API, timer o unit permanente; utente solo dinamico.

Stato della prima prova: unit/build del sito NOT_RUN; browser/footer/readiness
BLOCKED. Le prove successive sotto non sostituiscono questo esito storico.

## Fix probe dopo review (locale, 2026-10-12)

Il probe distingue ora visibilità metadati (solo `lstat`) e accessibilità effettiva
(`access(R_OK)` oppure `access(X_OK)`): `/root` può esistere come directory privata
vuota di RootDirectory senza essere montabile/leggibile per il DynamicUser. Soltanto
`ENOENT` e `EACCES` sono ammessi; errori inattesi, symlink e tipi anomali restano
BLOCKED. Manifest/report conservano `metadataVisible`, `paths[path]` come booleano
`accessible` e il metodo esplicito. RED/GREEN: regressioni su directory presente ma
inaccessibile, R_OK/X_OK singoli, errori inattesi, tipo anomalo e zero child quando
accessibile. Suite QA locale: 25 file, 226 test PASS. Nessun accesso VPS né modifica
delle protezioni systemd; il controller ripeterà il pilot con nuova UUID e conserverà
il primo manifest BLOCKED. Commit locale dei soli file code/test: `ed35f73`.

## Seconda prova reale — completata, FAIL preservato

- RunID `93704225-9960-4ab4-8466-b489a54f9327`, SHA
  `ed35f731f60a6548669b4e534ffa14c89832b087`, stage nuovo
  `/var/tmp/portfolio-qa-pilot.r5KuO9Rn` root-owned. Archive di 683 file del
  commit, esclusione esplicita di `wrangler.json` prima del trasferimento;
  SHA256 `ad12bb8d023880ce22b75972806b8e6c1311da83342a56341e31a939b796c44d`.
  Runner byte-match locale/remote SHA256
  `df04e07f066c1256eb238c0d2131e55bcd04925a71af6b4b9ef09264152c9884`.
- Preparazione reale PASS, 224 pacchetti in8s, senza lifecycle hook. Unit test e
  build effettivamente eseguiti nello snapshot con configurazione sintetica.
- Seconda sessione osserva UID/GID62815, NoNewPrivileges/ProtectHome/RootDirectory,
  limite3GiB/2CPU, network namespace diverso dal PID1 (4026532590 vs4026531840).
  Probe innocuo dalla sola rete del job: ENETUNREACH; nessuna rete esterna del test.
- **Unit FAIL:** 1401 test totali, 1396 PASS, 2 FAIL, 3 skip previsti. Fallimenti
  `scripts/qa/browser-launch.test.js`: expected del default ignorava la sandbox
  Chromium richiesta su Linux; `ops/qa/agent/diagnose.test.js`: risoluzione URL
  dello schema non filesystem nella suite Vite/jsdom. Correzioni circoscritte
  dei test in corso, nessuna modifica al prodotto o attenuazione della sandbox.
- **Build PASS**; quattro suite browser/footer/readiness **BLOCKED** (runtime non
  predisposto); Worker/visual NOT_RUN. Manifest complessivo **FAIL**, exit1:
  non chiamarlo PASS per il solo successo build o per i test QA mock.
- Runtime effettivo 7min12,185s; CPU8min2,660s; picco561651712 byte (535,6MiB),
  swap peak0. Job concluso, MainPID0. Nessun host servizio interrotto: Docker,
  Tailscale e backup locale attivi. Solo le due unit di pilot fallite attese;
  nessuna nuova unit fallita preesistente, nessun timer/servizio permanente.

Artefatti sulla VPS:
`/var/lib/private/portfolio-qa-pilot-93704225-9960-4ab4-8466-b489a54f9327/`:
`qa/report.md`, `qa/manifest.json`, `qa/unit.json`, log privati unit/build e
preparazione, `pilot-run.json` con osservazione isolamento. Nessun secret in
questi input; sorgenti e dipendenze di prova restano privati e separati.

La verifica dell'esito finale è stata interrotta da indisponibilità della review
automatica delle autorizzazioni per limite account, non da un errore VPS. Il job
systemd ha completato comunque; ripresa del13ottobre ha letto esito e artefatti,
senza aggirare la review, riavviare il job o scartare FAIL. Questa è evidenza di
indipendenza dal controller, non ancora il collaudo formale con Mac spento QA08.

QA04 offsite e QA05 permanente OPEN; browser reali e accettazione umana del sito
ancora aperti. Il backup è rimandato, non dichiarato completo o cancellato.

## Correzioni test-only e terza prova — 13 ottobre

Luna `cd0552ae172d06f848132664aa3d1e2fdf1c63ab`: soltanto due file test
modificati. Expected Chromium rispetta la piattaforma reale e include matrice
darwin/linux; resta la verifica positiva della sandbox Linux. Lo schema viene
letto tramite URL Node esplicito, non il URL globale jsdom/asset Vite con origine
HTTP. Tutte le assertion di schema/path sono conservate, nessuno skip aggiunto.
Review Codex e verifica indipendente in Vite/jsdom: **2 file / 51 PASS**, 1,47s;
Luna: focus Vite51/QA Node51 e aggregata QA226 PASS. Nessun prodotto, schema,
dipendenza, configurazione di sicurezza o baseline visuale modificato.

Terzo pilot lanciato sullo SHA corretto, senza riutilizzare/scartare esiti storici:

- RunID `33755d5a-6e9f-4bb4-a501-afc91fa967cc`.
- Stage `/var/tmp/portfolio-qa-pilot.RatijUUK`, input/runtime readonly.
- Archive SHA256 `c9869800883b93ce41f10587c11e6bb83624d38a7ff5bfc33f1aace5a1cb8b3b`,
  commit meno `wrangler.json`; due test e runner byte-match locale/remoto.
- Preparazione reale PASS, 8,316s. Nuova unit transitoria DynamicUser, rete privata
  nel run, limite3GiB/2CPU; servizi Docker/Tailscale/backup locale ancora attivi.
- Esito finale verificato: **unit PASS (1400 passati, 0 falliti, 3 skip previsti)**,
  **build PASS**. Browser/footer/readiness BLOCKED, Worker/visual NOT_RUN;
  manifest complessivo **BLOCKED**, exit2 atteso, non PASS globale.
- Esecuzione 13ottobre **00:51:20–00:56:27 Europe/Rome** (12ottobre
  22:51:20–22:56:27UTC): 5min6,321s, CPU5min50,439s, picco564756480 byte
  (538,5MiB), swap peak0. MainPID0; nessun processo QA rimasto nella lista UID.
- UID62815, metadata `/root` privata visibile ma non accessibile; `/home`,
  `/srv/claude`, `/data` e socket Docker non accessibili. Prova namespace/rete
  esterna sulla seconda esecuzione documentata sopra; anche questa nuova unit ha
  PrivateNetwork=yes e gli stessi bind/protezioni. Nessuna sandbox indebolita.
- Nuova sessione13ottobre **00:58:29 Europe/Rome**: Docker/Tailscale/backup locale
  attivi; `/etc/portfolio-qa`, unit permanente e timer offsite assenti. Report e
  manifest0600, dentro StateDirectory privata. Nessun secret, modello AI remoto,
  apt, upgrade, riavvio, push o deploy del sito eseguiti.

### Correzione del preflight librerie Ubuntu

Il primo controllo dpkg usava nomi pre-t64 per ATK/bridge/CUPS; non bastava per
dedurre l'assenza delle librerie Chromium. Il controllo successivo su soname
effettivi (`ldconfig -p`) e package t64 conferma ATK, bridge, AT-SPI e CUPS
installate. `libgtk-3-0t64` è assente, rilevante per WebKit. Chromium non è
certificato: mancano ancora il runtime privato e la prova della sandbox; non
presentare tutte le librerie host come mancanti né usare R2 come gate del pilot.
Nessuna dipendenza OS installata durante il controllo.

Finalizzazione operativa: dopo raccolta degli esiti Codex ha resettato soltanto
il flag failed delle tre proprie unit transitorie concluse. Non è rimozione dei
manifest: BLOCKED/FAIL storici, report, log e stage sono conservati. Controllo
successivo: nessuna unit fallita, Docker/Tailscale/backup locale attivi. Nessuna
unit permanente modificata, nessun file/utente o artefatto cancellato.

Risultati effettivi della prova, consultabili via SSH/Tailscale amministrativo:
`/var/lib/private/portfolio-qa-pilot-33755d5a-6e9f-4bb4-a501-afc91fa967cc/qa/report.md`.

## Stato e prossimo perimetro

Pilot deterministico unit/build reale concluso. Le due correzioni test-only sono
revisionate e provate sullo SHA `cd0552a`; risultati FAIL/BLOCKED precedenti,
log, stage e manifest sono conservati. Il prodotto è invariato. Non usare questo
esito per chiudere browser/Worker, sicurezza live, baseline visuale, QA08 Mac-spento
o gate di accettazione umana. QA04 resta aperto e rimandato: non serve per il solo
pilot, serve ancora per attivare runner permanente/manutenzione.

Next tecnico: runtime Chromium privato/versionato e prova sandbox senza bypass;
poi verifiche browser/footer/readiness/Worker locale. WebKit richiede verificare
le dipendenze reali (GTK assente). Nessun pacchetto OS globale o modifica AppArmor
è implicitamente autorizzato. Preparazione dei browser e relativi risultati non
sono già implementati o provati da questo pilot.
