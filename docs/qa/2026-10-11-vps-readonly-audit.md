# Audit VPS per QA autonoma — 11 ottobre 2026

Autore: Codex. Primo accesso verificato alle 13:18 UTC (15:18 CEST); sonde successive
nella stessa sessione di audit. Host `vps-agent`, accesso SSH `vps` tramite Tailscale
come `davide`, controllo host key rigoroso e nessun prompt interattivo.

**Esito: candidata adatta a un pilot seriale, con gate operativi aperti.**
Non è un penetration test, un benchmark sotto carico, una certificazione di
sicurezza o un collaudo della pipeline, che non è stata installata.

## Perimetro e metodo

Autorizzati: lettura di risorse, stato servizi, firewall, configurazione SSH effettiva,
permessi, metadati backup, versioni note, stato Git e sonde di raggiungibilità.
Nessuna modifica a utenti, rete, pacchetti, servizi, repository remoti o Cloudflare;
nessun restart/reboot/login agente, fetch/push, form o notifica reale.

Non letti secret, `.env`, chiavi private, credenziali/sessioni, environment dei
processi o transcript. Ispezione Docker limitata a campi selezionati: non stampato
l'oggetto completo che contiene variabili d'ambiente. Nessun archivio estratto.

Comandi principali: `free -m`, `df -hT /`, `df -i /`, `nproc`, `uptime`, `vmstat 1 3`,
`systemctl show/list-units/--failed`, `docker stats --no-stream`, `ss -lntup`,
`ufw status verbose`, `iptables/ip6tables -S`, `sshd -T/-t`, `stat`, `sudo -l -U`,
test dei permessi come utenti isolati, `gzip -t`, `tar -tzf`, `sha256sum`, versioni
Node/npm e `git --no-optional-locks` per branch/SHA/stato. Query apt solo sulla cache,
senza aggiornare indici. Sonde TCP dal Mac limitate alle porte già documentate della
sola VPS, timeout 3 secondi e nessun tentativo di login pubblico.

## Risorse e salute osservate

| Controllo | Evidenza live | Lettura corretta |
| --- | --- | --- |
| Sistema | Ubuntu 24.04.5 LTS, x86_64; kernel 6.8.0-139-generic | Ambiente compatibile in linea di principio; browser non collaudati |
| CPU | 4 vCPU; load 0.94 / 0.59 / 0.49 | Margine nella finestra osservata, non capacità garantita sotto build |
| RAM | 7.755 GiB totali; circa 3.94 GiB disponibili | Un pilot seriale è plausibile; limitare e misurare il job |
| Swap | 4 GiB, circa 413 MiB usati; nessuno swap-in/out nei due campioni di intervallo | Uso pregresso, non prova di pressione attuale o assenza futura di OOM |
| Disco | Root ext4 157 GiB, 118 GiB disponibili; occupazione 22%, inode 7% | Ampio spazio nello snapshot |
| Servizi | Tailscale/Docker attivi e abilitati; nessuna unità fallita | Stato osservato, non prova end-to-end di ogni applicazione |
| Container | 11 in esecuzione, tutti riportano healthy | Healthcheck verdi; non sostituiscono prove UI/workflow |
| Altri carichi | 6 unità Claude attive; processo Dart circa 1.13 GiB RSS | La macchina è condivisa; evitare build concorrenti |
| Log kernel | Zero righe corrispondenti a OOM/I/O/ext4 error nella query degli ultimi 7 giorni | Solo log disponibili e pattern cercati; non audit completo dei log |

Le sonde non avviano suite, browser, compilazioni o modelli. I numeri non sono
un'impronta di consumo della futura pipeline.

## Accessi, rete e isolamento

- Tailscale online, health senza avvisi; Serve restituisce `{}`.
- UFW attivo: incoming/routed deny; eccezioni Tailscale e SSH dai container interne.
- `DOCKER-USER` IPv4/IPv6: ritorni established/VPN/loopback, DROP da `eth0`, RETURN
  finale; il salto alla chain è presente in entrambe le catene FORWARD. `eth0` è
  l'interfaccia pubblica osservata.
