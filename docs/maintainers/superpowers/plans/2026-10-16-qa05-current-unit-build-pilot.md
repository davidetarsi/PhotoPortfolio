# QA05 — unit e build aggiornati su VPS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Un unico Luna 6 prepara ed esegue; Codex revisiona prima dell’esecuzione reale. Niente reviewer/implementatori aggiuntivi.

**Goal:** eseguire una volta unit test e build attuali su Linux senza aspettare R2, preservando l’isolamento e gli esiti mancanti.
**Architecture:** riuso esatto di QA05 Task0 `buildPilotArgv`/`preparePilot`/`runPilot`, nuova snapshot da Git e nuovi stage/state; pacchetto amministrativo effimero revisionato prima del trasferimento. Nessun runner permanente in questo passo.
**Tech Stack:** Node 24.21.0 già installato, systemd transitorio, lock npm del commit, Vitest e Vite esistenti.
**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md), [contratti](../../qa/2026-10-11-autonomous-qa-contracts.md), [QA05 Task0](2026-10-11-qa05-vps-isolated-runner.md), [preflight corrente](../../qa/2026-10-16-vps-activation-preflight.md).

## Global Constraints

- Candidato immutabile: `93a05af49cc8281149b99553c0e144fd2e44a706`; commit documentali successivi non cambiano i byte del codice provato.
- Nuova autorizzazione del 16 ottobre: avanzamento dei test aggiornati sulla VPS. L’eccezione temporanea prima di offsite rimane circoscritta a QA05 Task0. Actor operativo Luna, non Codex; questo aggiorna le vecchie indicazioni che assegnavano i comandi remoti al coordinatore.
- Esclusivamente prepare e run del pilot unit/build. Vietati browser, canary, AppArmor/sysctl/firewall, apt/install OS, utenti/servizi/timer permanenti, reboot, R2, AI, push/deploy o contatti reali.
- Usare runtime dedicato root-owned già verificato, Node SHA256 `7fde7b8afa198da66257f42ee2001d874c7355631e6d1579a5fb5ef1f246df4c`. Nessun download o sostituzione del runtime.
- Rete solo preparazione npm da lock con `--ignore-scripts --no-audit --no-fund`; configurazioni npm e ambiente nuovi/minimizzati. Test senza rete esterna in RootDirectory e DynamicUser, nessuna credenziale.
- Cap esistenti confermati per questa slice seriale: CPUQuota200%, MemoryHigh2G/Max3G, TasksMax256, RuntimeMax20min per unit, stop10s, nessun concorrente. Preflight5,85GB disponibili; se manca margine o ci sono altri job pesanti, rinviare senza fermarli. Non aumentare cap implicitamente.
- Nessuna modifica a codice prodotto, test, allowlist skip o manifest per ottenere verde. Core completo richiede ancora sei suite; browser/footer/readiness restano BLOCKED, extended non attestato.
- Stage/state nuovi: `/var/tmp/portfolio-qa-pilot.<8 alfanumerici>` e `/var/lib/portfolio-qa-pilot-<UUID>`; nessun riuso/cancellazione di stage storici. Risolvere e convalidare target esatti prima di scrivere.
- Root-owned input/runtime readonly, output privati; nessun contenuto backup/credential/auth/env personali copiato o letto. Preservare SSH/Tailscale, servizi e recovery VNC già confermata dall’utente.

## Review Focus

1. Source/packet SHA diversi: nessuna esecuzione, non usare HEAD documentale per etichettare sorgenti diversi.
2. Link, file speciali, configurazioni personali o nomi traversal nell’archivio: rifiuto prima dell’estrazione.
3. Directory/packet già esistenti o sostituiti: fail-closed; niente overwrite, reset o cleanup dei parent.
4. Mancanza/fallimento di suite o JSON unit: conservare FAIL/BLOCKED/UNVERIFIED reali, mai PASS dal solo exit0.
5. Disconnessione/timeout: stop del solo cgroup creato, report privati preservati e postflight; niente kill generico.

### Task 1 — Pacchetto amministrativo locale per la slice

**Files:** nuovi script/packet/manifest esclusivamente nel workspace SDD ignorato di questo piano; non modificare gli operatori storici. Il report finale versionato sarà `docs/qa/2026-10-16-qa05-current-unit-build-pilot.md`.
**Interfaces:** consumare `buildPilotArgv({mode:'prepare'|'run',runId,sha,stageRoot})` senza reimplementare i parametri. Usare solo `ops/qa/pilot/runner.js` del candidato e il suo reporting QA01.

