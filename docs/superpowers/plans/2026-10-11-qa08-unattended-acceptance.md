# QA08 — Collaudo unattended e handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dimostrare che job, risultati e recupero funzionano senza il Mac, senza
confondere accettazione della pipeline e accettazione del sito.

**Architecture:** Acceptance runner con scenari controllati, recovery di run interrotti
e consultazione protetta. Modalità deterministic accettabile dopo QA05, modalità
agentic aggiunge QA06/07 solo se autorizzati. Nessuna schedulazione/notifica implicita.

**Tech Stack:** Node/Vitest, systemd, Tailscale/SSH, report QA01, Git/bundle QA07.

**Spec:** [VPS QA](../specs/2026-10-11-vps-autonomous-qa-design.md),
[contratti](../../qa/2026-10-11-autonomous-qa-contracts.md). Dipende da QA05 per live,
QA06/07 opzionali. I test locali mock dipendono da QA01.

## Global Constraints

- Il servizio sulla VPS deve continuare senza una sessione SSH o un'app aperta sul Mac.
- Nessun merge, deploy, invio form reale o accesso ai dati di produzione implicito.
- Non è necessario spegnere/controllare il Mac o un'app nativa tramite strumenti.
- Report/trace privati e sintetici, nessuna porta pubblica. Non chiudere H1–H5/C1–C5.
- Se manca una suite obbligatoria, baseline approvata o prova, UNVERIFIED non PASS.

## Review Focus

1. Processo morto con stato RUNNING o PID riciclato: recupero senza uccidere altri job.
2. Lock/reboot/duplicazione richiesta: un solo job, nessun falso risultato consegnato.
3. Report manipolato/HTML e path traversal: niente script o file fuori dal run.
4. Retention che rimuove patch non consegnate: vietata; quota satura -> BLOCKED.
5. Notifica fallita/duplicata o Mac offline: risultato persistente e indipendente dalla notifica.

## Task 1 — Recovery, retention sicura e acceptance locale

Chiarimenti Codex: usare suite Vitest standalone QA e probe iniettati; core/build
separato. Nessuna chiamata SSH/systemd/notifica reale nei test locali. UnitState è
evidenza del controller esterno fidato: identità attiva confermata soltanto con runId,
SHA, unit/cgroup, bootId e process starttime concordi, non dal solo PID. Identità
ambigua -> UNVERIFIED, senza kill o rilancio. Dead/interrupted confermato -> CANCELLED.
`recoverRun` restituisce manifest e non tocca filesystem/processi; la persistenza
report è compito del coordinatore con `writeReport` QA01.
Retention specifica: PASS 7 giorni, tutti gli altri esiti terminali 30 giorni;
run attivi, patch non consegnate e ultimo backup valido protetti. La policy
retentionDays:7 dell'esempio sotto non sostituisce i due valori approvati o il budget
remoto complessivo 1.000.000.000 byte. Default nessuna quarantena o cancellazione reale.
Notifiche disabilitate per scelta di Davide: il modulo copre soltanto gli stub.
Acceptance richiede evidenza per ogni check, stessa identità run/SHA e modalità;
probe mancante/malformed o evidenza esterna/HTML eseguibile -> UNVERIFIED, non PASS.
Un report con probe sintetici deve restare etichettato MOCK, non unattended reale.

**Files:** creare `ops/qa/{recover,acceptance,retention,notify}.js`, rispettivi test;
`docs/operations/qa-unattended-runbook.md`.

**Interfaces:** `recoverRun({manifest,unitState,now})` -> manifest finale oppure
RUNNING se unit/process identity confermati;
`planRetention({runs,policy,now})` -> `{retain:string[],quarantine:string[],blocked:boolean}`;
`runAcceptance({mode:'deterministic'|'agentic',probeImpl,outDir})` ->
`{status:'PASS'|'FAIL'|'UNVERIFIED',checks:[{id,status,evidencePath}],gates:string[]}`;
`deliverNotification({event,policy,sendImpl})` -> status, default DISABLED.

- [ ] RED per dead unit/RUNNING, PID riusato, risultati doppi e retention su patch
  non consegnata. Questo caso deve essere coperto senza cron o eliminazioni reali:

