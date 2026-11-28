# QA05 Task0C — Eccezione AppArmor circoscritta Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collaudare Chromium con sandbox sulla VPS e poi le pagine sintetiche del
sito, senza disattivare la restrizione user namespace globale.

**Architecture:** Una copia versionata e root-owned del browser già scaricato,
montata readonly nello stesso percorso assoluto nel pilot, e una sola policy
AppArmor con attachment letterale al suo headless-shell. Codice e test locali
prima, review Codex, applicazione amministrativa circoscritta dopo approvazione.
La policy viene scaricata dal kernel e archiviata fuori da `/etc/apparmor.d`
alla fine del pilot, anche in caso di fallimento.

**Tech Stack:** Ubuntu 24.04.5, systemd 255, AppArmor parser 4.0.1/ABI 4.0,
Node 24.21.0, Playwright 1.63.0, Chromium/headless-shell revision 1243.

**Spec:** [Design QA VPS](../specs/2026-10-11-vps-autonomous-qa-design.md),
[QA05 Task0/0B](2026-10-11-qa05-vps-isolated-runner.md),
[evidenza e causa AppArmor](../../qa/2026-10-13-qa05-chromium-pilot.md).
Questo documento propone una nuova eccezione al divieto di cambiare AppArmor;
non modifica implicitamente l'autorizzazione dei piani precedenti.

**Stato al 13 ottobre: LOCAL_REVIEWED / PROFILE_ATTACH_PASS / RENDER_PASS /
SECURITY_UNVERIFIED / SITE_NOT_RUN / ROLLBACK_PASS.** Davide ha approvato il piano
e il collaudo temporaneo; codice revisionato,297QA PASS, una canary eseguita.
Il renderer non è stato registrato dall'osservatore, quindi nessuna evidence
fabbricata e sito non avviato. Policy caricata e rimossa, baseline ripristinata.
[Risultati della prima prova](../../qa/2026-10-13-qa05-apparmor-pilot.md).
Aggiornamento14ottobre: Task5 implementato/revisionato,305QA locali PASS;
seconda canary renderPASS ma Node/renderer non osservati. SITE_NOT_RUN,
rollbackPASS; autorizzazione della seconda prova utilizzata, nessun retry.
[Stato corrente e difetto osservatore](../../qa/2026-10-14-qa05-second-canary.md).
Aggiornamento15ottobre: Task6 verificato localmente; nuova singola canary
autorizzata ed eseguita, Node e Chromium osservati ma ruoli ancora ambigui.
Nessuna evidence/suite sito; rollback completo. Autorizzazione utilizzata,
nessun ulteriore tentativo implicito.
[Stato corrente Task7](../../qa/2026-10-15-qa05-third-canary.md).

## Global Constraints

- Un solo Luna 6 medium implementatore alla volta; Codex revisiona il diff e
  verifica prima dell'operazione live. Nessun reviewer aggiuntivo o fallback API.
- `kernel.apparmor_restrict_unprivileged_userns=1` e
  `kernel.unprivileged_userns_clone=1` restano invariati.
- Vietati `--no-sandbox`, `chromiumSandbox:false`, helper SUID, wildcard di
  attachment, `AppArmorProfile` unconfined applicato a tutto Node/job, profili
  complain, `attach_disconnected` o `chroot_relative` aggiunti per tentativi.
- Nessun apt/install-deps, upgrade, reboot, riavvio globale AppArmor, firewall,
  porta pubblica, nuovo utente permanente o modifica ai clone esistenti.
- DynamicUser, NoNewPrivileges, capability bounding set vuoto, RootDirectory,
  rete privata, limiti cgroup e protezione home/socket restano quelli di Task0B.
- Test solo sintetici e loopback privato: niente API, foto, messaggi, login o
  notifiche reali. Nessuna credenziale letta o trasferita.
- R2 resta rimandato per questo pilot. QA04 è ancora gate per il runner
  permanente/unattended; nessun timer o nuova readiness Mac-spento impliciti.
- Non sovrascrivere state/stage/log precedenti. Non ripetere il download
  Chromium; nuova snapshot del codice approvato, con browser esistente attestato.