- SSH: password e keyboard-interactive disabilitati, chiavi abilitate, sintassi PASS.
  `PermitRootLogin without-password` corrisponde alla scelta documentata per Coolify;
  restrizioni delle singole chiavi root e rifiuto root end-to-end non riverificati.
- Sette sonde TCP IPv4 dal Mac (22, 80, 443, 6001, 6002, 8000, 8080): tutte TIMEOUT
  a 3 secondi. Conferma di non raggiungibilità da questa rete/istante, non prova
  globale per ogni origine, porta o protocollo. UDP non sondato.
- IPv6 esterno: tutte le sonde danno errore di raggiungibilità client (errno 65);
  risultato NON CONCLUSIVO, non PASS del firewall. Regole IPv6 verificate internamente.
- `claude` e `claudectl` non hanno accesso al socket Docker o ai backup; `claude` non
  ha sudo. `claudectl` ha solo i due wrapper verso `claude`, non privilegi root.
- Workspace scrivibile da `claude`, non accessibile a `claudectl`; artefatti scrivibili
  da `claude` e solo leggibili da `claudectl`; managed settings root-owned e non
  scrivibili da entrambi. Sono test di accessibilità/metadati, non tentativi di mutare.
- Gli agenti dei due portfolio girano con `NoNewPrivileges=no`, `ProtectSystem=no`,
  `ProtectHome=no`, nessun limite RAM/CPU esplicito. L'isolamento Unix esiste, ma più
  progetti condividono lo stesso utente `claude`: non c'è separazione per progetto.
- I container hanno limiti RAM/CPU espliciti pari a zero (nessun cap Docker osservato).
  Sentinel, proxy e Beszel agent montano il socket Docker; Sentinel ha mount RW.
  Un mount RO del socket non dimostra da solo una policy API read-only. Questi servizi
  hanno responsabilità amministrative/monitoraggio: non copiarne i privilegi nel QA.

La UI Coolify locale su 8000 risponde HTTP 302. La sonda generica della 8080 termina
con reset della connessione (curl 56): annotato, non diagnosticato come guasto del
proxy. Non sono state provate le route Host-specifiche o le UI autenticate di n8n,
Kuma/Beszel. Nessun accesso alla console Netcup VNC; recovery umano resta UNVERIFIED.

## Backup e aggiornamenti

- `vps-backup.timer` attivo/abilitato; ultimo job 11 ottobre circa 04:33 CEST,
  `Result=success`, exit 0. Sette archivi giornalieri dal 5 all'11 ottobre.
- Ultimo archivio: `vps-backup-20261011-043328.tar.gz`, 1,831,865 byte, root-only.
  `gzip -t` e lettura tar PASS; 14 voci, sezioni config/volumi/coolify/inventario.
  SHA-256: `ba0be04959d4f2d16b7934ab85efb074230b5e00fefde021042653b557f5f278`.
- Non verificati dump SQL interni, integrità SQLite o restore. Nessun archivio aperto
  per leggere configurazioni o credenziali; le prove sopra non dimostrano recupero.
- Nella cartella nota sul Mac `~/Backups/vps` sono presenti archivi del 20 e del
  29 settembre; quello più recente è quindi circa 12 giorni precedente all'audit.
  Non è provata l'assenza di copie in altre destinazioni. Il documento backup esclude
  repository e lavoro non committato; tale policy va rivista per patch non consegnate.
- `/var/run/reboot-required` presente: elenca kernel 6.8.0-142 e 6.8.0-146/linux-base,
  mentre è in esecuzione 6.8.0-139. Riavvio da pianificare con recovery e verifica post-boot.
- Cache apt: 33 aggiornamenti proposti, inclusi Docker/containerd, Tailscale e AppArmor.
  Indici principali aggiornati l'11 ottobre. Non è una scansione CVE: zero etichette
  `security` nella lista non certifica zero vulnerabilità. `dpkg --audit` senza rilievi.

Non eseguiti update/upgrade o backup manuale (il backup arresta brevemente container).

## Runtime e codice da collaudare

