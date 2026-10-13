# QA05 Task 1 — Report

## Esito

Implementato il contratto locale per l'eccezione AppArmor Chromium. Aggiunto il renderer puro con policy esatta e pin fissi; il builder espone le tre modalità concordate mantenendo quelle precedenti. `prepare-chromium-reuse` prepara solo snapshot/npm, attesta l'inventario Chromium 1243 contro `browsers.json`, verifica il runtime fisso root-owned/read-only e l'hash headless-shell, quindi crea un manifest nuovo con runID/SHA e provenienza attuali. Canary e sito userns terminano `BLOCKED` finché Task 2 non fornisce il gate di evidenza.

Nessuna esecuzione Chromium nativa, SSH, apply policy, installazione o modifica OS è stata eseguita.

## RED

Comando:

```text
node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js ops/qa/pilot/apparmor-policy.test.js ops/qa/pilot/sandbox.test.js ops/qa/pilot/chromium.test.js
```

Risultati osservati prima dell'implementazione:

- `sandbox.test.js`: fallimento atteso `Cannot find module './apparmor-policy.js'`.
- Dopo l'aggiunta dei test CLI: 3 test falliti attesi, uno per ciascuno dei nuovi mode rifiutati come `Invalid Chromium pilot mode`.

## GREEN

Focus finale:

```text
node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js ops/qa/pilot/apparmor-policy.test.js ops/qa/pilot/sandbox.test.js ops/qa/pilot/chromium.test.js
```

Output: `Test Files 3 passed (3); Tests 66 passed (66)`.

Suite QA completa, eseguita una volta prima del commit:

```text
node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js
```

Output: `Test Files 27 passed (27); Tests 280 passed (280); Duration 8.99s`.

`git diff --check`: nessun errore.

## Self-review

- Il renderer produce solo il profilo `portfolio-qa-chromium-1243`, con attachment letterale all'headless-shell e sola regola `userns,`; nessun wildcard, profilo unconfined del servizio, opzione `AppArmorProfile`, capability aggiuntiva o funzione privilegiata.
- Gli antenati del runtime richiedono root, percorso canonico e assenza di scrittura group/world (0755 accettato); il tree e il binario richiedono root e nessun bit di scrittura. Symlink, file speciali, file writable/nonroot, revisione non pinned e hash differente bloccano la preparazione.
- L'interfaccia CLI continua ad accettare solo mode, runID e SHA. I path/profilo/command/environment aggiunti sono respinti. Gli override runtime/hash esistono soltanto negli adapter di test e non sono parametri CLI.
- Le modalità esistenti mantengono il comportamento attuale. La nuova canary e il nuovo sito restano intenzionalmente bloccati fino a Task 2; il launch/AppArmor attachment live non è dimostrato da questi test.
- Nessuna operazione è stata effettuata su `/opt`, `/etc/apparmor.d` o sulla VPS.

## File previsti

- `ops/qa/pilot/apparmor-policy.js` e `apparmor-policy.test.js`
- `ops/qa/pilot/sandbox.js` e `sandbox.test.js`
- `ops/qa/pilot/chromium.js` e `chromium.test.js`
