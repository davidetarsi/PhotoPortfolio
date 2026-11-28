# QA05 Task7 — Terza canary: processi raccolti, ruoli Chromium ambigui

**RENDER_CANARY_PASS / PROFILE_ATTACH_PASS / PROCESS_CAPTURE_PASS /
RENDERER_ROLE_UNVERIFIED / SITE_NOT_RUN / ROLLBACK_PASS.**

Davide ha approvato una sola nuova canary, con le stesse protezioni e rollback;
test sito soltanto con prove complete. La canary è stata eseguita una volta.
Non sono autorizzati ulteriori tentativi impliciti o modifiche al gate evidence.
Nessun push, deploy, pacchetto OS, browser download, timer o backup modificato.

## Preparazione e identità

```text
runID: 4771715b-cb78-454c-86d7-c467b074973a
sourceSHA: 7e93f281ecc9fe121ce395298f5a6da6b9f9f1e7
codeSHA: 7f69f1fb41454e0a4bad6294766582ff5dcc0c1b
stage: /var/tmp/portfolio-qa-pilot.Ljyp61iG
state: /var/lib/private/portfolio-qa-pilot-4771715b-cb78-454c-86d7-c467b074973a
archiveSHA256: 43343f9c84a284ebdb38da8e7b9f7e972c701814895b5ae1ca9508f783dfb1f0
observerSHA256: 88310fca7b95373230219e2c62a57dba90abcc52a6fa4a9eb960dc6add4daa33
policySHA256: c867fb0bbe06c28e436d8bb04561303dd2177bdb9c6349ef041be80b9b18c038
runtimeTreeDigest: c8167726c6f44ab001e2a29f4882bce28c1ea8dab1e2d040e1c7354d8d372740
```

Preflight15ottobre11:56:13 Europe/Rome: RAM disponibile5680MiB, disco111392MiB,
Docker/Tailscale/backup locale attivi, nessuna unit fallita o pilot concorrente,
policy QA assente, sysctl restrictuserns1/clone1. Checksum Node e Chromium
concordanti con i pin precedenti. Seconda SSH11:56:50; recovery console secondo
conferma umana12ottobre, non restore drill.

Verifica locale fresca sul commit trasferito: **28 file / 324 test QA PASS,
zero skip, 9,24s**. Suite progetto1498PASS/3skip e build/unit precedenti sono
risultati storici, non rieseguiti sulla VPS in questo task.

Archive Git con695file, esclusi Wrangler personale e configurazioni agenti;
byte-match locale/remoto. Runtime root-readonly riutilizzato, Playwright1.63.0,
Chromium1243/versione153.0.8010.12. Nessun clone o credenziale trasferita.
`prepare-chromium-reuse` **exit0/12,682s**, invocation
`511acec1fadc4e32b473766b306d7fc3`; manifest corrente sigillato root0444.

## Blocco preliminare prima del lancio

Alle12:01:05 la prima applicazione amministrativa della policy116→117 è stata
seguita da un rifiuto dell'osservatore: pacchetto argv readonly0444 ma proprietario
ancora `davide`, UID1000, dopo `copyFile`. **Nessuna canary era partita**:
guard prima di spawn, nessuna unit/report canary. Rollback automatico a116.

Verificato il difetto nei metadata, corretto soltanto il proprietario dei quattro
pacchetti del run a root:root, mantenendo byte/hash e permessi0444. Nessuna
modifica al guard o al codice revisionato. Metadata/policy del blocco sono
preservati nello stage con suffisso `.prelaunch-ownership-gate`.
La successiva applicazione della medesima policy ha avviato l'unica canary.
Questo è un errore di preparazione amministrativa, non un errore del sito.

## Risultato della singola canary

Invocation `7b12ae4fa32545cd8ab873b5d70942d5`: **exit0/10,774s**, CPU3,002s,
picco350,4M secondo il launcher, swap0. Pagina sintetica/title/heading e PNG
prodotti. Finestra10:02:31.926–10:02:40.940UTC, attesa fissa8s.
Il PASS è soltanto `chromium-render-canary-only`.

L'osservatore ha raccolto290campioni,282 nella finestra corrente,8PID distinti,
zero errori di lettura. Questa volta i processi non scompaiono per nome comm o
argv0: Node è riconosciuto; **tutti e sette i processi Chromium sono etichettati
browser**, nessuno renderer/zygote/utility. Non dedurne che esistano sette
browser principali: la distinzione dei ruoli è ancora inaffidabile.

