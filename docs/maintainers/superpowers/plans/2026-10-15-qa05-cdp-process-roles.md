# QA05 — Ruoli CDP e osservazione kernel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement task-by-task. Steps use checkbox syntax. Workflow richiesto: un Luna6 medium alla volta, review Codex; nessun reviewer aggiuntivo.

**Goal:** Identificare i processi Chromium senza interpretarne i nomi o gli argomenti, mantenendo indipendenti le verifiche del sistema operativo.

**Architecture:** La canary interroga il proprio browser attraverso Playwright/CDP per ottenere candidati PID/ruolo. L'osservatore amministrativo raccoglie solo metadata kernel dei PID del suo cgroup. Un correlatore puro confronta le due fonti; non scrive evidence amministrative e non autorizza il sito.

**Tech Stack:** JavaScript ESM, Playwright1.63.0 del lock, API browser-level SystemInfo.getProcessInfo, Vitest. Linux target: Chromium153.0.8010.12/revision1243, Node24.21.0 e policy AppArmor esistenti, invariati.

**Spec:** [Design QA VPS approvato](../specs/2026-10-11-vps-autonomous-qa-design.md), [confini del pilot](2026-10-13-qa05-chromium-apparmor.md), [limite osservato nella terza canary](../../qa/2026-10-15-qa05-third-canary.md). Questo piano definisce la correzione proposta; non è una certificazione del metodo CDP.

**Stato iniziale15ottobre (storico):** PLAN_WRITTEN / IMPLEMENTATION_NOT_STARTED / NATIVE_NOT_AUTHORIZED. Alla stesura Davide aveva approvato la scrittura del piano, non la sua implementazione o una quarta canary. Checkout di riferimento: `a7f6acd`, branch `codex/personal-autonomous-prep-2026-10-05`, repo personale PhotoPortfolio. Non lavorare sul template o sul checkout staging.

**Autorizzazione successiva15ottobre:** Davide approva l'avvio del **solo Task1**
con un Luna6 e review/probe locale Codex. La limitazione documentale descriveva
il turno di stesura ed è superata per Task1; Task2 non ancora autorizzato in
questo avvio, anche se il probe riesce. Nessuna quarta canary o accesso VPS.

**Stato dopo Task1,15ottobre (storico):** TASK1_CODE_REVIEWED_LOCAL / PROBE_MAC_OBSERVED /
TASK2_NOT_AUTHORIZED / NATIVE_NOT_AUTHORIZED. Codice `316b6e7`,356QA verdi,
unico probe Chrome155 Mac riuscito (un browser/tre renderer). Il timeout della
suite generale rilevato nel [report Task1](../../qa/2026-10-15-qa05-cdp-task1-review.md)
è stato [corretto successivamente nella fixture](../../qa/2026-10-15-visual-fixture-readiness.md):
1532PASS/3skip preesistenti. Nessun ulteriore task CDP eseguito.
Task1 accettato per il suo perimetro; nessuna integrazione/kernel/Linux provata.

**Autorizzazione corrente15ottobre:** dopo la chiusura del test visuale Davide
chiede di proseguire: avvio del solo Task2 locale, un Luna6 medium implementa,
Codex revisiona. Baseline `f953c37`,356QA PASS/zero skip verificati nuovamente.
L'autorizzazione resta limitata al codice locale e alle sue verifiche.
Nessun SSH, quarto collaudo, apply, sito VPS o push autorizzato da questo avvio.

**Stato finale15ottobre:** TASK1_COMPLETE / TASK2_COMPLETE /
CODE_REVIEWED_LOCAL / PROBE_MAC_OBSERVED / NATIVE_NOT_AUTHORIZED.
Task2 `d3d8553`:394QA PASS/zero skip e1570test progetto PASS/3skip preesistenti,
verificati indipendentemente da Codex. [Report finale e limiti](../../qa/2026-10-15-qa05-cdp-task2-review.md).
Nessun nuovo probe Mac o Linux, evidence e sito VPS invariati.

## Scelta e limiti

