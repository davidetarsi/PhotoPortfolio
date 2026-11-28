# QA05 — collaudo Linux dopo correzione fixture

**Goal:** verificare unit/build su Linux dopo il fix delle tre fixture.
**Architecture:** stesso pilot temporaneo revisionato, nuova identità e snapshot;
nessun cambiamento ai builder o alla sandbox. Una preparazione e un run nuovi,
non un retry automatico del candidato precedente.
**Spec:** [QA VPS](../specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../../qa/2026-10-11-autonomous-qa-contracts.md).
**Prerequisiti:** [primo pilot](../../qa/2026-10-16-qa05-current-unit-build-pilot.md)
e [correzione fixture](2026-10-16-qa-linux-temp-fixtures.md) revisionati.

## Global Constraints

- Candidato unico `2f6432a357b026479a55d2f7f7ffbc560742e845`.
  Cambiamenti di codice dal precedente candidato: solo tre file test, verificati
  localmente 24/24. Documenti successivi non cambiano i byte del candidato.
- Un solo Luna 6 per questo piano, review Codex prima di comandi mutanti e finale.
  Operazioni anche SSH delegate a Luna. Nessun subagente ulteriore o push.
- Riutilizzare i vincoli del [pilot originale](2026-10-16-qa05-current-unit-build-pilot.md):
  runtime Node esistente/hash verificato, CPU200%, RAM2G/3G, Tasks256,
  RuntimeMax20min/stop10s, DynamicUser/RootDirectory, rete solo npm prepare,
  run PrivateNetwork, nessuna credenziale. Nessun nuovo browser/runtime, policy,
  AppArmor, OS package, utente, servizio/timer permanente, reboot, R2 o AI.
- Archivio solo Git del candidato, senza configurazioni personali, symlink,
  submodule, file speciali o traversal; esempio Wrangler sintetico. Stage e state
  nuovi esclusivi, mai modificare o cancellare il primo pilot.
- La precedente unit failed/transient è nota: può restare senza reset se inattiva,
  PID0 e cgroup assente. Il gate è nessun job QA **attivo**, non lista failed vuota.
  Altri nuovi servizi falliti o risorse insufficienti richiedono stop/diagnosi.
- Nessuna assertion/skip/timeout/manifest modificata per passare. Nuovo errore:
  stop e report, nessun ulteriore run automatico o fix remoto.
- Il report prepare va letto dalla StateDirectory propria sotto `/var/lib/private`,
  non dallo stage. Report suite e proprietà unit restano distinti; core non PASS
  finché mancano le quattro suite browser/footer/readiness.

## Review Focus

1. Diff operatore limitato al candidato; comportamento admin identico al revisionato.
2. UUID/stage/hash nuovi, confronto con builder del candidato prima del privilegio.
3. Nessun riuso dello stato o modifica di unit storiche; postflight esatto per UUID.
4. Green solo dal JSON reale, skip corrispondenti all'allowlist; esiti mancanti espliciti.

### Task 1 — Preparare il nuovo pacchetto locale

- Leggere vincoli di questo piano e usare come riferimento revisionato gli script
  del workspace SDD `2026-10-16-qa05-current-unit-build-pilot` (admin SHA256
  `e97626758b17ccaf673ed5ee281175b2e6b0374e2073600567b4b4ede2b30ec6`).
- Creare nel proprio workspace i soli script/manifest/archivio/packet necessari.
  Conservare codice admin invariato salvo candidato; adattare packager e check al
  nuovo candidato. Non modificare gli operatori storici né introdurre nuove funzioni.
- Generare UUID/stage nuovi e archivio del nuovo commit. Confrontare runner/sandbox/
  import del builder con Git; sintassi, check mirato, hash e diff rispetto al pacchetto
  revisionato. Precedenti difetti import/postflight/LoadState già corretti: preservarli.
- Report Task1 con hash, identità, diff e test. Fermarsi prima di qualsiasi SSH
  mutante/trasferimento/npm per review Codex. Nessun commit autonomo.

### Task 2 — Una prova remota e raccolta evidenze

- Dopo review dei byte: preflight essenziale fresco e seconda SSH, servizi/risorse,
  nessun QA attivo. La vecchia failed/transient può rimanere quieta.
- Trasferire cinque soli artefatti, verificare hash prima e dopo sealing root-owned.
  Stesso operatore e runtime; prepare una volta, marker PASS SHA/runId nel proprio
  STATE. Solo allora run una volta; niente retry anche se FAIL/BLOCKED.
- Recuperare solo JSON allowlistati (pilot prepare/run, manifest, unit, launcher)
  nella propria evidence privata con hash locale=remoto. Verificare conteggi, skip,
  exit/timeouts/isolation e proprietà disponibili, senza copiare segreti/log raw.
- Postflight seconda SSH: servizi invariati, nessun proprio PID/cgroup attivo, nessuna
  nuova unit permanente. Conservare file/state e unit transient, nessun cleanup.
- Riepilogo autosufficiente `docs/qa/2026-10-16-qa05-portable-unit-build-pilot.md`,
  report Task2 nel proprio SDD. Distinguere primo FAIL e nuova prova; browser, Worker,
  visual, disconnessione e backup non provati. Nessun commit/push autonomo.

**Completion:** esiti Linux attribuiti al nuovo candidato, con review ed evidenze;
non equivale a runner permanente pronto né pubblicazione sito.
