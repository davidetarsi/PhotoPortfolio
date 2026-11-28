# P3 — collaudo Chromium reale del 19 ottobre 2026

## Esito revisionato da Codex

**Preparazione PASS; canary e gate di isolamento PASS; suite pagine FAIL;
rollback e postflight PASS. P3 completo e runner permanente restano aperti.**

Luna6 ha eseguito le operazioni; Codex ha revisionato sorgente degli operatori,
uscite e artefatti, senza duplicare test o accessi SSH. Un solo pilot effettivo,
nessun retry della canary o del sito, nessuna modifica al sito per ottenere verde.

| Identità | Valore |
| --- | --- |
| Run | `aef14a2a-7a6e-49ec-a5c7-cc8a97b2c45e` |
| Commit sorgente immutabile | `b1aa31d24885e67c634575416cb4be2003e3811e` |
| Native run UTC | 19 ottobre, 07:42:48.814–07:45:26.251 |
| Canary InvocationID | `5e5d3a89d1b0462e84018a0caaed9722` |
| Site InvocationID | `996cf9ac34ea4b0bac3c81bf826174da` |
| Runtime | Node24.21.0; Playwright1.63.0; Chromium153.0.8010.12, revisione1243 |

Davide ha autorizzato esplicitamente gli11file verso la propria VPS Netcup,
tramite alias SSH `vps`/Tailscale, nei due upload privati esatti. Il precedente
rifiuto dello strumento è stato risolto con consenso diretto, non con un trasporto
alternativo. Il consenso al pilot singolo è ora consumato.

## Risultati e limiti

- Prepare exit0 e quiet confermata. Canary exit0 e `chromium-canary.json=PASS`.
- `security-gates.json=PASS`: osservazione correlata Node/browser/renderer,
  campioni37/35/34, namespace renderer separato, Seccomp2, NoNewPrivs1,
  rete privata verificata e profilo del browser esatto; Node escluso dal profilo.
  La prova dei percorsi protetti deriva dal probe immutabile e dalla canary
  concordante con exit0, non da una lista di percorsi emessa nel JSON.
- Site exit1, `chromium-site-result.json=FAIL`, `completeCore=false`.
  Il launcher nativo termina exit2 e conserva `status=UNVERIFIED`,
  `canary=STARTED`, `site=UNVERIFIED`: questi campi aggregati non cancellano
  il PASS della canary né il FAIL esplicito del report sito.
- Rollback PASS e postflight PASS: baseline profili e servizi concordanti,
  file/profilo temporaneo assenti, PID e cgroup del run quiet. Docker,
  Tailscale e backup invariati. La registrazione della transient unit sito
  fallita è preservata; non è un processo ancora in esecuzione.
- Il profilo AppArmor concedeva user namespace al binario pinned: non è
  certificazione di confinamento AppArmor completo o audit globale del server.
- Luna ha osservato i limiti systemd durante le unità attive, ma non ne ha
  conservato un raw esportato. I cap non sono quindi certificati qui da un
  artefatto durevole indipendentemente revisionabile; niente nuova interrogazione
  di unità terminate per ricostruirli. Il launcher registra picco memoria804.1M
  e durata sito2m26.070s, non una prova autonoma di enforcement dei cap.

## Quattro errori inattesi, due aree di lavoro

1. Tre journey falliscono perché il banner **Bozza locale** intercetta il clic:
   dettaglio software→About a390px; indice Software→Fotografia a390 e1440px.
   Il trace identifica `div[aria-label="Stato della preview"]`, non un link
   assente. `scripts/projects-preview-server.js` inserisce il banner prima del
   contenuto con `position:relative;z-index:1000`. È un problema del contesto
   preview, già segnalato nella [review QX2](qx2-journeys-review.md), ora
   riconfermato su Chromium Linux pinned; non un difetto accertato del sito live.
   Passo successivo: regressione che riproduca l'ostruzione e correzione del
   layout preview senza eliminare l'avviso, forzare clic o mascherare il journey.
