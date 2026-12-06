# QA05 Task6 — Osservatore corretto e verificato localmente

**LOCAL_QA_PASS / NATIVE_RENDERER_UNVERIFIED / SITE_NOT_RUN.**

Davide ha approvato soltanto la correzione locale dell'osservatore, con un
Luna6 medium e review Codex. Nessun accesso SSH, terza canary, caricamento
AppArmor, modifica al gate evidence, backup, push o deploy in questo passo.
La [seconda canary](2026-10-14-qa05-second-canary.md) rimane un risultato
storico incompleto: questa correzione non la certifica retroattivamente.
Commit codice revisionato: `7f69f1fb41454e0a4bad6294766582ff5dcc0c1b`.

## Correzione

L'identità dei processi deriva dai metadata del file `/proc/<pid>/exe`,
confrontando device e inode con Node e Chromium attesi in sola lettura.
`comm=MainThread`, argv0 e alias dei bind mount non controllano più il
riconoscimento. Prima del lancio entrambe le identità attese devono essere
disponibili e corrispondere a file regolari; altrimenti nessun job parte.

Node richiede anche MainPID systemd e quattro UID interi nonroot. Una sola
snapshot status alimenta classificazione e metadati, evitando due letture
incoerenti. Per Chromium, `--type` viene parsato in memoria soltanto dopo il
confronto dell'identità eseguibile. I PID propri non riconosciuti restano
campioni `unknown` con motivo a enum fisso; gli errori conservano solo
PID/stadio/codice. InvocationID è fissato alla prima esecuzione osservata e
il campionamento si chiude se cambia. Nessun argv/environ o percorso executable
viene salvato nei campioni. Output diagnostico non significa securityPASS.

## Test e review

Baseline Codex: 28 file / 305 test QA PASS, zero skip, 9,42 s.
Il primo tentativo Luna aveva un errore permessi della cache Vite, non un RED
applicativo; la verifica è poi avvenuta come utente Mac nonroot con escalation
dei soli permessi sandbox. Nessun sudo o test privilegiato.

- RED corretto osservato da Luna: 4 fallimenti / 6 passaggi sui comportamenti
  mancanti; focused iniziale GREEN21, suite QA318.
- Review Codex: rifiutati fallback silenzioso dei pin non disponibili e doppia
  lettura status Node. Correzione dallo stesso agente: RED7/20, GREEN27/27.
- Verifica indipendente finale Codex:
  `node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js`,
  **28 file / 324 test PASS, zero skip, 9,45 s**.
- `node --check` di entrambi i file e `git diff --check`: PASS.

I test coprono MainThread, argv0 riscritto, executable/ruoli sconosciuti,
setup root e UID malformati, inode uguale su device diverso, pin assente/nonfile,
EACCES/ENOENT, PID esterno, cambio invocation, output privato senza segreti.
Un test usa veri file locali e un alias symlink attraverso `observeCanary`:
non soltanto metadata stat simulati. I processi/cgroup Linux restano fixture,
non una nuova prova del renderer reale.

Suite generale Codex: `npm test -- --maxWorkers=2`, **179 file / 1498 test PASS,
3 skip, 92,23 s**, exit0. I tre skip sono già condizionali e non aggiunti da
Task6: default landing quando custom/ è presente (`src/core/custom-slots.test.js`)
e i due test HTTP preview opt-in (`scripts/projects-preview.integration.test.js`,
`RUN_PROJECTS_PREVIEW_HTTP` non abilitato). Questa suite include i test QA:
non sommare1498+324 come fossero prove disgiunte. I log upload/capture riguardano
fixture e scenari negativi, non invii ai bucket o baseline visuali reali.
Non confonderla con la suite browser sulla VPS, che è NOT_RUN.
La review è limitata al diff Task6, non riapre tutti i precedenti piani.
Scratch e artefatti delle prove sono conservati; il commit dei due file viene
eseguito da Codex perché la sandbox dell'agente non consente l'indice Git.
Questo nuovo report è soltanto locale: non è stata eseguita una copia SSH sulla
VPS durante il task autorizzato local-only.

## Prossimo gate

Per verificare il runtime reale serve autorizzare un nuovo collaudo circoscritto
con commit revisionato, preflight, stessa policy/protezioni e rollback.
Nessuna evidence può essere costruita dai soli test locali o da campioni unknown.
Il sito parte soltanto dopo tutti i gate originari provati nel nuovo run.
QA05 permanente, QA04 offsite, QA06–08 live e gate umani H1–H5 restano aperti.

Riferimenti: [piano Task6](../superpowers/plans/2026-10-13-qa05-chromium-apparmor.md),
[runbook aggiornato](../operations/qa-chromium-apparmor.md),
[indice corrente](../roadmaps/2026-10-11-autonomous-qa-execution-index.md).
