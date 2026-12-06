# VPS QA — aggiornamento read-only del 12 ottobre 2026

Codex, rilevazione SSH alle 09:13:07 UTC (11:13:07 Europe/Rome). Alias `vps`
su Tailscale, utente `davide`, BatchMode e StrictHostKeyChecking attivi.
Nessuna mutazione remota, lettura credenziali, installazione o riavvio.

| Controllo | Risultato osservato |
| --- | --- |
| Accesso | Host vps-agent; utente davide |
| Kernel | 6.8.0-139-generic; reboot-required presente |
| RAM | 7941 MiB totali, 5067 MiB disponibili; non benchmark sotto carico QA |
| Swap | 1518 MiB usati su 4095; non diagnosticato swap attivo/OOM |
| Disco root | 157 GiB totali, 114 disponibili, 25% usato |
| Servizi | tailscaled, docker e vps-backup.timer active |
| Ultimo job backup | Result=success, ExecMainStatus=0; non prova di restore |
| Ultimo archivio locale | vps-backup-20261012-043128.tar.gz, 1845017 byte, root:root 0600 |
| Retention locale | Sette archivi giornalieri dal 6 al 12 ottobre |
| Restic | Non presente nel PATH amministrativo; non ricerca esaustiva nel filesystem |

Non estratti archivi né letti dati di backup. Hash/gzip/restore dell'archivio di
oggi non riprovati in questo aggiornamento; prove del giorno precedente non
attribuite al nuovo file. Backup off-machine e cifratura rimangono da realizzare.
Il terminale della console Netcup è accessibile secondo conferma di Davide;
nessuna prova di guasto/recovery o restore completo eseguita da Codex.

Controllo separato GitHub read-only: `git ls-remote --heads origin
refs/heads/codex/personal-autonomous-prep-2026-10-05` exit 0 senza ref corrispondente.
Il branch concordato non risulta pubblicato in questa rilevazione; nessun push.

QA04 locale/mock può procedere. Applicazione remota, installazioni, provisioning
e riavvio restano vincolati ai gate dell'[indice](../roadmaps/2026-10-11-autonomous-qa-execution-index.md).
Nessuna certificazione di isolamento Linux, sicurezza live o unattended.
