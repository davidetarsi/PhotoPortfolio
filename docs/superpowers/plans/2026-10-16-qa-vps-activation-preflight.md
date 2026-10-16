# QA VPS — ripresa operativa e preflight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Un solo Luna 6 esegue le operazioni; Codex pianifica e revisiona. Nessun agente aggiuntivo.

**Goal:** acquisire uno stato VPS aggiornato senza mutazioni, prima di collaudare il codice QX e attivare la pipeline deterministica.
**Architecture:** riuso del worktree personale e dei piani QA04/05/08 esistenti. Il primo task è esclusivamente read-only; source transfer, policy e provisioning hanno un gate distinto dopo review.
**Tech Stack:** SSH/Tailscale esistenti, metadati Linux/systemd, runtime dedicati già installati; nessuna nuova dipendenza.
**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md), [contratti QA](../../qa/2026-10-11-autonomous-qa-contracts.md), [indice operativo](../../roadmaps/2026-10-11-autonomous-qa-execution-index.md).

## Global Constraints

- Davide autorizza il 16 ottobre la ripresa: collaudo aggiornato VPS, backup/restore, runner permanente e disconnessione. Operazioni a Luna, pensiero/review a Codex.
- Questo task autorizza soltanto letture remote; non applica tutte le fasi successive in un unico comando.
- Il pilot temporaneo può precedere l’offsite; provisioning permanente e unattended rimangono vincolati alla readiness QA04.
- Esclusivamente alias `vps` su Tailscale, SSH `davide`, BatchMode e StrictHostKeyChecking; niente root SSH, password, modifica known_hosts o rete pubblica.
- Nessuna installazione, reboot, modifica servizi/utenti/AppArmor/firewall/sysctl, copia remota, timer, push o deploy durante questo preflight.
- Non leggere credenziali, archivi, messaggi, foto, env, auth o log privati. Per i file di credenziali sono consentiti solo esistenza/owner/permessi. Mai valori in report o chat.
- Non modificare i clone VPS già esistenti. Niente cleanup, reset, stash, kill di job altrui o baseline riportata forzatamente al numero storico di profili AppArmor.
- Preservare tutti i gate umani; AI remota disattivata nella prima attivazione deterministica.

## Review Focus

1. VPS/host key/utente differenti: stop, nessun fallback di connessione.
2. Risorse occupate o altri job attivi: segnalare e rinviare, mai liberare risorse fermando lavoro.
3. Vecchio report PASS: non prova che HEAD aggiornato, browser o controller permanente siano installati.
4. Credenziali/file presenti: non prova che export, budget e ripristino funzionino.
5. Profilo/security baseline modificati da altri: registrare il presente, non ripristinare lo snapshot storico.

### Task 1 — Stato remoto read-only e proposta di collaudo

**Files:** Create `docs/qa/2026-10-16-vps-activation-preflight.md`; report dettagliato nel workspace SDD di questo piano. Nessun file di codice modificato.
**Inputs:** HEAD locale iniziale `93a05af`, worktree `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`; guida `/Users/davide/Desktop/Personal/Progetti/VPS/CONNESSIONE-VPS-DA-CODEX.md`; documenti VPS pertinenti indicati dalla guida; ultimo [pilot](../../qa/2026-10-15-qa05-cdp-native-pilot.md).
**Output:** report con orario UTC, fatti/prove/limiti, prerequisiti e piano esatto del successivo run, senza eseguirlo.

- [ ] Leggere prima guida e istruzioni pertinenti, verificare worktree/HEAD, individuare i soli moduli e runtime necessari. Non rileggere la chat o tutti i report storici.
- [ ] Verificare risoluzione dell’alias e connessione breve senza toccare la configurazione:

```sh
ssh -G vps
ssh -T -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes vps 'hostname; id -un; date -u; uptime'
```

  Della configurazione SSH mostrare soltanto host/utente/porta/identityfile; mai l’intero output. Destinazione attesa dalla guida: `vps-agent`, utente `davide`. In sandbox richiedere escalation per il solo comando necessario. Su errore conservare categoria redatta, non sopprimere l’errore né riprovare con altri accessi.
- [ ] Raccogliere RAM disponibile, load, filesystem root/stage, servizi essenziali, unit fallite e job QA già attivi. I comandi sono osservativi (`free`, `df`, `systemctl is-active/list-units`, metadati `stat`). Niente output di process args o ambiente; eventuale pressione CPU/memoria resta un limite, non va risolta in questo task.
- [ ] Verificare tramite metadati runtime Node/Restic/controller backup e directory QA documentate; versioni/hash solo di binari e manifest non segreti già autorizzati. Confrontare i requisiti dei moduli `ops/qa/pilot` e dei piani QA04/05/08 con ciò che esiste, senza riapplicare installazioni.
- [ ] Solo esistenza/owner/permessi per la configurazione protetta offsite. Per il backup locale solo freschezza/dimensione dell’archivio selezionabile, non contenuto o estrazione. Non interrogare R2 o autenticare servizi in questo task.
- [ ] Fotografare stato AppArmor/userns e profili QA tramite conteggi/nomi e metadati non segreti; nessuna canary o caricamento policy. Verificare da una seconda sessione indipendente la raggiungibilità e i servizi essenziali.
- [ ] Scrivere una tabella per ogni fase: collaudo transitorio aggiornato, primo export/restore offsite, implementazione/provisioning runner, disconnessione/lettura report. Separare codice mancante, prerequisiti verificati, decisioni e dati che richiedono Davide. VNC già confermata nel registro: non riaprire quella scelta, ma non dichiarare un nuovo test GUI.
- [ ] Proporre il prossimo collaudo con SHA preciso, suite e cap, percorsi nuovi da risolvere prima dell’uso, prerequisiti, mutazioni previste e rollback circoscritto. Specificare se servono nuove policy, browser o pacchetti OS: non eseguirli implicitamente. Non inventare supporto Git nella snapshot del vecchio pilot: QX4/QX5 richiedono HEAD verificabile e vanno pianificati a parte se la copia è priva di `.git`.
- [ ] Validare link/Markdown e `git diff --check`, consegnare report e fermarsi per review Codex. Nessuna suite locale generale o browser reale per un task solo documentale; nessun commit o push dell’implementatore.

**Completion:** stato attuale e prossimo passo verificabili, non attivazione della pipeline. Le fasi successive riusano [QA05](2026-10-11-qa05-vps-isolated-runner.md), [QA04](2026-10-11-qa04-operational-readiness.md), [QA08](2026-10-11-qa08-unattended-acceptance.md); nessuna di esse diventa PASS da questo preflight.