2. `/fotografia`,390×844, scenario `journey-photo-loading`: timeout3000ms nel
   controllo `window.scrollY === 0` dopo il journey che apre il catalogo.
   Il punto è in `scripts/qa/public-pages-browser.js`, prima di `releaseSlow()`.
   Non risultano errori JS, console, richieste o HTTP nella diagnostica.
   Non prova da solo che la pagina non carichi: bisogna distinguere ripristino
   scroll, focus/hash e sincronizzazione della fixture lenta. Causa finale
   UNKNOWN; nessun aumento arbitrario del timeout né fix dichiarato.

Il controllo negativo intenzionale (`journey-negative-target`) produce il FAIL
atteso e `passes=true`: **non** è un quinto difetto. Axe riporta0violazioni,
ma non certifica accessibilità generale né corregge i clic bloccati.
Sono registrate19osservazioni pagina con HTTP200: non sono19test PASS.
Viewport390×844 e1440×900, dati sintetici, loopback e font esterni intercettati;
nessuna prova di form, notifiche, dati live o navigazione Internet reale.

## Evidenze e integrità

VPS, directory privata consultabile tramite Tailscale:
`/var/tmp/qa05-p3-upload.a0dec920/evidence`.
Copia locale privata: `/private/tmp/qa-p3-evidence-20261019-pilot-aef14a2a`.
Manifest più22artefatti, set e dimensioni verificati da Luna; Codex ha
ricontrollato tutti22SHA256 con esitoOK. JSON, log, screenshot canary e
Fotografia390/1440 inclusi. Il report fa riferimento anche a
`journey-photo-loading-390x844-failure.png`, fuori dall'allowlist esportata:
non scaricato né visionato; non se ne deduce assenza sulla VPS.

| File | SHA256 |
| --- | --- |
| `artifact-manifest.json` | `55fa31194a67822023c3122d423ad2fedb2ce581b9b2ef00f2b8598d430fee4d` |
| `chromium-site-report.json` | `4956a91a878a3fb8048bd025bcac3252cf57939f08c7272beb890818089a30f5` |
| `security-gates.json` | `8aa4f0f7fba22cc9e8f6e7fd279146ba11dac333c6d0f3f88e1b9a6e4a394c24` |
| `postflight.json` | `2daf2f441edf664529c479f5ba8d780e55494280e474561b6bdae8af9f4fcbd3` |

## Decisioni operative e seguito

Due eccezioni locali documentate prima della run: archivio ricreato dallo
stesso commit escludendo solo `.claude/` e `.claude/launch.json` (originale
conservato,887entry contro889, nessun contenuto comune cambiato); correzione
dell'argomento GID mancante nel bootstrap dopo prova read-only di zero scritture.
Rischi: un'esclusione errata avrebbe alterato copertura; un bootstrap già parziale
avrebbe lasciato file. Confronto degli archivi e scritture esclusive fail-closed
sono rimasti obbligatori, non bypassati.

Nessuna installazione permanente, modifica OS globale, cleanup, push o deploy.
Nessun test resta in background. JSON e screenshot sono nella evidence privata
VPS; questo Markdown finale è per ora solo locale/versionato. Il controllo dello
strumento ha respinto prima del lancio la sua copia, perché è un nuovo file non
incluso negli11esplicitamente autorizzati. Nessun workaround o retry. Manca il
consenso al solo trasferimento di questo report in
`/var/tmp/qa05-p3-upload.a0dec920/evidence/2026-10-19-qa-runner-p3-chromium-pilot.md`,
con creazione esclusiva privata e hash di rilettura, senza cambiare il manifest.

Prossimi passi distinti: correggere/ricollaudare il contesto preview e diagnosticare
il controllo scroll; chiudere QA04 offsite/ripristino e il packet d'installazione
P2 prima dell'attivazione permanente; completare i moduli P3 mancanti, poi P4
disconnessione. Nuova applicazione del profilo/canary richiede nuova autorizzazione,
non il riuso di questa. WebKit, core completo, footer/readiness come suite autonome,
Worker, visual/golden e QX completi non sono certificati da questo pilot.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging.
