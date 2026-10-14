# QA05 — Seconda canary: rendering riuscito, osservatore ancora incompleto

**Stato al 14 ottobre 2026: LOCAL_QA_PASS / PROFILE_ATTACH_PASS /
RENDER_CANARY_PASS / SECURITY_UNVERIFIED / SITE_NOT_RUN / ROLLBACK_PASS.**

Davide ha autorizzato la correzione dell'osservatore con un solo Luna6 e review
Codex, poi una seconda canary temporanea con policy e protezioni immutate.
Questa autorizzazione è stata utilizzata: non comprende un terzo tentativo.
R2 resta rimandato e non è il motivo del blocco dei test browser del sito.

## Codice e verifica locale

Piano Task5 approvato in `f2833f7`; osservatore e test implementati da Luna6,
revisionati e committati da Codex in
`5af19d267a519594b437e76b185e91466ccc21d9`.
La review ha corretto la validazione dell'InvocationID: systemd usa 32 caratteri
esadecimali, non il formato UUID con trattini.

Verifica indipendente finale: `node node_modules/vitest/vitest.mjs run --config
vitest.qa.config.js`, **28 file / 305 test PASS, zero skip, 14,30 s**.
Sono test locali del codice QA, non 305 test del sito sulla VPS.
Nessuna modifica al gate evidence, dipendenze, applicazione o dati personali.

## Identità e preparazione reale

```text
runID: 8805f2dc-d7aa-4fdd-a4cd-bc76d6dfe9d3
sourceSHA: 5af19d267a519594b437e76b185e91466ccc21d9
stage: /var/tmp/portfolio-qa-pilot.EfqX68OR
state: /var/lib/private/portfolio-qa-pilot-8805f2dc-d7aa-4fdd-a4cd-bc76d6dfe9d3
archiveSHA256: 779a950e7a93631395683ce11f773ea53327190513a7e9df7283be38b8311bd7
observerSHA256: 0e723b0c0d96a30f3df35aa17fbdaa90b43276de23119e41efe3ae21aa20d70e
policySHA256: c867fb0bbe06c28e436d8bb04561303dd2177bdb9c6349ef041be80b9b18c038
runtimeTreeDigest: c8167726c6f44ab001e2a29f4882bce28c1ea8dab1e2d040e1c7354d8d372740
```

Preflight 17:26:15 Europe/Rome: RAM disponibile 4913 MiB, disco disponibile
111418 MiB, Docker/Tailscale/backup locale attivi, nessuna unit fallita,
sysctl user namespace 1/1 e policy QA assente. Seconda SSH verificata alle
17:36:08 prima dell'applicazione.

Runtime già attestato riutilizzato, nessun nuovo download: Playwright 1.63.0,
Chromium revision 1243/versione 153.0.8010.12, 658 MiB soltanto sulla VPS.
`prepare-chromium-reuse` PASS, exit0/14,750 s, invocation
`2cc430da3b9c444591307a42f785fa17`; manifest corrente sigillato root0444.
Snapshot e runtime in sola lettura, DynamicUser, rete privata e limiti originali.
Nessuna credenziale, dato di produzione, pacchetto OS o servizio permanente.

## Seconda canary e limiti della prova

Caricata soltanto la policy `portfolio-qa-chromium-1243`, invariata dal primo
tentativo: baseline 116 profili → 117. Parser e installazione senza sovrascrittura
verificati. Nessun reload globale o allentamento delle protezioni.

Canary invocation `34963a5c0b364879a588c03d30069872`: **exit0/11,895 s**,
CPU 3,899 s, picco 350,5 MiB dal launcher. Rendering/title/heading e screenshot
sintetici riusciti. Finestra 15:40:46.924–15:40:56.257 UTC, hold fisso 8 s.
Il risultato certifica soltanto `chromium-render-canary-only`.

Nella finestra sono stati registrati **35 campioni browser**, nessun campione
Node o renderer. Browser PID1866270: UID62815 nonroot, NoNewPrivs1, Seccomp2,
profilo `portfolio-qa-chromium-1243 (unconfined)`, rete `net:[4026532590]`
diversa da quella host `net:[4026531840]`. Questo prova l'attachment del browser,
non la separazione user namespace del renderer. La policy è un'eccezione
circoscritta userns, non una sandbox AppArmor completa.

Un errore di campionamento proprio: PID1866343, stadio `comm`, ENOENT.
Nessun argv grezzo/environ o dato di altri job salvato.

Diagnostica successiva di sola lettura, sul proprio processo Node nonroot
(UID1000, PID1873674): `/proc/self/comm` restituisce **`MainThread`**.
L'osservatore richiede `comm === 'node'`: è un difetto confermato della sua
classificazione, sfuggito ai test simulati. La causa precisa dell'assenza del
renderer resta invece **non determinata**: alcuni formati argv sono scartati
senza diagnostica. Non attribuire questa assenza a cache, sito o AppArmor.

**Nessuna evidence amministrativa creata; suite sito NOT_RUN.** Il gate
fail-closed è rimasto invariato. Non certificati renderer userns/Seccomp/NNP.
Nessun terzo tentativo eseguito.

## Rollback e prossimo passo

Cgroup terminato/MainPID0; rimossa soltanto la policy QA, conservata nello stage
come `policy-removed`. Baseline **116 profili ripristinata esattamente**.
Seconda SSH 17:43:51 Europe/Rome: sysctl1/1, tre servizi attivi, nessuna unit
fallita e file QA assente da `/etc/apparmor.d`. Nessun reboot o modifica SSH,
firewall, timer o backup. Artefatti conservati; copia privata di questo report
prevista in `state/report.md`, root0600.

Serve rivedere il metodo di identificazione dei processi, non reiterare alla
cieca lo stesso campionamento. Correggere Node non basta a provare il renderer.
Una nuova prova o una separazione fra QA funzionale e attestazione profonda
della sandbox richiedono una decisione esplicita: il gate approvato non cambia
automaticamente. QA05 permanente e QA06–08 live restano aperti; QA04 offsite
rimandato. Nessun push/merge/deploy o dichiarazione di pipeline Mac-spento pronta.

Unit1400/buildPASS su `cd0552a` sono risultati storici, non rieseguiti su questo
SHA. Restano aperti WebKit/footer/readiness/Worker/visual e gate umani H1–H5.

Riferimenti: [piano Task5](../superpowers/plans/2026-10-13-qa05-chromium-apparmor.md),
[prima canary](2026-10-13-qa05-apparmor-pilot.md),
[runbook](../operations/qa-chromium-apparmor.md),
[indice corrente](../roadmaps/2026-10-11-autonomous-qa-execution-index.md).
