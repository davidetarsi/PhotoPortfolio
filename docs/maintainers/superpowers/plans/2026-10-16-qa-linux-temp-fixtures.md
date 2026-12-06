# QA — fixture temporanee portabili macOS/Linux

**Goal:** correggere i 20 errori ENOENT osservati nel pilot VPS sul candidato
`93a05af49cc8281149b99553c0e144fd2e44a706`, senza cambiare assertion o prodotto.
**Authority:** spec QA autonoma e contratti QA01; collaudo richiesto da Davide,
operazioni a un solo Luna 6, review Codex. Nessun nuovo intervento remoto qui.
**Architecture:** directory temporanea del sistema risolta al percorso canonico;
riusare mkdtemp e cleanup esistenti. Nessun helper condiviso aggiuntivo necessario.

## Global Constraints

- Solo i tre file di test elencati sotto; niente codice prodotto, runner, nuove
  dipendenze, skip, timeout, allowlist o modifiche ai controlli di sicurezza.
- Usare `os.tmpdir()` e `realpath()` prima di costruire le directory temporanee:
  su macOS il percorso può contenere antenati symlink, su Linux `/private/tmp`
  non è garantito. Non creare `/private/tmp` per adattare l'host ai test.
- I test di rifiuto symlink devono continuare a esercitare symlink reali, con
  target esistente della fixture o temp canonica; non eliminare tali assertion.
- Evidenza RED: run VPS precedente, 20 assertion fallite nei tre file con ENOENT.
  GREEN locale non equivale a nuovo PASS Linux; pilot remoto distinto e candidato
  aggiornato necessari dopo commit e review. Nessun SSH, push, install o cleanup
  esterno; preservare tutti gli artefatti del primo pilot.

## Review Focus

- Nessuna dipendenza macOS residua nei tre file o indebolimento dei test.
- Temp canonica e cleanup solo di directory create dal singolo test.
- Esiti focalizzati dichiarati locali, non attribuiti alla VPS.

### Task 1 — Correggere le tre fixture e verificare localmente

**Files:** `scripts/qa/performance/run.test.js`,
`scripts/qa/pipeline/report.test.js`, `scripts/qa/quality/report.test.js`.

- Leggere i tre file e il report pilot corrente; non rilanciare l'audit.
- Sostituire tutte le basi `/private/tmp` per mkdtemp con temp di sistema canonica.
  Importare os/realpath dove mancanti. Aggiornare anche il target symlink hardcoded
  del test performance a un target reale portabile, preservandone il rifiuto.
- Eseguire i tre file con Vitest, un worker; nessun test generale o build richiesti
  perché cambiano soltanto fixture. Riportare comando/esito e eventuali limiti.
- Cercare residui `/private/tmp` nei tre file, controllare diff e whitespace.
- Consegnare report nel workspace SDD del piano; nessun commit autonomo. Codex
  revisiona e committa la correzione prima di preparare un nuovo pilot Linux.

**Completion:** correzione mirata revisionata con test locali verdi; primo pilot
VPS resta FAIL storico e nuovo collaudo Linux ancora da eseguire.