| Campione | Identità e osservazioni reali |
|---|---|
| NodePID206556 | MainPID, UID62815×4, NoNewPrivs1/Seccomp2, profilo unconfined, userNS4026531837, netNS4026532912 |
| ChromiumPID206649 | UID62815×4, NoNewPrivs1/Seccomp2, profilo esatto portfolio-qa-chromium-1243 (unconfined), userNS4026531837, netNS4026532912 |
| ChromiumPID206654/206656/206692 | UID62815×4, NoNewPrivs1/Seccomp2, stesso profilo QA; userNS4026532969 e netNS4026532978 distinti da Node, uid_map62815→62815/1 |
| Altri ChromiumPID206653/206673/206676 | UID62815×4, NoNewPrivs1/Seccomp2, profilo QA; userNS/netNS come Node |

Le osservazioni provano processi Chromium in namespace separati, **non quale
PID sia il renderer**. L'eccezione AppArmor è circoscritta al percorso eseguibile,
non una policy AppArmor di confinamento completa. Sandbox Chromium attiva nel
launcher revisionato; rete privata e protezioni systemd originali invariate.
Namespace rete host osservato `net:[4026531840]`, diverso dai due namespace
di rete dei processi del job riportati sopra.
Non sono stati salvati comm, argv/environ o dati di altri job.

## Limite del metodo: non un motivo per ripetere alla cieca

Il classificatore presume ancora argomenti separati da NUL e tratta l'assenza
di un elemento `--type=...` come browser. La cattura reale mostra che questo
criterio non distingue i ruoli. La forma esatta di cmdline non è stata conservata
per la policy di minimizzazione: non è dimostrata sul run la specifica causa
della perdita del flag.

È un'ipotesi coerente, non una prova del caso specifico, che il titolo Linux
riscritto da Chromium aggregi gli argomenti. Il
[sorgente Chromium ufficiale di setproctitle](https://chromium.googlesource.com/experimental/chromium/src/+/HEAD/base/process/set_process_title_linux.cc)
descrive la sostituzione dell'area argv con una singola stringa. Non è stato
verificato il medesimo file nel tag153.0.8010.12: evitare claim di causa certa.

La [definizione ufficiale CDP SystemInfo](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/SystemInfo.pdl)
espone `getProcessInfo` con `type` e `id` (dominio experimental). È una possibile
fonte separata per il ruolo, da confrontare con i metadata kernel già raccolti:
non è implementata né validata sul browser pinned, non sostituisce cgroup,
identità eseguibile, namespace o controlli amministrativi. Eventuale mapping dei
PID fra namespace andrà verificato prima di fidarsi dei numeri.

**Il blocco attuale è nel nostro osservatore, non un errore dimostrato del sito
e non nel backup R2.** I test locali coprivano cmdline NUL-separate, non tutte le
forme reali. Serve rivalutare l'identificazione dei ruoli prima di nuovi tentativi;
nessuna nuova correzione o prova nativa è stata avviata automaticamente.

## Gate e rollback

**Nessuna evidence amministrativa creata, suite sito NOT_RUN.** Non sostituiti
ruoli mancanti con inferenze sui namespace. Nessun quarto tentativo.

Cgroup proprio terminato/MainPID0 prima della rimozione, policyhash verificato;
rimossa solo la policy QA, file preservato come `stage/policy-removed`.
**Baseline116profili ripristinata esattamente**, attestata in `stage/rollback.json`:
SHA256 `7a3a9539f8d2eb10b7c37b191b7be2d66e68cf732d7d2aef62e42dffdc5a1ec8`.
Seconda SSH12:03:58 Europe/Rome: file policy assente, sysctl1/1, tre servizi
attivi, nessuna unit fallita o pilot residuo. Nessun reboot/reload globale,
modifica SSH/firewall, cancellazione o servizio permanente.

Artefatti conservati in stage/state privati. Copia di questo report prevista in
`state/report.md`, root0600, con checksum locale/remoto confrontato.
Restano aperti QA05permanente, QA04offsite, QA06–08live, altre suite browser/
WebKit/Worker/visual e accettazione umana H1–H5. Pipeline Mac-spento non pronta.

Riferimenti: [piano](../superpowers/plans/2026-10-13-qa05-chromium-apparmor.md),
[review Task6](2026-10-14-qa05-observer-local-review.md),
[seconda canary](2026-10-14-qa05-second-canary.md),
[runbook](../operations/qa-chromium-apparmor.md).