Le tre prove precedenti dimostrano rendering e raccolta dei processi, ma non l'identificazione affidabile del renderer. Non aggiungere un altro parser di cmdline: il formato reale non è stato conservato, quindi aggiustarlo sarebbe ancora un'ipotesi. Non rimuovere il gate sicurezza per avanzare i test funzionali senza una diversa decisione di Davide.

Si propone CDP come fonte dei ruoli e il kernel come fonte delle proprietà di isolamento. CDP **non** è un'attestazione di sicurezza: il suo output è una dichiarazione del browser nel job. Deve essere incrociato con osservazioni amministrative indipendenti. Questo piano resta limitato al pilot sintetico revisionato, non rende fidati job arbitrari o dati forniti dall'utente.

Verifiche di sola lettura già fatte sul Mac: tipi Playwright installati espongono `Browser.newBrowserCDPSession` e `SystemInfo.getProcessInfo` con `id/type/cpuTime`; il Chromium bundlato Mac non è presente. È presente Google Chrome155.0.8059.40. Per la fattibilità locale si propone **esplicitamente** questo Chrome, con nuovo profilo temporaneo e sandbox attiva: niente download o fallback silenzioso. Questo test non proverà compatibilità del Chromium153 Linux, PID nei suoi namespace o sicurezza VPS.