- [ ] Leggere questo task e i vincoli, QA05 Task0, `ops/qa/pilot/{sandbox,runner}.js`, l’ultimo preflight e i piccoli operatori storici pertinenti. Non ripetere tutto l’audit o i piani già chiusi.
- [ ] Generare localmente un UUID nuovo. Da `git ls-tree` del candidato rifiutare symlink/submodule/file speciali; creare archivio del solo commit escludendo `.git`, cartelle agenti/credential, `.env` reali, `.dev.vars`, `.npmrc`, Wrangler personale. Consentire solo esempi sintetici previsti dal preparatore. Verificare elenco dell’archivio, paths, hash trasporto e binding del manifest al candidato. Nessuna lettura della configurazione personale per riempire placeholder.
- [ ] Preparare un operatore amministrativo locale breve, senza eseguirlo: crea stage esclusivo soltanto dopo verifica dei target, trasporta e verifica i byte, sigilla input/packet root-owned, usa builder per due sole modalità. Shell vietata nell’esecuzione dei packet; non accettare comandi/path/uid/env dal job. Il job gira non-root, input/runtime readonly; generare Wrangler sintetico con `preparePilot`, non sul Mac da dati personali.
- [ ] Riutilizzare il modello di sealing e confronto byte con builder revisionato; non copiare UUID/SHA/path/digest degli operatori del vecchio run. Prevedere log0600, stato0700, `.wx`/no-overwrite, identità esatta run/SHA/unit, timeout bounded e nessuna cancellazione automatica. Source immutabile; preparazione nella propria state come previsto dal runner.
- [ ] Verifica locale: sintassi dei soli script nuovi e confronto puro argv col builder; esercitare rifiuto di candidato errato/packet mutato/archivio vietato e target non nuovo dove aggiunta logica. Se riusati senza modifica helper testati, documentare quali; niente suite generale locale o inferenze remote.
- [ ] Consegnare script completi, hash/manifest, comandi previsti, rischi e rollback nel `task-1-report.md`. Fermarsi per review Codex prima di SSH mutante, trasferimento o installazione npm.

### Task 2 — Una preparazione e un run unit/build reali

**Files:** report privati nello stage/state appena creati; riepilogo `docs/qa/2026-10-16-qa05-current-unit-build-pilot.md`. Nessun file dei vecchi clone VPS.
**Interfaces:** packet approvati dal Task1, runtime pinned e report `pilot-prepare.json`, `pilot-run.json`/manifest QA01 del runner esistente. Il coordinatore conserva i packet di identica provenienza al programma eseguito.

- [ ] Solo dopo review: preflight fresco essenziale e seconda sessione SSH per reachability/servizi, nessuna unit QA concorrente. Se risorse o identità divergono, stop e report senza tentativi ripetuti.
- [ ] Creare target nuovi, verificare trasporto/owner/mode/digest e argv, applicare soltanto prepare transitorio e poi run transitorio. Preparazione npm senza script e senza configurazioni credenziali; niente runtime/browser/OS download extra.
- [ ] Confrontare manifest reale e JSON unit/build: conteggi osservati, skip esatti già approvati dal candidato, SHA/runID, exit status, timeout ed esito globale parziale. Non anticipare i1694PASS locali come risultato VPS; nessun PASS del core con le quattro suite mancanti.
- [ ] Salvare metadati systemd delle proprie unit e, quando osservabili, cap/picchi reali; dati non raccolti null/UNVERIFIED, non copie delle soglie come misure. Verificare uid non-root, PrivateNetwork e probe dei percorsi protetti previsti dal runner. Rete esterna non si testa con servizi di produzione.
- [ ] Postflight in seconda sessione: servizi e accesso invariati, nessun PID/cgroup proprio ancora attivo, nessuna nuova policy/unit permanente. Non cancellare stage/state o output storici. Su errore conservare diagnosi privata e fermarsi; non modificare assertion o aggirare isolamento.
- [ ] Recuperare soltanto report/evidenze allowlistate non segrete, controllare gli hash e redigere riepilogo per unit/build; QX4/QX5 esclusi perché lo snapshot non ha `.git`, Chromium/WebKit/Worker/visual e disconnessione ancora non provati. Diff-check e handoff a Codex, nessun commit/push autonomo.

**Completion:** nuova prova Linux attribuita al candidato per sole unit/build, con limiti e postflight, non runner permanente né core completo. Browser e backup hanno un piano/review successivi; R2 non ritarda questa prova temporanea.
