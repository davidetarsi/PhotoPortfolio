# QA05 — Prova nativa CDP/kernel e prime pagine Chromium sulla VPS

**CANARY_PASS / SECURITY_GATES_PASS / CHROMIUM_SITE_PASS / ROLLBACK_PASS.**

Il 15 ottobre Davide ha autorizzato una sola canary nativa dopo il
[Task2 revisionato](2026-10-15-qa05-cdp-task2-review.md), con preflight,
rollback e test sintetici del sito solo dopo tutti i gate. Codex ha eseguito
l'amministrazione temporanea; nessun nuovo subagent o cambiamento al codice.
L'autorizzazione è esaurita, non abilita altri tentativi o un runner permanente.
Questo risultato non modifica gli esiti delle canary storiche.

## Identità e preparazione

```text
runID: ffb3a55e-2d5b-41c7-aa6b-42cb27465c2c
sourceSHA: f118f5dd141c9d50e92d68ae11c651113e7fc888
codeSHA Task2: d3d8553
stage: /var/tmp/portfolio-qa-pilot.cMUPRCd5
state: /var/lib/private/portfolio-qa-pilot-ffb3a55e-2d5b-41c7-aa6b-42cb27465c2c
archiveSHA256: e3ab828c28c9344e3d83daadef33682358bcc1ec532c10eada8cfbf88d6cd761
operatorSHA256: b74cfd141087bdb08834d192b0b6f94afecac68d1f231d5dd88c8e446be53ded
policySHA256: c867fb0bbe06c28e436d8bb04561303dd2177bdb9c6349ef041be80b9b18c038
runtimeTreeDigest: c8167726c6f44ab001e2a29f4882bce28c1ea8dab1e2d040e1c7354d8d372740
```

Preflight readonly16:12:24UTC: accesso Tailscale come davide, due connessioni
SSH indipendenti e sessione di recupero mantenuta aperta; RAM disponibile5706MiB,
disco110911MiB, Docker/Tailscale/backup locale attivi, nessuna unit fallita o
pilot concorrente. Sysctl userns1/1 invariati, parser4.0.1 e ABI4 disponibili,
116 profili, nome/file QA assenti. Recovery Netcup secondo conferma umana del
12ottobre: nessuna nuova verifica GUI o prova di ripristino.

Node24.21.0 riutilizzato da `/opt/portfolio-qa/runtime`, checksum del bootstrap
concordante. Il primo percorso ipotizzato non esisteva: risolto in sola lettura,
senza fallback o installazioni. Playwright1.63.0/Chromium1243 già presenti,
versione browser153.0.8010.12. Archivio Git703file, senza Wrangler personale,
configurazioni agenti o credenziali; hash locali/remoti corrispondenti.

`prepare-chromium-reuse`: exit0,12,093s, invocation
`f5fbed5560dc4df2ae52b7aadd8798ae`. Installazione npm isolata dal lock con
`--ignore-scripts`, nessun browser/runtime scaricato. Snapshot root-readonly,
state0700; pacchetti argv e manifest sigillati root:root0444 prima della policy.
Non è stato ripetuto il precedente errore di proprietà dei pacchetti.
La verifica locale fresca precedente al run conta394QA PASS/zero skip9,45s;
1570test progetto PASS/3skip sono il risultato locale precedente, non nuovi
test eseguiti sulla VPS in questa operazione.

## Canary e gate amministrativi

Parser dry-run e nome esatto verificati; caricamento del solo profilo pinned,
delta esatto116→117. Policy root0444, medesimi byte approvati; nessun reload
globale, sysctl, SUID, `--no-sandbox` o modifica ai servizi esistenti.

Una sola canary, invocation `4ebaa9e59fdd4b73ae10960fb24a1f72`, exit0,
runtime10,586s. Finestra rendering16:28:30.981–16:28:39.838UTC;
query CDP16:28:31.831–16:28:31.837UTC, quindi attesa fissa8s.
Screenshot/title/heading sintetici verificati. CDP dichiara un browser e un
renderer, più GPU e un ruolo unknown: nessun ruolo dedotto da argv/comm.

L'osservatore amministrativo ha raccolto274campioni/8PID,267campioni nella
finestra della canary. Il correlatore restituisce CANDIDATES con identità
stabili prima/dopo la query; i controlli di sicurezza sono successivi e separati.

