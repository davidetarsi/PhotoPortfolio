# QA05 — Task2 CDP/kernel: integrazione locale

## Perimetro e provenienza

Davide autorizza il passo locale successivo alla correzione della fixture visuale: un Luna6 medium implementa il Task2 del [piano CDP/kernel](../superpowers/plans/2026-10-15-qa05-cdp-process-roles.md), Codex revisiona e verifica. Base codice `c660260`, branch personale `codex/personal-autonomous-prep-2026-10-05`, worktree `personal-autonomous-prep`; template e checkout staging esclusi.

Il [Task1](2026-10-15-qa05-cdp-task1-review.md) aveva già verificato la fattibilità CDP su Chrome155 Mac. Questo lavoro non ripete il probe e non verifica Chromium153 Linux. Nessun SSH, nuova canary, AppArmor, installazione, push, merge o deploy.

## Implementazione e review

- Il ruolo Chromium non deriva più da `comm` o `cmdline`: il kernel identifica l'eseguibile, CDP dichiara i ruoli. Il binario Chromium rimane `type:unknown`, `executableKind:chromium`, `classificationReason:role-not-attested` nell'osservatore.
- L'osservatore mantiene solo campioni del proprio cgroup/invocation, con identità kernel stabile prima/dopo e metadata ridotti. `parseKernelProcessIdentity` estrae campo22 di stat e NSpid da status, senza restituire testo grezzo. Status è letto una volta; membership e start time ricontrollati alla fine. Errori o cambi di identità non diventano campioni attribuiti.
- La sola canary userns allega lo snapshot CDP al report di rendering. La raccolta CDP non produce evidence amministrative e il suo fallimento non trasforma un rendering riuscito in securityPASS.
- Il correlatore è puro, usa solo osservazioni già raccolte, richiede campioni stabili prima/dopo la query e può restituire soltanto `CANDIDATES` o `UNVERIFIED`. Nessun mapping euristico dei PID o accesso `/proc` guidato dai dati CDP.
- I vecchi report privi di identità stabile e snapshot CDP restano non verificati. Gate evidence, reader fd-safe e `runChromiumUserns` originali sono invariati nel diff.

La review Codex ha riprodotto quattro falsi candidati nella prima versione:
metadata Node mancanti, start time zero, NSpid malformati e un PID Node con
identità intermedia diversa ma riclassificato `unknown`. Lo stesso Luna ha
corretto la validazione comune e l'aggregazione di tutti i campioni del PID
Node, senza scartare quelli divenuti unknown/root o non più MainPID.
La verifica indipendente del correlatore dopo i fix accetta la fixture valida
e respinge cinque mutazioni, inclusa la perdita di MainPID a start time uguale.
Il risultato negativo conserva soltanto codici fissi; nessuna lettura `/proc`
o altro I/O viene avviato dal correlatore.

## Stato e verifiche

| Verifica | Risultato |
|---|---|
| Baseline QA fresca | 29 file,356 PASS,zero skip,9,38s |
| Luna, RED prima del codice | Observer,canary e API parser/correlatore; poi ulteriori RED sui falsi candidati |
| Luna, QA finale | 29 file,394 PASS,zero skip |
| Codex, correlatore indipendente | Baseline valida e5negativi PASS |
| Codex, review spec/qualità | Sei file previsti; nessun cambio a gate/evidence o altre modalità |
| Codex, QA finale indipendente | 29 file,394 PASS,zero skip,9,36s;exit0 |
| Codex, suite generale finale | 180 file,1570 PASS,3 skip preesistenti,54,45s;exit0 |
| Codex, resoconto storico senza CDP | UNVERIFIED/INVALID_ROLE_SNAPSHOT, nessuna integrazione di dati mancanti |

Il run QA387PASS è intermedio, precedente agli ultimi fix; non è l'esito finale.
Luna ha avviato una suite generale senza conservarne il session ID/exit code:
quel tentativo resta `PROJECT_RUN_UNVERIFIED`, non viene contato come PASS.
Codex ha completato la suite generale indipendente sul codice finale. Il report di
dettaglio dell'implementatore è nella workspace SDD ignorata del piano,
`task-2-report.md`. I conteggi QA/progetto si sovrappongono e non vanno sommati.

Gli skip sono invariati: landing template quando esiste `custom/` e due test
HTTP preview opt-in non abilitati. Nessuno skip nuovo. `git diff --check` verde;
commit codice `d3d8553`. Nessun build necessario: modificato solo codice QA,
non sito o dipendenze. Review spec/qualità e verifica finale concluse.

La verifica sul resoconto storico usa soltanto run/SHA/invocation/tempi già
pubblicati nel report della terza canary, senza inventare `processRoles`,
start time o NSpid. Non rilegge né replica i282campioni originali: dimostra
solo che l'assenza dello snapshot CDP impedisce candidati anche prima di
considerare i campioni. L'assenza di identità kernel è coperta separatamente
dai negativi sintetici.

## Limiti e passo successivo

**Stato finale: TASK2_COMPLETE / CODE_REVIEWED_LOCAL / NATIVE_NOT_RUN.**
I candidati sono una correlazione di identità, non un controllo di sicurezza:
il correlatore non certifica profilo atteso, Seccomp/NoNewPrivs, isolamento
user/net namespace, policy caricata o integrità amministrativa dei suoi input.
Restano verifiche indipendenti obbligatorie prima dell'evidence.
La [terza canary storica](2026-10-15-qa05-third-canary.md) resta renderer
UNVERIFIED e sito NOT_RUN; nessuna sua prova viene completata retroattivamente.
Una futura singola prova nativa richiede approvazione separata, preflight,
seconda SSH/recovery, SHA e pacchetti attestati, osservazione amministrativa
indipendente e rollback. Nessuna evidence root444 viene prodotta localmente.

Restano aperti QA04/offsite, runner permanente, QA06–08 live e gate umani:
design/contenuti; dominio/rotte e privacy; prove reali sui dispositivi;
bucket/protezioni, eventuale migrazione e staging.