Fonti primarie consultate15ottobre: [API Playwright](https://playwright.dev/docs/api/class-browser#browser-new-browser-cdp-session), [schema ufficiale SystemInfo](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/SystemInfo.pdl). SystemInfo è experimental; tipi disponibili non equivalgono a supporto nativo già verificato.

## Global Constraints

- Task1 e fattibilità Mac sono conclusi; l'approvazione corrente copre Task2 locale. Fermarsi dopo review e verifiche, prima di qualsiasi nuova operazione VPS.
- Un Luna6 medium alla volta, Codex revisiona. Se il modello non è disponibile, non sostituirlo silenziosamente.
- Nessun SSH, nuova canary VPS, apply AppArmor, provisioning, backup/R2, timer, push, merge o deploy durante Task1/2.
- Nessuna nuova dipendenza, browser download o modifica al lock. Nessuna porta CDP/WebSocket pubblicata, attach a browser personali o endpoint configurabile.
- Nessun accesso a cookie/profili personali, credenziali, environ o argomenti grezzi. Chrome locale si avvia come processo nuovo con profilo temporaneo e ambiente ridotto, mai attach alla sessione dell'utente.
- Sandbox sempre attiva; vietati `--no-sandbox`, SUID, modifiche sysctl o allargamento della policy. Limiti e builder systemd invariati.
- Finestra di attesa della canary8s invariata. Una sola richiesta CDP con deadline complessiva1000ms per creazione sessione+richiesta, detach al massimo250ms. Nessun polling infinito o retry della query.
- Output browser-level ridotto a PID/ruoli enum e timestamp; scartare cpuTime e ogni campo aggiuntivo. Non chiamare SystemInfo.getInfo, che può restituire commandLine.
- RenderPASS, CDP OBSERVED e candidati correlati sono stati diversi. Nessuno dei tre significa securityPASS o autorizza il sito.
- Il gate originale `validateChromiumUsernsEvidence`, il reader fd-safe e `runChromiumUserns` non vanno indeboliti. Nessun writer root444 o nuova opzione CLI/evidencePath.
- Nessun nuovo skip; test nonroot, fixture Linux esplicite e prova locale reale distinta. Conservare report storici e scratch, committare solo intended dopo GREEN.

## Review Focus

1. API assente, timeout o risposta malformata: motivo sicuro, nessun falso successo né attesa illimitata.
2. Dato CDP falsificato/estraneo: mai leggere /proc di PID scelti da CDP; correlare solo con PID già raccolti dal proprio cgroup.
3. PID riciclati, namespace diversi, invocation/tempi discordanti: UNVERIFIED, niente mapping numerico euristico o ricerca globale.
4. Mancanza di `--type` non significa browser; rimuovere il vecchio fallback, anche quando il rendering riesce.
5. Probe Mac positivo non certifica Linux; la futura prova nativa deve restare esplicitamente autorizzata e con rollback.

## File e dipendenze

| Task | File | Responsabilità |
|---|---|---|
| 1 | Nuovi `ops/qa/pilot/process-roles.js` e `.test.js` | Normalizzazione e raccolta CDP bounded, senza privilegi |
| 1 | Script/report ignorati nella workspace SDD del piano | Probe locale temporaneo, non nuovo comando permanente |
| 2 | `process-roles.js` e `.test.js` | Parsing identità kernel e correlazione pura di dati già raccolti |
| 2 | `ops/qa/pilot/chromium.js` e `.test.js` | Snapshot CDP nella sola canary userns corrente |
| 2 | `ops/qa/pilot/observe-canary.js` e `.test.js` | Identità kernel stabile, niente classificazione Chromium da argv |
| 2 | Runbook, indice, README e report locale | Stato verificato, limiti e handoff amministrativo |

Ordine: Task1 RED/GREEN → review Codex → probe Mac reale → gate → Task2 RED/GREEN → review Codex → **STOP prima di VPS**. Non parallelizzare task sullo stesso helper.

## Task 1 — Fonte ruoli CDP e fattibilità locale

**Consumes:** browser Playwright appena creato dal probe, nessun endpoint. **Produces:** `normalizeProcessInfo(raw)` e `collectProcessRoles(browser, { nowImpl, timeoutMs })`; per default1000ms e timestamp ISO UTC. I nomi sono il contratto per Task2.

### Step1: test RED prima del codice

- [x] Creare `process-roles.test.js` con il primo comportamento reale:

```js
import { expect, test } from 'vitest';
import { normalizeProcessInfo } from './process-roles.js';
test('keeps only process identity and a bounded role enum', () => {
  expect(normalizeProcessInfo({ processInfo: [
    { id: 20, type: 'browser', cpuTime: 1, extra: 'must-not-persist' },
    { id: 30, type: 'renderer', cpuTime: 2 },
    { id: 40, type: 'unexpected-role-with-private-text' },
  ] })).toEqual([
    { pid: 20, type: 'browser' },
    { pid: 30, type: 'renderer' },
    { pid: 40, type: 'unknown' },
  ]);
});
```

- [x] Eseguire `node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js ops/qa/pilot/process-roles.test.js`; osservare RED applicativo, non EPERM della cache. Permessi sandbox non sono UIDroot: se bloccato chiedere a Codex il comando locale, senza cambiare il test.

### Step2: normalizzazione e collector minimo

- [x] Implementare il comportamento definito dal test. `processInfo` deve essere array1..256 di oggetti; `id` safe integer1..2147483647, univoco. Tipo obbligatorio stringa1..64; enum persistito `browser/renderer/GPU/utility/zygote/unknown`. Altri tipi diventano unknown, non browser. Duplicati anche identici o payload non valido → errore fisso `INVALID_PROCESS_INFO`; nessun testo raw.
- [x] `collectProcessRoles` usa una sessione **browser-level** creata con `browser.newBrowserCDPSession()`, invia solo `SystemInfo.getProcessInfo` una volta. Non usare `page.context().newCDPSession(page)`, endpoint esterni o campi privati Playwright.

Sequenza di implementazione esatta:

```js
// Nessuna apertura di socket/server nel collector.
const queryStartedAt = nowImpl();
const session = await withinRemainingDeadline(() => browser.newBrowserCDPSession());
const raw = await withinRemainingDeadline(() => session.send('SystemInfo.getProcessInfo'));
const processes = normalizeProcessInfo(raw);
// Il finally esegue detach bounded anche in errore.
const queryFinishedAt = nowImpl(); // dopo il cleanup bounded nel codice finale
```

`withinRemainingDeadline(operation)` è una closure privata del collector: deadline monotona unica `performance.now()+timeoutMs`, timer ripulito in finally, errore fisso CDP_TIMEOUT. La funzione differita evita di avviare la richiesta se il budget è già scaduto; non passare una promise avviata prima del controllo. Non assegnare1000ms nuovi a ogni await. Una sessione che si risolve dopo il timeout va staccata senza produrre risultato tardivo; gestire anche il rifiuto tardivo della creazione senza rejection non gestite. La chiusura del browser nel probe/canary resta obbligatoria. Detach non deve bloccare oltre250ms. La finestra temporale registrata comprende il cleanup bounded.

Contratto di ritorno, mai throw con dettagli del protocollo:

```js
{
  schemaVersion: 1,
  source: 'cdp-system-info',
  status: 'OBSERVED', // oppure UNVERIFIED
  queryStartedAt: '2026-10-15T12:00:00.000Z',
  queryFinishedAt: '2026-10-15T12:00:00.010Z',
  processes: [{ pid: 20, type: 'browser' }, { pid: 30, type: 'renderer' }],
  reason: null,
}
```

OBSERVED richiede esattamente un browser e almeno un renderer. Errori fissi: `CDP_UNAVAILABLE`, `CDP_TIMEOUT`, `INVALID_PROCESS_INFO`, `MISSING_BROWSER`, `MULTIPLE_BROWSERS`, `MISSING_RENDERER`, `CDP_CLEANUP_FAILED`. Errori di creazione/send → CDP_UNAVAILABLE salvo timeout. Payload invalido → processes vuoto; elenco valido ma senza ruoli necessari resta ridotto e UNVERIFIED. Vietati error.message/stack/raw response nell'output.

### Step3: negativi, GREEN e review

- [x] Testare ogni reason sopra, id0/negativo/decimale/stringa/non-safe, duplicati, array257, risposta null, unknown type, campo extra segreto scartato. Usare fixture letterali e il collector reale con il solo trasporto CDP simulato.
- [x] Con timer Vitest simulati: promise che non si risolve → deadline; creazione lenta+send lento condividono1000ms; detach che non risponde non trattiene il test; risposta tardiva non cambia UNVERIFIED. Ripristinare timer dopo ogni test.
- [x] Testare che si usa il metodo browser-level e si invia solo la query ammessa, cleanup anche in errore. Nessun test solo sulla presenza di testo sorgente.
- [x] FocusGREEN, suite QA completa, `git diff --check`, commit dei due file. Codex review spec/qualità prima del probe reale; niente agent reviewer duplicato.

### Step4: un solo probe reale locale dopo review

- [x] Codex esegue un programma temporaneo nella workspace SDD ignorata, come utente Mac nonroot. Verifica prima Chrome installato e disco disponibile, senza invocare installer. Usa il seguente nucleo, con finally che chiude il browser anche se setContent/collector falliscono:

```js
import { chromium } from 'playwright';
import { mkdtemp, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { collectProcessRoles } from './ops/qa/pilot/process-roles.js';
const temporaryHome = await mkdtemp(path.join(os.tmpdir(), 'qa05-cdp-local-'));
await chmod(temporaryHome, 0o700);
const browser = await chromium.launch({
  channel: 'chrome', headless: true, chromiumSandbox: true,
  env: { PATH: '/usr/bin:/bin', HOME: temporaryHome, TMPDIR: temporaryHome },
});
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><title>CDP feasibility</title><h1>Local probe</h1>');
  const roles = await collectProcessRoles(browser);
  console.log(JSON.stringify({ scope: 'local-cdp-feasibility', version: browser.version(), roles }));
} finally { await browser.close(); }
```

Per eseguire lo script dalla workspace SDD usare import assoluti risolti dal repo, non l'import relativo mostrato per il programma eseguito dalla root. Nessun profilo utente esistente, URL remoto, form, credenziale, `getInfo` o traccia protocollo. Conservare solo output ridotto in report ignorato; non leggere log Chrome personali. Nessuna ripetizione automatica o fallback di channel/browser.

- [x] **Gate tecnico:** OBSERVED, un browser e almeno un renderer con PID validi → prerequisito di Task2 soddisfatto, ma serve comunque nuova approvazione. Qualsiasi altro esito → report UNVERIFIED e STOP; niente integrazione basata solo su mock. Chrome assente o non avviabile → LOCAL_PROBE_NOT_RUN/BLOCKED, nessun download implicito.
- [x] Report distingue Chrome Mac effettivamente visto da Chromium153Linux non verificato. Non inventare invocationID systemd nel probe Mac o costruire evidence root444.

## Task 2 — Integrazione e correlazione, sempre locale

**Prerequisito:** Task1 accettato e probe locale OBSERVED. **Consumes:** collector e contratto snapshot Task1. **Produces:** metadata kernel indipendenti, snapshot CDP allegato alla canary e `correlateProcessRoles({ canary, observations, hostNet })` puro. Nessun nuovo comando amministrativo o writer evidence.

### Step1: RED dei contratti e rimozione del falso browser

- [x] In `observe-canary.test.js` cambiare il caso di argv0 riscritto: un processo dal binario Chromium atteso deve risultare `type:'unknown', executableKind:'chromium', classificationReason:'role-not-attested'`, **anche se non c'è --type**. `readFile('/proc/pid/cmdline')` deve essere una dipendenza che fallisce il test se chiamata. Questo RED deve precedere la rimozione del parser.
- [x] Aggiungere un'integrazione in `chromium.test.js`: la canary continua a renderizzare quando CDP risponde UNVERIFIED e NON crea evidence. Con CDP valido aggiunge lo snapshot, legato a run/SHA/invocation attuali, e mantiene8s di wait, sandbox e cleanup.
- [x] Nel nuovo helper testare correlazione positiva minima con i seguenti dati letterali: runUUID e SHA fixture esistenti in chromium.test.js, invocation `'d'.repeat(32)`; query10:00:00.100–00.200UTC; campioni NodePID10/browser20/renderer30 a00.050 e00.250, stessa identità startTimeTicks prima/dopo; netNode/browser=`net:[2]`, netRenderer=`net:[3]`, hostNet=`net:[1]`; userNode/browser=`user:[1]`, userRenderer=`user:[2]`. Atteso soltanto `{status:'CANDIDATES', nodePid:10, browserPid:20, rendererPids:[30]}`, non PASS o security bool.

### Step2: metadata kernel e canary CDP

- [x] Riutilizzare in observer la verifica dev/ino già presente. Node mantiene MainPID+UID nonroot; ogni Chromium è unknown senza ruoli inferiti. Eliminare letture cmdline e fallback browser. Aggiungere `executableKind` enum node/chromium/other/unavailable; metadata dei PID non riconosciuti restano visibili.
- [x] Aggiungere nel medesimo helper `parseKernelProcessIdentity({pid,status,statText})` usato dall'observer: ritorna `{startTimeTicks,nsPids}` o errore fisso INVALID_KERNEL_IDENTITY. Da `/proc/pid/stat`, verificare il pid iniziale, individuare l'ultima parentesi chiusa del comm e leggere il campo22 come stringa decimale positiva (indice19 nei token successivi alla parentesi). Da status leggere NSpid come array di interi positivi; primo elemento deve essere il PID host raccolto. Mai persistire comm/statText/status grezzo.
- [x] Observer legge stat prima e dopo gli altri metadata, confronta startTimeTicks; conferma membership prima delle letture e dopo la raccolta. Identità cambiata o PID spostato → solo errore sicuro, nessun campione attribuito. Usare la singola snapshot status già esistente per UID e NSpid. Errori registrati per PID/stadio/codice, niente testo libero.
- [x] Nella sola `canaryChromiumUserns`, dopo lo screenshot e prima del wait8s, chiamare il collector reale. Aggiungere al report:

```js
const processRoles = {
  ...(await collectProcessRoles(browser)),
  runId, sha, unitInvocationId: invocationId,
};
// Nel report render esistente: processRoles. Non copiare nel proof root444.
```

Non aggiungere un nuovo testAdapter pubblico della canary se basta simulare browser.newBrowserCDPSession nella fixture esistente. Il probe protetto prima del lancio resta invariato. Le vecchie modalità canary/prepare/site non cambiano. Un rendering fallito resta BLOCKED; CDP fallito non diventa rendering fallito né certificazione di sicurezza.

### Step3: correlazione pura, non authorizer

- [x] `correlateProcessRoles` valida schema/source/status OBSERVED, tempi canonici e run/SHA/invocation di processRoles identici alla canary corrente. Query interamente dentro la finestra canary; timestamp mancanti/invertiti/futuri rispetto alla fine → UNVERIFIED.
  Rivalidare anche array1..256, PID interi positivi univoci, tipi enum, un browser
  e almeno un renderer: non fidarsi dello status OBSERVED scritto dal job.
- [x] Considerare solo osservazioni amministrative della stessa invocation, dentro la finestra. Per ogni PID CDP usato servono campioni prima o all'inizio della query e dopo o alla fine: stesso startTimeTicks, UID, executableKind, profilo e namespace. Se un PID mostra più startTimeTicks nella finestra, rifiutarlo come riciclato. Missing startTime/NSpid nei vecchi report → UNVERIFIED, mai retro-certificarli.
- [x] Node richiede un solo MainPID diagnostico nonroot con executableKind node; browser e renderer devono avere executableKind chromium. I candidati devono essere PID **già raccolti** dal cgroup. Nessun accesso a /proc guidato da id CDP, scansione globale, offset o mapping automatico del PID interno: se il numero CDP non coincide con un PID host campionato, UNVERIFIED/NAMESPACE_PID_MISMATCH.
- [x] Ritorno positivo diagnostico:

```js
{ status: 'CANDIDATES', nodePid: 10, browserPid: 20, rendererPids: [30] }
```

Ritorno negativo `{status:'UNVERIFIED',reason}` con enum IDENTITY_MISMATCH, INVALID_ROLE_SNAPSHOT, INVALID_TIME_WINDOW, MISSING_KERNEL_IDENTITY, PID_REUSED, NAMESPACE_PID_MISMATCH, MISSING_NODE, MISSING_BROWSER, MISSING_RENDERER. Non esporre path, args, byte grezzi o securityPASS. Il correlatore **non** attribuisce root ownership a dati del job e non verifica il caricamento AppArmor: resta responsabilità amministrativa separata.

### Step4: test contro falsi positivi e verifica completa

- [x] Negativi concreti per ogni ritorno UNVERIFIED: PID fuori dataset, ID interno al posto del PID host, stesso PID riciclato, dati senza startTime/NSpid, run/SHA/invocation errati, snapshot tardivo, prima/dopo assenti, ruoli mancanti/duplicati. Cambiare argv/comm non deve influenzare i risultati né farli leggere.
- [x] Parser stat: comm con spazi e parentesi, campo22 mancante/non numerico, PID discordante, NSpid vuoto o non valido. Nessun test che legga /proc del Mac o richieda root; questi sono test di parsing, non prova Linux.
- [x] Usare il dato storico della terza canary solo per dimostrare che senza ruolo CDP e identità stabile resta UNVERIFIED. Non inventare timestamp/startTime nei report reali per farli passare.
- [x] Focus durante iterazione; alla fine `node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js`, poi `npm test -- --maxWorkers=2`, `git diff --check`. Riportare separatamente gli skip già condizionali del progetto; zero nuovi skip. Nessuna build del sito necessaria per cambiare solo il codice QA, salvo dipendenza nuova emersa e motivata.
- [x] Commit intended, Codex review del diff completo Task2 e dei limiti di fiducia, niente reviewer aggiuntivo. Aggiornare runbook/README/indice/report locale e collegarli. Artefatti storici intatti; nessuna copia SSH in questo task locale.

## Gate finale e futura esecuzione amministrativa separata

Il piano locale termina con PROBE_MAC_OBSERVED / CODE_REVIEWED_LOCAL, non con QA05 completo. Non eseguire una quarta canary sulla base dell'approvazione del piano locale.

Prima di una futura prova VPS servono: nuova autorizzazione esplicita, preflight/seconda SSH/recovery, source SHA revisionato e byte-match, pacchetti argv verificati root0444 **prima** dell'apply, stesso runtime/policy/limiti e rollback. Una sola canary; CDP e kernel devono consentire la correlazione reale sul Chromium153Linux. Se PID o tempi non coincidono, fermarsi, non correggere mappature o ruoli durante il run.

Solo l'amministratore, con fonte ruoli correlata e controlli kernel completi (profili, UID, renderer userns/Seccomp/NoNewPrivs, rete privata, probe protetto e policy ancora caricata), può creare il proof root444 già previsto. Il sito resta NOT_RUN altrimenti. CDP solo non può aprire il gate; nessuna firma vendor o attestazione crittografica implicita.

**Completamento del piano locale:** Task1 reale accettato, Task2 RED/GREEN e review, nessun ruolo da nomi/argv, nessun nuovo privilegio o automatismo di certificazione, documentazione collegata, commit puliti. QA04, runner permanente, QA06–08live, altre suite e gate umani H1–H5 restano aperti.

## Task 3 — Prova nativa singola, autorizzazione successiva15ottobre

Davide approva ora una sola nuova canary VPS e i test sintetici Chromium del
sito **soltanto** se tutti i gate di sicurezza risultano completi; preflight
e rollback obbligatori. Questa nuova autorizzazione supera lo STOP nativo delle
fasi locali, non permette retry, allargamento policy o installazioni.
Amministrazione Codex, nessun nuovo implementatore o reviewer.

Applicare la procedura amministrativa del [runbook](../../operations/qa-chromium-apparmor.md)
e Task3 del [piano AppArmor](2026-10-13-qa05-chromium-apparmor.md), con il nuovo
correlatore revisionato. Le Global Constraints di Task1/2 continuano a valere
per il codice; solo questa operazione temporanea SSH/policy è ora approvata.

- [x] Preflight readonly fresco: due SSH indipendenti; hostname/utente attesi;
  5706MiB disponibili,110911MiB disco; tre servizi attivi, nessuna unit fallita
  o pilot concorrente, sysctl1/1, ABI4, parser4.0.1, baseline116 e policy QA assente.
  Node24.21.0 in `/opt/portfolio-qa/runtime`, hash del bootstrap concordante;
  Chromium1243 e SHA pinned concordanti. Recovery secondo conferma umana già
  registrata il12ottobre; nessun nuovo restore drill o setup Codex permanente.
- [x] Nuova verifica locale del codice:394QA PASS/zero skip9,45s su `7e984cb`;
  suite generale1570PASS/3skip del Task2 rimane prova locale precedente.
- [x] Nuovo run/stage/state, archive Git senza config personale/credenziali,
  hash locale/remoto e sorgenti revisionate concordanti. Vecchi artefatti intatti.
- [x] Prepare reuse nonroot dal lock con `--ignore-scripts`, nessun browser
  scaricato. Verifica e sigillo root0444 del nuovo manifest e dei pacchetti argv
  **prima** dell'apply. RootDirectory/readonly/rete privata/cgroup invariati.
- [x] Parser dry-run e caricamento del solo profilo invariato, delta116→117;
  una canary con observer da SHA attestato. Snapshot CDP e kernel reali,
  correlazione CANDIDATES oppure UNVERIFIED, mai mapping o dati inventati.
- [x] Solo con controlli indipendenti completi e profilo ancora caricato,
  amministratore sigilla evidence root0444 e avvia i test sito dello stesso run.
  Altrimenti SITE_NOT_RUN e stop; nessun ulteriore lancio canary.
- [x] In ogni esito: verificare cgroup propri terminati, rimuovere solo la policy
  hash-matched, archiviarla nello stage; baseline esatta e seconda SSH/servizi.
  Conservare report privato, risultati locali/VPS e aggiornare README/indice.

Nessun push/deploy, apt, reboot, timer, nuovo utente/servizio permanente, secret
o dato reale. QA04/offsite e pipeline permanente rimangono fuori perimetro.

**Task3 completato:** run `ffb3a55e-2d5b-41c7-aa6b-42cb27465c2c`, source
`f118f5d`. Canary/render e gate amministrativi PASS;16casi sintetici Chromium
390×844/1440×900 PASS, axe0; rollback esatto116 e seconda SSH PASS.
18artefatti privati verificati localmente con hash/correlatore/validatore.
[Report completo](../../qa/2026-10-15-qa05-cdp-native-pilot.md).
Questa autorizzazione è esaurita: nessuna nuova esecuzione, suite diversa o
installazione permanente implicita. WebKit/altre suite, QA04 e QA06–08live e
gate umani restano aperti; `completeCore:false`.