Node 24.21.0/npm 11.19 esistono per `claude` sotto `/home/claude/node`; Node non è
installato in `/usr/bin`. Non dedurre assenza dal PATH di `davide`. Il runtime nella
home di `claude` non è una base indipendente per un nuovo utente QA isolato.

Nessun Codex rilevato nelle quattro posizioni note controllate (`/usr/bin`,
`/usr/local/bin`, `/home/claude/.local/bin`, `/home/claude/node/bin`); non è stata fatta
una ricerca esaustiva nel filesystem. Nessuna cache browser nel percorso Playwright
standard di `claude`, nessun pacchetto Playwright nei due repo. Non significa che
ogni browser Linux sia assente; Chromium/WebKit richiesti non sono qui verificati.

| Checkout | SHA e branch osservati | Stato |
| --- | --- | --- |
| Personale locale, worktree `personal-autonomous-prep` | `fde44c7`, `codex/personal-autonomous-prep-2026-10-05` | Pulito prima di questo documento; nessun remote ref locale contiene HEAD, nessun fetch per confermare GitHub |
| VPS `photoportfolio` | `54934e23317a1b75b057ffc6c9bfd0bc4d4b7142`, `analisi-template-distribuibile` | Pulito; Vite/Vitest/Wrangler/Playwright non installati nel checkout |
| VPS `PhotoPortfolioTemplate` | `de6b8e82419fef61a9ec6da2d44e7906d93a4be3`, `codex/dashboard-react-4-3-continuation-2026-09-29` | Una voce non committata; Wrangler 4.107.0, Vite 8.1.3, Vitest 4.1.10 |

Nessuno di questi checkout remoti è stato cambiato. Non usare la copia personale
vecchia per affermare che il codice attuale è stato testato sulla VPS.

## Rilievi e prossimo passo

| ID | Priorità operativa | Azione proposta | Owner/gate |
| --- | --- | --- | --- |
| VQA-01 | Prima di affidarsi all'unattended | Backup off-machine recente e indipendente dal Mac, recovery VNC; restore drill separato | Codex prepara opzioni; Davide autorizza destinazione/policy e conferma recovery |
| VQA-02 | Manutenzione prima del pilot continuativo | Valutare aggiornamenti e concordare reboot; verifiche post-boot di accesso, firewall, servizi e backup | Interventi live da autorizzare, nessun upgrade/reboot ora |
| VQA-03 | Prerequisito del runner | Utente/job dedicato, limiti e separazione dagli altri repo; non riusare privilegi o sessioni interattive Claude | Piano da approvare |
| VQA-04 | Prerequisito del test | Rendere disponibile uno SHA autorizzato in checkout nuovo; installare runtime/browser fissati | Push/bundle e installazioni da autorizzare |
| VQA-05 | Prima dell'agente | Decidere auth, quota/budget e controlli delle mutazioni Git | Davide decide, Codex verifica dopo autorizzazione |
| VQA-06 | Verifica da completare | Sonde esterne IPv6 e recovery reale; eventuali prove UI interne | Non bloccano la specifica; nessun PASS per supposizione |

Rilievi di preparazione, non criticità CVE assegnate senza evidenza. L'audit non
dimostra compromissioni, ma neppure ne certifica l'assenza. Non sono stati riprodotti
carichi QA né validati i limiti proposti.

La [specifica e roadmap QA sulla VPS](../superpowers/specs/2026-10-11-vps-autonomous-qa-design.md)
definisce il seguito. L'ordine è approvazione specifica -> piani esecutivi ->
autorizzazione infrastruttura -> runner/test -> agente opzionale -> pilot unattended.

Fonti operative locali lette: `CONNESSIONE-VPS-DA-CODEX.md`, roadmap VPS aggiornata,
F0, sezioni pertinenti F1–F4, `f-backup-e-ripristino.md` e preflight 21 settembre.
I fatti live sopra prevalgono sugli snapshot storici. H1–H5/C1–C5 del sito restano
aperti; questo audit non autorizza o accetta staging, migrazioni o pubblicazione.