```js
import { expect, test } from 'vitest';
import { planRetention } from './retention.js';
test('old undelivered work remains recoverable', () => {
  const result=planRetention({runs:[{runId:'00000000-0000-4000-8000-000000000001',finishedAt:'2026-09-01T00:00:00Z',hasPatch:true,delivered:false}],
    policy:{retentionDays:7,maxBytes:1000000},now:new Date('2026-10-11T00:00:00Z')});
  expect(result.retain).toContain('00000000-0000-4000-8000-000000000001');
  expect(result.quarantine).toHaveLength(0);
});
```

- [ ] Recovery guarda unit/cgroup + runId/starttime del processo, non solo un PID:
  interruzione verificata diventa CANCELLED con reason/report. Non ricominciare da
  metà un job senza nuovo request/identità; deduplicare request ID e consegne.
- [ ] Retention è prima dry-run; solo run conclusi/consegnati nel root approvato
  possono essere spostati in quarantena recuperabile. Symlink, root, parent, run
  attivo o bundle non consegnato -> retain/BLOCKED. Niente rm -rf o prune automatico.
- [ ] Notifiche default off; payload solo runId/SHA/status/link protetto, mai errore
  completo o dati form. Adapter finto copre timeout, retry bounded di consegna e
  deduplica; errore notifica non riscrive PASS/FAIL del collaudo.
- [ ] Testare manifest malformato, campo aggiuntivo, path `../`, HTML nel messaggio
  e token sintetico. Il reader presenta testo escaped o download, non esegue script
  del report HTML Playwright sul dispositivo dell'owner.
- [ ] `npm exec -- vitest run ops/qa --maxWorkers=1`, suite core/build; report mock
  non diventa accettazione unattended reale. Commit locale, review Codex.

## Task 2 — Pilot remoto e consultazione

**Files:** usare `docs/operations/qa-unattended-runbook.md`, report
`docs/qa/2026-10-11-qa08-review.md`, ledger. Eventuale timer template solo dopo
approvazione della cadenza, non installato per scelta dell'implementatore.

**Interfaces:** owner consulta `report.md`/manifest tramite accesso SSH/SFTP esistente
via Tailscale. Prima versione senza dashboard o nuova porta. Se l'owner preferisce
browser, richiedere G-DELIVERY e un reader autenticato readonly con route UUID
allowlisted; non esporre Vite o tutto l'albero artefatti.

- [ ] Preconditions: readiness QA04 corrente, SHA/runtime QA05 verificati e G-VISUAL
  per i riferimenti Linux. Scegliere modalità deterministic se G-AI/G-FIX aperti;
  tutte le sue suite devono essere complete. Registrare le fasi AI come disabled,
  non come verificate. In agentic aggiungere diagnosi/fix/review e provenienza bundle.
- [ ] Avviare job sintetico con richiesta autenticata, chiudere soltanto la sessione
  SSH di lancio e verificare poi da nuova sessione che stesso runId/SHA prosegua e
  report persista. Telefono Tailscale/SSH: Davide conferma consultazione reale; Codex
  può verificare endpoint e permessi, non inventare una prova sul telefono.
- [ ] Pilot negativo: test volutamente fallito in copia, timeout, cancellazione di
  sola unit QA, due richieste concorrenti, storage temporaneo pieno simulato. Nessuna
  modifica a live, servizi esistenti o stress test che satura la VPS. Verificare exit
  nonzero corretto, log protetti, artefatti, nessun child/porta superstite.
- [ ] Recupero reboot: se già approvato in QA04, agganciare la verifica al reboot
  concordato; non riavviare di nuovo la VPS per chiudere la checklist. Altrimenti
  test del recovery locale e prova reboot remota UNVERIFIED fino a nuova autorizzazione.
- [ ] Policy di avvio iniziale manuale. Per un timer futuro, owner approva orario/
  timezone, durata/fine e trigger; niente automazione desktop che richiede il Mac
  acceso. Modifiche a GitHub webhook o canale notifiche sono autorizzazioni distinte.
- [ ] Dopo G-DELIVERY, una notifica neutra esplicitamente autorizzata se desiderata;
  senza listener/notifica restano consultabili i risultati. Non riaprire implicitamente
  l'integrazione ntfy del sito né inviare form contatti per testare il collaudatore.
- [ ] Codex review finale su tutte le modalità realmente provate, stesso SHA e
  guardrail. Documento con criteri PASS/UNVERIFIED, procedura stop, spazio/retention,
  backup e recupero. Commit locale e ledger; nessun merge/deploy automatico.

L'accettazione della pipeline non equivale a WCAG, sicurezza senza falle, design
approvato o release del sito. Rimangono i gate e le prove reali già documentati.