- AppArmor è una policy per percorso, non per hash/UID: l'immobilità del percorso
  e dei suoi antenati è parte della sicurezza. L'eccezione non è limitata dal
  solo nome dell'utente QA; il pilot isolato è un ulteriore confine, non un ACL
  fornito dalla policy stessa.

## Evidenza e decisione proposta

Audit readonly **13 ottobre 10:12:29 Europe/Rome**: systemd255.4,
AppArmor4.0.1, ABI4 presente, entrambe le sysctl sopra a1, servizi
Tailscale/Docker/backup locale active, nessuna unit fallita. Il profilo distro
`chrome` usa `flags=(unconfined)` e `userns,`; non verrà modificato.

Binario sorgente già sigillato:

```text
/var/lib/private/portfolio-qa-pilot-d1ef9a74-3bac-4619-a1e6-15cdec4ff4ce/browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell
owner root:root, mode 0555, regular file
SHA256 ded93a9c9a53a1ae040f08124badcca95c938e9d5015ff340c3b5538c41bf39e
```

La soluzione selettiva è documentata da
[Chromium](https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md).
Non si copia l'esempio con glob su home/build. La
[spiegazione Ubuntu](https://ubuntu.com/blog/ubuntu-23-10-restricted-unprivileged-user-namespaces)
chiarisce il costo: autorizzare userns espone al processo ulteriori interfacce
kernel. Il profilo proposto **non è un nuovo sandbox AppArmor completo**:
mantiene i confini systemd e Chromium ed eccettua questo binario dalla
restrizione userns. Nessuna promessa di rischio zero.

La stringa di policy qui riportata ha già superato il parser host in sola
compilazione: `--skip-kernel-load --skip-cache` exit0, `--names` con gli stessi
flag restituisce soltanto `portfolio-qa-chromium-1243`. Input stdin, nessun file
scritto o profilo caricato. Non è prova di attachment o sandbox funzionante.

L'attachment dentro RootDirectory/bind mount è ancora da **dimostrare live**.
Percorso uguale host/guest è una scelta di progetto, non prova che il kernel
applicherà il profilo. Se non avviene la transizione attesa: BLOCKED, rollback,
nuova proposta; non allargare path/flag/privilegi durante il collaudo.

## Review Focus

1. Antenato scrivibile, symlink o binario sostituito: rifiuto prima della policy.
2. Profilo omonimo preesistente: rifiuto, mai replace di policy altrui.
3. Bind/RootDirectory non applica attachment: BLOCKED, mai accettare solo launch.
4. Marker PASS storico o timeout: sito non avviato senza evidenza nuova e sigillata.
5. Interruzione o figli residui: fermare solo il cgroup del pilot, rimuovere solo
   la policy di questa prova, conservare artefatti e segnalare rollback incompleto.

## Struttura file e interfacce

Creare `ops/qa/pilot/apparmor-policy.js` e `.test.js`: costanti pin/versioni e
renderer puro della policy. Nessuna CLI privilegiata né input percorso/profilo
accettato dal job. Modificare `sandbox.js/.test.js` e `chromium.js/.test.js` solo
per nuove modalità fisse `prepare-chromium-reuse`, `canary-chromium-userns`,
`run-chromium-userns`; le modalità Task0/0B mantengono il comportamento attuale.
Non modificare script prodotto, lockfile, launch policy o schema QA01.

Creare `docs/operations/qa-chromium-apparmor.md`: procedura amministrativa,
attestazione, osservazione processi e rollback. Aggiornare report Task0B, indice
e README con stato reale, non trasformare vecchi BLOCKED in PASS.

Costanti non configurabili dal job:

```js
export const USERNS_PROFILE = 'portfolio-qa-chromium-1243';
export const USERNS_POLICY_FILE = '/etc/apparmor.d/portfolio-qa-chromium-1243';
export const USERNS_BROWSER_ROOT = '/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243';
export const USERNS_BROWSER_EXE = `${USERNS_BROWSER_ROOT}/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`;
export const USERNS_EXE_SHA256 = 'ded93a9c9a53a1ae040f08124badcca95c938e9d5015ff340c3b5538c41bf39e';
export function renderUsernsProfile() {
  return `abi <abi/4.0>,\ninclude <tunables/global>\n\nprofile ${USERNS_PROFILE} ${USERNS_BROWSER_EXE} flags=(unconfined) {\n  userns,\n}\n`;
}
```

L'implementatore restituisce esattamente questa stringa, newline finale incluso:

```text
abi <abi/4.0>,
include <tunables/global>

profile portfolio-qa-chromium-1243 /opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell flags=(unconfined) {
  userns,
}
```

Solo headless-shell è autorizzato; il Chromium full resta scaricato ma senza
nuova eccezione. Cambio versione/eseguibile richiede nuova review e pin,
mai discovery di attachment o glob dal filesystem del job.

### Task 1 — Contratto locale e trasporto sicuro del runtime

**Files:** nuovi `apparmor-policy.js/.test.js`; modificare builder/helper e test
sopra. **Consumes:** `preparePilot`, `probeIsolation`, `launchOptions`, manifest
Playwright esistenti. **Produces:** nuove tre modalità e policy esatta; nessuna
funzione di apply privilegiato.

- [ ] RED: creare il test seguente e test parametrizzati per rifiuto di argomenti
  extra `browserPath`, `profile`, `command`, `environment`, revisioni non1243,
  UID0, marker errato/symlink, copia runtime con un singolo file modificato.

  ```js
  // In sandbox.test.js, where request/buildPilotArgv/test/expect already exist:
  import { renderUsernsProfile, USERNS_PROFILE, USERNS_BROWSER_EXE } from './apparmor-policy.js';

  test('policy accepts no job-defined attachment or unconfined service', () => {
    const profile = renderUsernsProfile();
    expect(profile).toContain(`profile ${USERNS_PROFILE} ${USERNS_BROWSER_EXE} flags=(unconfined)`);
    expect(profile).toContain('  userns,\n');
    expect(profile).not.toMatch(/\*|local\/|capability|chroot_relative|attach_disconnected/);
    const argv = buildPilotArgv({ ...request, mode: 'canary-chromium-userns' });
    expect(argv).toContain('--property=PrivateNetwork=yes');
    expect(argv).toContain('--property=NoNewPrivileges=yes');
    expect(argv.some(arg => arg.startsWith('--property=AppArmorProfile='))).toBe(false);
  });
  ```

- [ ] Run focus: `node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js
  ops/qa/pilot/apparmor-policy.test.js ops/qa/pilot/sandbox.test.js
  ops/qa/pilot/chromium.test.js`; confermare fallimento per nuova API assente.
- [ ] Implementare renderer a costanti e modalità separate. Reuse prepara SOLO
  nuova snapshot/npm tramite `preparePilot`; niente CLI install browser.
  Validare il runtime fisso root-owned/readonly/nosymlink, SHA eseguibile pinned,
  inventario browser completo e versioni contro `browsers.json` della snapshot.
  Creare un nuovo manifest con runID/SHA correnti e provenienza dell'inventario;
  mai copiare o riscrivere l'identità del vecchio manifest. Codex sigilla il
  nuovo sidecar prima della canary. Non installare questo helper come servizio.
- [ ] Builder readonly bind del runtime fisso al medesimo percorso guest;
  PLAYWRIGHT_BROWSERS_PATH fisso a USERNS_BROWSER_ROOT solo nelle modalità nuove.
  Reuse senza resolver/CDN se non necessari al npm preparatorio. Canary/site
  hanno PrivateNetwork=yes; nessun bind home/auth/host `/etc`.
- [ ] Test negativi filesystem: ogni antenato host del runtime nonroot o
  group/world-writable, symlink/special file, mode scrivibile nel tree, hash
  differente, manifest/versione divergente => BLOCKED. Test precedenti rimangono
  verdi e non hanno nuovo profilo/path. Eseguire focus e intera suite QA.
- [ ] Commit dei soli file intended. Codex verifica diff, comandi e risultati;
  nessuna operazione VPS delegata a Luna.

### Task 2 — Evidence gate e runbook prima dell'apply

**Files:** helper/test, nuovo runbook e documentazione linkata.
**Produces:** canary separata, evidence packet e autorizzazione sito verificata.

- [ ] RED: test con canary storica PASS ma profilo assente/sbagliato, UID host0,
  renderer senza seccomp/usernamespace osservabili, SHA/tree diversi, evidenza
  non sigillata o timeout: il child sito non parte.
- [ ] Canary sintetica nelle modalità nuove non riutilizza output Task0B.
  Usa sandbox=true e crea pagina/screenshot con gli stessi assert. Esporre
  nella diagnostica un intervallo fisso e limitato per osservare processi
  vivi (massimo10secondi), non un parametro di job arbitrario.
  Nessun PASS di sicurezza basato soltanto sulla presenza del launch flag.
- [ ] Codex osserva dal solo cgroup della nuova canary `/proc/<pid>/attr/current`,
  `status`, `uid_map` e link namespace dei soli processi browser/renderer/Node.
  Niente environ/cmdline con segreti, socket/listing home o log altrui.
  Il browser deve avere il profilo esatto; Node non deve riceverlo. Renderer
  Seccomp=2, NoNewPrivs=1 e usernamespace separato dal Node sono necessari.
  La rete privata e protected-path probe devono ancora passare. Assenza o
  ambiguità dell'osservazione => UNVERIFIED/BLOCKED e niente sito.
- [ ] Evidence JSON root-owned0444, file regolare/nosymlink, nel solo state di
  questo run: `schemaVersion:1`, `runId`, `sha`, `treeDigest`, `executableSha256`,
  `profile`, `policySha256`, `unitInvocationId`, `observedAt`,
  `browserProfileMatched:true`, `nodeProfileExcluded:true`,
  `rendererUsernsSeparated:true`, `rendererSeccomp:2`, `rendererNoNewPrivs:1`,
  `privateNetworkVerified:true`, `protectedPathsVerified:true`.
  È un'attestazione amministrativa osservata, non una firma vendor.
  Correzione tecnica in review:0600root sarebbe illeggibile al DynamicUser.
  I metadati nonsecret restano in StateDirectory0700, protetta lato host da
  `/var/lib/private`; solo il file di prova è readonly leggibile nel job.
  Nessuna directory resa pubblica o scrivibile e nessun valore segreto nel file.
- [ ] `run-chromium-userns` esige nuova canaryPASS ed evidence completa sigillata
  dello stesso run/SHA/tree/policy. Codex verifica anche profilo ancora caricato
  prima di avviarlo. Nessuna evidenza arbitraria passata dalla CLI; percorso
  fisso `stateRoot/chromium-userns-evidence.json`. Report scope
  `chromium-site-only`, `completeCore:false`; timeout => UNVERIFIED.
- [ ] Runbook con fixed argv, collision gate, parser dry-run e rollback di Task3.
  Test positivi/negativi dell'evidence packet e identità; focus/intera QA,
  diff-check, commit; review Codex. Nessun apply finché approvazione manca.

### Task 3 — Apply temporaneo, canary e sito; amministrazione Codex

**Files VPS consentiti:** nuova copia del solo browser sotto USERNS_BROWSER_ROOT;
unico nuovo USERNS_POLICY_FILE; nuovi stage/state/report privati. Nessuna modifica
a `/etc/apparmor.d/chrome`, `unprivileged_userns` o altre policy.
**Gate:** Davide approva questo piano e la sua applicazione temporanea. Review
codice Task1/2 verde; accesso recovery disponibile e seconda SSH funzionante.
Se recovery non è disponibile, fermarsi prima della policy, senza ripetere VNC
o installazioni alla cieca.

- [ ] Preflight readonly fresco: RAM/disco/servizi/unit fallite, sysctl1/1,
  parser/ABI, runtime hash. Registrare baseline nomi/modi delle policy caricate
  senza processi degli altri servizi. Rifiutare file o profilo con stesso nome
  già presente, target runtime già esistente non attestato, altro pilot attivo.
- [ ] Copia amministrativa del browser già sigillato, dopo confronto hash sorgente
  e controlli parent/tree. Directory nuova, niente overwrite e niente symlink;
  root:root, directory0555, file0444/eseguibili0555. Verificare inventario/hash
  dopo copia; pin headless sopra. Non copiare secret/Node/npm/snapshot nel runtime.
  Conservare l'origine privata658MiB; la copia aggiunge circa658MiB VPS e0R2.
- [ ] Preparare nuovi archive/SHA/argv da commit revisionato; hash local/remote
  byte-match. Nuovo runID/stage, niente `.git`, `wrangler.json` personale, env,
  credential; fakeWrangler da example. `prepare-chromium-reuse` nel DynamicUser.
  Sigillare sidecar dopo verifica amministrativa del nuovo manifest.
- [ ] Generare policy da renderer revisionato in stage root-owned; verificare
  hash e parser prima dell'installazione. Comando dry-run verificato dal manuale:

  ```js
  // Administrative runbook: trusted revision of renderer, no job JSON/argv.
  const policy = renderUsernsProfile();
  const dryRun = spawnSync('/usr/sbin/apparmor_parser',
    ['--skip-kernel-load', '--skip-cache'],
    { input: policy, encoding: 'utf8', shell: false });
  const names = spawnSync('/usr/sbin/apparmor_parser',
    ['--names', '--skip-kernel-load', '--skip-cache'],
    { input: policy, encoding: 'utf8', shell: false });
  if (dryRun.status !== 0 || names.status !== 0
    || names.stdout.trim() !== USERNS_PROFILE) throw new Error('PARSER_GATE_BLOCKED');
  ```

  Il runbook importa `spawnSync` da `node:child_process` e costanti/renderer
  revisionati, con env PATH fisso `/usr/bin:/bin`; attestare il parser host
  `/usr/sbin/apparmor_parser` root-owned, senza symlink non verificato.
  Primo comando exit0, secondo esattamente il solo nome USERNS_PROFILE;
  niente load/cache o tentativi su altri profili.
- [ ] Installazione atomica del solo file nuovo root:root0644, collisione =>STOP;
  caricare SOLO questo file con parser `--add --skip-cache`, non `--replace`,
  `service apparmor reload` o reload globale. Registrare policyhash/time,
  confrontare lista profili baseline più il solo nome previsto. Nessun sysctl.
- [ ] Canary una volta; Codex raccoglie osservazioni Task2 e metadati systemd.
  Attachment errato, nuove denial, timeout, sandbox fallita =>BLOCKED e rollback.
  Vietato broadening automatico. Solo dopo tutti i gatePASS sigillare evidence.
- [ ] Solo allora script pubblicoChromium in snapshotfixture via modalità nuova.
  Conservare FAIL di assert/screenshot come bug da analizzare, non ignorarli.
  Nessun WebKit/Worker/footer/visual aggiunto implicitamente a questa prova.
  Raccogliere report/log0600 con SHA/run/invocation ID e stato effettivo.
- [ ] **Fine prova o errore/interruzione:** fermare/esaurire solo unit/cgroup
  proprie, assicurarsi che nessun relativo processo sia vivo. Rimuovere dal
  kernel solo la nostra policy con parser `--remove --skip-cache` sul file
  hash-matched; spostare quel file fuori da `/etc/apparmor.d` nel proprio stage
  protetto come evidenza recuperabile. Nessuna cancellazione ricorsiva; runtime,
  state e log restano. Se remove fallisce: ROLLBACK_BLOCKED, avvertire subito,
  nessun reload globale/reboot/nuovo test per nascondere il problema.
  La disconnessione SSH non esegue magicamente questo rollback: Codex deve
  riprendere dalla seconda sessione/recovery prima di qualsiasi altro lavoro.
  Il file in `/etc/apparmor.d` potrebbe essere ricaricato al riavvio finché non
  viene archiviato: dichiarare il pilot chiuso soltanto dopo rimozione verificata.
- [ ] Verifica seconda SSH: sysctl1/1, profili baseline ripristinati,
  Docker/Tailscale/backup active, nessuna nuova unit fallita non spiegata.
  Reset-failed solo delle proprie unit dopo conservazione metadati, se necessario.
  Canary storicaPASS non autorizza futuri job dopo rimozione della policy.

### Task 4 — Chiusura documentale e limiti

**Files:** report Task0B, indice, README, nuovo report
`docs/qa/2026-10-13-qa05-apparmor-pilot.md` (creare solo dopo esecuzione), ledger.

- [ ] Scrivere esiti distinti: POLICY_LOCAL_TESTS, PARSER_DRY_RUN, PROFILE_ATTACH,
  NATIVE_CANARY, NATIVE_CHROMIUM_SITE, ROLLBACK. NOT_RUN resta NOT_RUN.
  Evidenze runtime non ancora presenti non vanno anticipatamente inventate.
- [ ] Report finale deve indicare se vecchi1400unit/build sucd0552a sono soltanto
  risultati storici; non attribuirli al nuovoSHA. Browser fixture non è prova
  dati/servizi produzione né accettazione Safari/device reali.
- [ ] Link raggiungibili dal README, diff-check e commit green. Nessun push,
  merge o pubblicazione. Aggiornare ledger con SHA, run/path e limite raggiunto.

## Criterio di completamento e stima

Task0C collaudato solo con attachment provato, canary e sito eseguiti realmente,
report fedele e rollback verificato. Un FAIL applicativo non blocca la produzione
delle evidenze, ma non certifica il sito; BLOCKED sicurezza vieta il sito.
QA05 permanente, WebKit, altre suite e gate umani restano aperti.

**Stima di lavoro: 3–5 ore**, basata su due moduli già esistenti da estendere,
guard/test/evidence, una review e una prova amministrativa con rollback. Non è
una promessa di runtime autonomo: incompatibilità attachment/namespace richiede
fermarsi e un nuovo piano, non tentativi per ore senza rendicontazione.

## Approvazione richiesta

Una sola decisione: autorizzare implementazione locale Luna6 → review Codex e
poi questa applicazione **temporanea** al solo browser QA, con rimozione finale.
Non autorizza policy persistente, altri browser, pacchetti OS o runner Mac-spento.

## Task 5 — Correzione osservatore e seconda canary, approvata14ottobre

**Checkpoint:** eseguita la singola seconda canary; renderingPASS,
SECURITY_UNVERIFIED/SITE_NOT_RUN/ROLLBACK_PASS. Codice revisionato e305test
locali PASS, ma requisito di classificazione completa **non soddisfatto sul
runtime reale**: Node ha comm MainThread, renderer ancora non identificato.
I checkbox seguenti descrivono i requisiti, non una certificazione retroattiva.
Serve decidere il metodo di osservazione prima di autorizzare altre prove.

Davide autorizza correzione locale Luna6/review Codex e una seconda canary
temporanea, stessa policy/pin/confini, poi sito SOLO con evidence completa e
rollback. Nessun retry aggiuntivo, download browser, pacchetto OS o protezione
disattivata. Runtime esistente riusabile soltanto dopo attestazione hash/tree.

- [ ] Tracciare l'osservatore operativo già esistente come
  `ops/qa/pilot/observe-canary.js`, con test `.test.js`; correggere campionamento,
  non riscrivere runner/builder/evidence o inventare marker. Nessun nuovo servizio.
- [ ] TDD: renderer con comm diverso ma argv type=renderer deve essere registrato;
  PID main in fase setup/root non deve essere certificato Node; PID fuori cgroup,
  invocation non corrispondente o metadata mancanti non produce prova. Errori
  di campionamento registrati solo per PID proprio/codice/stadio, mai silenziosi
  né raw argv/env/file esterni. Nessun filtro basato sul solo comm Chromium.
- [ ] Read solo PID della unit e invocation attese, inclusi figli nel suo cgroup;
  parsing in memoria dei soli flag ruolo/binario previsto. Conservare namespace
  user/net, UID/map, NoNewPrivs/Seccomp/profile e tempi; nessun accesso credenziali
  o processi altrui. Gli stessi guard root/packet byte-match del vecchio observer
  restano; import del modulo non esegue CLI o subprocess (test nonroot).
- [ ] Mantenere output wx/root600 nella sola stage di questo run; canary/site
  non diventano securityPASS dall'osservatore. Focus e suite QA senza nuovi skip,
  commit intended, root review; non tracciare scratch originale o report agente.
- [ ] Codex: nuovo run/stage/state e SHA archive attestati, riuso runtime senza
  redownload; nuovo preflight e seconda SSH. Caricare la sola policy immutata,
  una sola canary, attestare renderer reale oppure UNVERIFIED. Sito solo dopo
  proof fd-safe root444, ancora policy loaded. Rollback in ogni caso, reportMD
  locale/VPS privato e indici aggiornati, nessun push/deploy.

## Task 6 — Identità eseguibile e campioni sconosciuti, solo locale

**Checkpoint completo locale:** codice `7f69f1f`, review Codex; 324QA PASS/
zero skip, suite progetto1498PASS/3skip condizionali preesistenti. Nessun SSH,
nuovo collaudo o policy applicata. Renderer VPS UNVERIFIED e sito NOT_RUN.
[Verifiche e limiti](../../qa/2026-10-14-qa05-observer-local-review.md).

**Autorizzazione14ottobre:** Davide approva correggere il campionamento senza
dipendere dai nomi e verificarlo localmente. Un solo Luna6 medium, review Codex.
**NON autorizzati:** terza canary, SSH/provisioning, caricamento policy, suite
sito VPS, bypass del gate evidence, modifiche ai backup o push/deploy.

**Files:** modificare soltanto `ops/qa/pilot/observe-canary.js` e relativo
`.test.js`; documentazione e ledger aggiornati da Codex. Nessuna dipendenza.
**Spec:** difetto accertato e limiti nel
[report seconda canary](../../qa/2026-10-14-qa05-second-canary.md).
**Interfaces:** mantenere `parsePacket`/`observeCanary(overrides={})`, output
`{startedAt,finishedAt,hostNet,result,observations,errors}` e campi già esistenti.
I campioni diagnostici non sono prove amministrative e non autorizzano il sito.

### Review focus

1. Node con comm MainThread, ma executable corretto, non deve essere perso.
2. argv0 riscritto non deve nascondere un renderer dal binario fissato.
3. Qualsiasi PID proprio non riconosciuto deve restare visibile come unknown,
   senza diventare Node/browser/renderer e senza perdere metadati disponibili.
4. PID fuori cgroup, setup root ed executable estraneo non devono essere
   attribuiti al runtime atteso; errori e output non devono esporre segreti.
5. La regressione va provata nel classificatore reale, non soltanto in un mock
   che replica la vecchia assunzione. Nessun test privilegiato o nuovo skip.

- [ ] **Step1 RED:** aggiungere test integrati attraverso `observeCanary` per
  MainPID nonroot con comm MainThread/executable Node corretto; argv0 arbitrario
  con `/proc/pid/exe` esatto e `--type=renderer`; altro executable con stesso
  flag deve restare unknown. Usare fixture con aspettative letterali.
  Eseguire focused test prima del codice e registrare i fallimenti attesi.
- [ ] **Step2 GREEN:** usare `stat('/proc/<pid>/exe')` per l'identità del file
  eseguibile, non comm/argv0 né un path sensibile ai bind mount. Prima del
  lancio acquisire le identità `{dev,ino}` con `stat` di
  `path.join(stageRoot, 'runtime/bin/node')` e `USERNS_BROWSER_EXE` dal modulo
  già presente; richiedere file regolari e confrontare entrambe le proprietà.
  `stat` è iniettabile come le altre dipendenze, nessuna identità è persistita.
  Se un'identità attesa non è acquisibile o non è un file regolare, rifiutare
  prima di spawn con errore fisso nonsecret; non degradare il pin mancante
  silenziosamente a null. Leggere status una volta per PID e usare la stessa
  snapshot per classificazione UID e metadata campionati.
  Per Node richiedere anche MainPID e UID nonroot validi; setup
  root o omonimo estraneo => unknown. Flag `--type` letto in memoria solo dal
  binario Chromium atteso; whitelist ruoli attuale invariata.
- [ ] **Step3 raccolta completa:** non scartare i PID membri del cgroup perché
  non riconosciuti. Emettere `type: 'unknown'` più `classificationReason` da
  enum fisso (esempio `unrecognized-executable`, `unrecognized-role`,
  `node-not-main-or-nonroot`, `executable-unavailable`), con gli stessi metadata
  UID/NoNewPrivs/Seccomp/profile/namespace disponibili. Non salvare comm, path
  executable, argv, environ o testo errori. Un errore exe va annotato
  `{pid,stage:'exe',code}` e permette metadati unknown se ancora disponibili;
  processo scomparso negli altri stadi => errore sicuro, nessun campione falso.
  Leggere membership prima di qualsiasi metadata; invocation valida HEX32,
  fissata alla prima osservata e senza campioni da invocation successive.
- [ ] **Step4 negativi:** test per executable estraneo/flag unknown, MainPID
  root, PID Node non-main, exe EACCES, ENOENT, invocation cambiata, PID fuori
  cgroup mai letto oltre membership, assenza segreti/output wx0600/import
  senza side effect. In aggiunta prova nonroot su filesystem locale reale
  con due file distinti e un alias symlink: `stat` alias ha stessa dev/ino,
  altro file no; passarli al classificatore reale tramite `observeCanary`.
  cmdline a delimitatori NUL e fixture literal MainThread. Nessun nuovo
  adapter pubblico che produca securityPASS.
- [ ] **Step5 verifica:** focused GREEN poi suite
  `node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js` una
  volta e `git diff --check`. Commit solo i due file intended dopo GREEN;
  report RED/GREEN in scratch ignorato, nessun force-add. Se la sandbox blocca
  Git/esecuzione, riportare il limite a Codex, senza indebolire test/protezioni.
- [ ] **Step6 review Codex:** riesaminare spec/qualità e verificare suite;
  aggiornare documenti con LOCAL_VERIFIED, renderer VPS ancora UNVERIFIED e
  sito NOT_RUN. Nessun altro tentativo implicito. Conservare artefatti/ledger.

## Task 7 — Collaudo nativo approvato il15ottobre: checkpoint UNVERIFIED

Davide approva una sola canary con il codice revisionato, stessa policy,
protezioni e rollback; sito solo dopo tutti i gate reali. Amministrazione Codex,
nessuna nuova implementazione o agente aggiuntivo necessario.

- [x] Preflight fresco, seconda SSH, snapshot e parametri byte-match;
  runtime riutilizzato, preparePASS,324QA localiPASS/zero skip.
- [x] Policy invariata e una sola canary effettivamente avviata: renderingPASS.
  Primo blocco amministrativo ownership prima di spawn, rollback e metadata
  preservati; proprietà packet corretta senza cambiare il guard.
- [ ] Gate renderer: non superato.282campioni nella finestra,8PID, Node
  riconosciuto ma7Chromium classificati browser. Namespace separati osservati,
  ruolo renderer non attestato. Nessuna evidence fabbricata, sito NOT_RUN.
- [x] Rollback e baseline116 esatti, seconda SSH e servizi/protezioni invariati.
- [ ] Rivalutare la fonte dei ruoli prima di altri collaudi; nessuna quarta
  canary né modifica del gate autorizzata implicitamente. Non dichiarare Task0C
  completo o pipeline Mac-spento pronta. Conservare report e artefatti.

[Report e limiti](../../qa/2026-10-15-qa05-third-canary.md).

Il seguito proposto è nel [piano CDP/kernel](2026-10-15-qa05-cdp-process-roles.md):
Task1 e Task2 completati e revisionati localmente,394QA PASS/zero skip e
1570test progetto PASS/3skip preesistenti. [Review locale](../../qa/2026-10-15-qa05-cdp-task2-review.md).
Nessun altro apply o canary implicito: questo piano storico resta aperto sul
gate renderer nativo e sul sito, con le prove e i rollback già registrati.
