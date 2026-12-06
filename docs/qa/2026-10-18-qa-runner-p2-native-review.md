# P2 native binding — implementazione locale

Stato: candidato locale revisionato da Codex; accettazione nativa VPS aperta.
Il controller UUID-only, il context protetto, l'adapter systemd/cgroup e una unit
candidata sono nel worktree; nessuno di questi file è stato installato o avviato.
Controller e worker appartengono alla stessa `portfolio-qa.slice` con limite
aggregato CPU 200%, RAM high 2 GiB / max 3 GiB e 256 task; i cap di fase restano
anche sui worker.

Il context richiede policy, activation, readiness QA04, runtime pin e cache
pre-seed root-owned. Il digest copre gli argv completi prepare/test. La cache
deve essere non vuota e legata al lockfile del commit richiesto; prepare resta
offline-only. Gli errori di identità, setup, polling o readiness non sono
convertiti in PASS. La barriera del worker viene pubblicata soltanto dopo la
registrazione della receipt e l'identità nel controller.

Review round 1 ha corretto unit, cache copy e slice. Il covering aggiornato è di
5 file / 38 test PASS / exit 0; questo esito non chiude Task 2. Output e hash
sono nel report:
[`task-2-report.md`](../../.superpowers/sdd/2026-10-18-qa-runner-p2-native/task-2-report.md).
Il test usa filesystem/processi simulati dove previsto e non è prova di
compatibilità sull'host VPS, dell'efficacia systemd/cgroup o dell'egress. Non è
coperto localmente l'end-to-end `runNativeController → coordinateRun →
nativeAdapter` con servizi e percorsi reali; resta per collaudo VPS dopo i gate.

Codex ha verificato sorgenti, test e correzioni; tutti i 20 hash codice/template
e dipendenze nel report coincidono. Round2 ha corretto i permessi degli intermedi
jail con umask0077: i 9 test adapter sono stati riconfermati (exit0,20:35:32).
Non si sommano ai 38 precedenti. Nessuna riesecuzione duplicata da Codex; gli
aggiornamenti successivi sono documentali. La review approva il codice candidato,
non certifica kernel, installazione o un'esecuzione del sito.

NEXT: [pilot temporaneo Chromium P3](../superpowers/plans/2026-10-18-qa-runner-p3-chromium-pilot.md), prima preflight e packet revisionato. Per l'attivazione permanente restano BLOCKED: readiness QA04, account e ownership
reali, pin/provenienza runtime/cache/source, installazione e test osservativi
nativi restano da verificare separatamente. Non dichiarare P2 operativo chiuso;
P3/P4 e i gate umani del sito restano aperti.
