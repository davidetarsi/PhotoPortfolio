# QA05 Task0C — AppArmor applicato, canary renderizzata, evidenza incompleta

**Stato: LOCAL_REVIEWED / PROFILE_ATTACH_PASS / RENDER_CANARY_PASS /
SECURITY_UNVERIFIED / SITE_NOT_RUN / ROLLBACK_PASS.**

Davide ha approvato il piano e la sola applicazione temporanea, con Luna6
implementatore e Codex reviewer/operatore. Nessun bypass della sandbox o delle
protezioni globali. R2 rimane rimandato per questo pilot; non ne è il blocco.

## Implementazione e review

- Task1 Luna `7e9212d`, correzione scope `12689ed` (report scratch rimosso
  dall'indice, conservato sul disco); root review/QA280PASS.
- Task2 Luna `6a40cb7..dc769c1`; review ha bloccato un possibile scambio del
  file evidence tra controllo e lettura, test negativi mancanti e24nuovi skip.
  Corretto reader con O_NOFOLLOW e stat/read sullo stesso descriptor; test
  positivi portabili con soli UID metadata simulati, default reader negativo
  su filesystem reale. Nessun test eseguito come root.
- Verifica indipendente finale Codex sullo SHA `dc769c1`: comando
  `node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js`,
  **27file/297test PASS, zero skip, 8,97s**; diff-check.
- Correzione tecnica del piano `98ed956`: evidence root0600 sarebbe illeggibile
  al DynamicUser. Proposta root0444 nella state0700 protetta da `/var/lib/private`,
  soltanto metadati QA nonsecret. Nessuna evidence creata in questo pilot perché
  l'osservazione renderer non è completa.

## Preparazione reale e identità

Preflight **13ottobre19:10:01 Europe/Rome**: RAM disponibile4852MiB,
disco112565MiB; Docker/Tailscale/backup locale active, nessuna unit fallita o
altro pilot. Seconda SSH verificata, recovery console disponibile secondo
conferma Davide12ottobre (non restore drill).

```text
runID: 1aff8f3b-33b9-4986-b14f-f2423d42c7dc
sourceSHA: dc769c1370f4923f2e62345be9635b9d6fd03a1e
stage: /var/tmp/portfolio-qa-pilot.Ih1XWiRh
state: /var/lib/private/portfolio-qa-pilot-1aff8f3b-33b9-4986-b14f-f2423d42c7dc
archiveSHA256: 685002a874a450c953a1a2d6ce0a04ce937fb7999cb219e3fc1ba5ec0cd64e76
policySHA256: c867fb0bbe06c28e436d8bb04561303dd2177bdb9c6349ef041be80b9b18c038
runtimeTreeDigest: c8167726c6f44ab001e2a29f4882bce28c1ea8dab1e2d040e1c7354d8d372740
```

Source da archive Git meno Wrangler personale; argv/hash local/remoto
concordanti, source/runtime readonly, DynamicUser e rete privata nel test.
Browser già scaricato copiato nel percorso versionato sotto `/opt/portfolio-qa/browsers`:
nessun nuovo download, pacchetto OS, credential, clone o servizio permanente.
Copia658MiB soltantoVPS; checksum eseguibile identico al pin del piano e diff
ricorsivo source/copia senza differenze. Inventario completo verificato nel job.

`prepare-chromium-reuse` **PASS13,312s**, npm isolato senza hook, nuovo manifest
con SHA/run attuali, sigillato root0444. Playwright1.63.0/revisioni1243.

## AppArmor e canary reali

Parser dry-run/nome PASS. Installazione atomica del solo file previsto, senza
sovrascrittura, e caricamento del solo profilo `portfolio-qa-chromium-1243`:
**116profili baseline →117**, nessun altro profilo cambiato, sysctl1/1 invariati.

Canary invocation `5d4193fd58e04884b3940295f4cb9c66`, **exit0/12,783s**,
CPU4,262s, picco memoria492,1MiB dal launcher; questi non sono metriche sito.
Pagina/title/heading e screenshot sintetici prodotti; Chromium153.0.8010.12.
Finestra report17:15:03.125–17:15:12.633UTC (19:15Europe/Rome), hold8s.
Il PASS è esplicitamente `chromium-render-canary-only`, non security PASS.

Osservazioni amministrative nel solo cgroup, filtrate alla finestra della
canary/invocation corretta:

- NodePID2970438: UID62815 (nonroot), NoNewPrivs1, profilo `unconfined`.
- BrowserPID2970623: UID62815, NoNewPrivs1, profilo esatto
  `portfolio-qa-chromium-1243 (unconfined)`; attachment provato, non soltanto
  caricamento della policy. Launcher impone Chromium sandbox=true.
- Node/browser rete `net:[4026532590]`, diversa dall'host `net:[4026531840]`.
- **Renderer non registrato.** L'osservatore operativo selezionava i processi
  non-main anche tramite comm=`chrome-headless`; non ha raccolto un campione
  renderer classificabile. È un limite dell'osservazione, non una prova che
  il renderer sia senza sandbox. La causa precisa dell'assenza va confermata
  con diagnostica dei soli PID propri, senza deduzioni sul nome effettivo.

209osservazioni grezze,195 nella finestra; fase root iniziale del launcher
fuori finestra non attribuita al runtime Node. Nessun argv grezzo/environ o dato
di altri job salvato. Raw metadata privati nello stage.

Il gate ha operato correttamente: **nessuna evidence amministrativa fabbricata,
nessuno script sito eseguito**. Anche renderer Seccomp/user namespace restano
UNVERIFIED. Non ripetuta la canary oltre la singola prova autorizzata.

## Rollback e prossimo gate

Cgroup esaurito/MainPID0; rimossa soltanto la policy QA e archiviato il suo
file come `stage/policy-removed`. **Baseline116profili ripristinata esattamente.**
Seconda SSH **19:17:37Europe/Rome**: sysctlrestrict1/clone1, tre servizi active,
nessuna unit fallita, file temporaneo assente da `/etc/apparmor.d`. Nessun reboot,
reload globale, modifica SSH/firewall o cancellazione di artefatti. Runtime,
source, manifest, screenshot e log conservati.

Le unit transitorie concluse sono state garbage-collected: un successivo
`systemctl show` non restituisce più proprietà/invocation/counter completi.
Numeri sopra provengono dal launcher e dai campioni raccolti durante la prova,
non dai default della unit assente. Non servono reset-failed o restart.

Per proseguire: correggere l'osservatore (classificazione/processi e errori
campionati, senza dipendere dal solo comm), revisionarlo e autorizzare **una nuova
canary circoscritta** con stessa policy/protezioni e rollback. Solo con prova
renderer completa e evidence sigillata si avvia la suite sito. Nessuna nuova
eccezione AppArmor o disattivazione di sicurezza proposta.

Restano aperti WebKit/footer/readiness/Worker/visual, QA05permanente, QA04offsite,
QA06–08live e gate H1–H5. Unit1400/buildPASS sucd0552a sono risultati storici,
non rieseguiti su questo SHA. Nessun push/merge/deploy o readiness Mac-spento.

Riferimenti: [piano](../superpowers/plans/2026-10-13-qa05-chromium-apparmor.md),
[runbook](../operations/qa-chromium-apparmor.md),
[pilot precedente](2026-10-13-qa05-chromium-pilot.md).