| Processo correlato | Verifiche kernel nella finestra corrente |
| --- | --- |
| Node1092683,36campioni | MainPID, eseguibile pinned, UID62815×4, profilo unconfined senza eccezione QA, NoNewPrivs1; userNS4026531837/netNS4026532912 |
| Browser1092778,33campioni | Eseguibile Chromium pinned, profilo esatto `portfolio-qa-chromium-1243 (unconfined)`, UID nonroot, NoNewPrivs1; netNS4026532912 |
| Renderer1092828,33campioni | Stesso profilo esatto, UID nonroot, Seccomp2/NoNewPrivs1; userNS4026532969 distinto da Node, netNS4026532978 |

Host netNS4026531840, distinto da tutti i namespace dei processi usati nei gate.
Metadata systemd catturati realmente durante la stessa invocation: DynamicUser,
PrivateNetwork, NoNewPrivileges, PrivateTmp/Devices, ProtectHome attivi,
ProtectSystem strict, CapabilityBoundingSet vuoto, RootDirectory attesa e
KillMode control-group. Probe dei percorsi protetti passato attraverso la
canary da sorgente attestata, senza leggere credenziali.

Una lettura `cgroup.procs` ha restituito ENOENT durante il ciclo di vita della
unit: il diagnostico, privo di timestamp proprio, è conservato; non è un campione
né viene usato per inventare identità mancanti. Tutti i campioni necessari ai
gate risultano completi. Il profilo AppArmor è un'eccezione userns circoscritta
al percorso, **non una policy AppArmor di confinamento completa**.

Solo dopo questi controlli e la conferma del profilo ancora caricato, Codex ha
creato `chromium-userns-evidence.json` root0444 nella directory privata0700.
`observedAt`16:28:39.683UTC proviene da un campione renderer reale. Validatore
originale PASS, identità run/SHA/runtime/policy/invocation concordanti; nessuna
firma vendor implicita o modifica al gate.

## Test del sito effettivamente eseguiti

Invocation sito `2e2244e6d49b4841aa540a973b4c4cfb`: exit0, runtime34,439s.
Test16:28:41.868–16:29:14.559UTC, **16 casi PASS**, errori0,
violazioni axe0 in tutte le classi di impatto, preview server chiuso.

- Sette rotte a390×844 e1440×900: `/`, `/fotografia`, `/software`,
  `/software/packlog`, `/software/photo-portfolio-template`, `/about`, `/qa-photo-1`.
- Due scenari aggiuntivi mobile nella preview R3:8album e30album/titoli lunghi.

Report grezzo e normalizzato concordanti. Scope `chromium-site-only`,
`completeCore:false`. API, immagini e progetti sono fixture sintetiche; nessun
contatto reale o risorsa Cloudflare live. Font Google intercettati e omessi,
rete esterna bloccata. Controllati anche gli screenshot fotografia mobile e
desktop: costa e isobate visibili; non è accettazione del design finale.

**Non eseguiti qui:** WebKit/Safari, matrice wide/estesa, suite Worker HTTPS,
footer/readiness dedicati, visual regression con baseline approvate, unit/build
aggiornati sulla VPS, audit di sicurezza completo o collaudo Mac-spento.
Nessuna somma dei16casi browser con i394/1570test locali sovrapposti.

## Rollback, conservazione e prossimo passo

Rollback automatico16:29:14.649UTC: nessun PID/cgroup residuo delle due unit,
rimosso solo il profilo QA hash-matched, singolo file policy archiviato come
`policy-removed` nello stage. Baseline esatta116ripristinata. Seconda SSH
16:29:51UTC e postflight conservato16:30:56.095UTC: entrambi MainPID0/cgroup
assenti, policyfile assente, Docker/Tailscale/backup attivi, nessuna unit fallita.
I servizi e il backup esistenti non sono stati modificati.

Stage root0700 e state privato restano sulla VPS con report JSON, operatori,
log e screenshot. Una copia privata di18artefatti è stata recuperata nella
workspace SDD locale ignorata `2026-10-15-qa05-cdp-process-roles/native-evidence`;
checksum di tutti e18verificati, correlatore e validatore rieseguiti sugli
artefatti senza nuovo browser: PASS. Una copia Markdown di questo documento
è conservata nello state VPS come `report.md`; non contiene credenziali.

Il blocco di identificazione renderer è risolto **per questo run Chromium**.
Restano runner permanente, altre suite native, QA04/offsite rinviato,
QA06–08live e prove di consultazione/disconnessione. Prima di una nuova
esecuzione serve un perimetro approvato; nessun altro pilot o installazione
implicita. Nessun push, merge, deploy, apt, reboot, utente/servizio/timer
permanente, secret o dato reale trasferito.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali su
telefono/tablet, Safari, VoiceOver e zoom200%; bucket/protezioni, eventuale
migrazione e staging. Il PASS sintetico non chiude H1–H5.
