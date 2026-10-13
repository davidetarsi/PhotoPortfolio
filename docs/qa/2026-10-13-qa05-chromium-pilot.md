# QA05 Task0B — Chromium privato, canary sandbox e gate

**Stato: REVIEWED_LOCAL / DOWNLOAD_PASS / CANARY_BLOCKED / SITE_NOT_RUN.**
Il13ottobre Davide ha autorizzato Chromium privato e test sandbox/sito, senza
pacchetti OS globali, modifica AppArmor/sysctl o disattivazione della sandbox.
Backup R2 rimandato; non è il gate di questa canary.

## Codice e review

Un implementatore Luna6, review Codex: `e9ba415` + fix `34605ba`. Solo quattro
file: helper Chromium/test e builder sandbox/test; prodotto, dipendenze,
schema/runner unit/build invariati. Preparazione/canary/sito sono modalità CLI
fisse, stessa identità run/SHA e DynamicUser/RootDirectory del pilot precedente.
Test adapter non serializzabili confinati alle funzioni, non accettati dalla CLI.

Review ha corretto: probe incompleto che poteva accettare path vuoti, marker
symlink/non regolari, revisioni/path executable non stretti, timeout che poteva
mascherarsi da PASS e test mancanti sulle branche positive/negative. Root:
`node node_modules/vitest/vitest.mjs run --config vitest.qa.config.js`,
**26 file, 253 test PASS, 8,70s**, diff-check. Focus Luna39PASS; la precedente
suite generale Mac fallita non era il comando QA richiesto e non è presentata
come regressione risolta o baseline verde. Nessun fix del prodotto introdotto.

Il modulo misura260righe, lieve superamento della soglia orientativa250 dovuto
ai guard della review, accettato senza ulteriori split/refactor. Il codice non
verifica da solo la provenienza Git senza `.git`: controller esterno attesta SHA,
archive e byte-match. Hash browser è inventario osservato, non firma vendor.

## Prova reale

Preflight **13ottobre01:11:59 Europe/Rome** (12ottobre23:11:59UTC): RAM disponibile
4924MiB, disco114267MiB; Docker/Tailscale/backup locale attivi, nessuna unit
fallita/altro pilot. Librerie Chromium verificate tramite soname reali; userns
clone consentito, AppArmor restricted-unprivileged-userns attivo. Nessun cambio.

- RunID `d1ef9a74-3bac-4619-a1e6-15cdec4ff4ce`.
- Source SHA `34605baa6513d1eacbfc1ff44d0b1cc83b05a7ad`.
- Stage `/var/tmp/portfolio-qa-pilot.79fgQz7z`, nuovo e root:root0700.
- Archive commit meno `wrangler.json`, SHA256
  `53ceaebbc0948df773289a5a8911be44b03dfd5b0bfa1b6f92eaf541e936f732`.
- Byte-match helper locale/remoto:
  `cc2b7adb8ebdbb4afa147d2dd1bea695fefdefacbaa1913b180d235eeb8e718f`;
  builder `7e3a810ba4f4a74d704de6ff42db9a8de00bac1cbcfd2237905e7400a7dcf25b`.
- Preparazione reale **PASS**, 26,963s. Npm senza hook e Playwright1.63.0 dal lock:
  `install chromium --no-remove --no-progress`, nessun install-deps/with-deps/npx
  remoto/browser branded globale. Chromium e headless-shell revision1243.
- Browser658MiB soltanto sulla VPS, nella StateDirectory privata. Runtime/cache
  restano esclusi dai futuri backup R2 secondo la policy, non occupano R2 ora.
  Nessun secret, upload o contatto con API del sito/produzione.
- Browser e manifest sigillati root-owned, directory0555/file0444 oppure0555
  per eseguibili; niente symlink. Canary con entrambe le viste browser readonly,
  uid non-root, PrivateNetwork, NoNewPrivileges e sandbox Chromium=true condivisa.
- Canary **BLOCKED**, exit2, 2,939s: processo Chromium avviato PID455775, terminato
  SIGTRAP con **No usable sandbox**. Nessuna pagina/screenshot canary prodotto,
  nessuno script sito eseguito. Suggerimenti di bypass nei log non eseguiti.

## Causa verificata, non soltanto ipotesi

Audit kernel strettamente correlato a timestamp/PID del browser:

```text
23:37:36 UTC: pid455775 chrome-headless, operation=userns_create,
profile=unconfined -> target=unprivileged_userns (AUDIT)
23:37:36 UTC: pid455777 chrome-headless, operation=capable,
profile=unprivileged_userns, capability21(sys_admin) DENIED
```

`kernel.apparmor_restrict_unprivileged_userns=1` e
`kernel.unprivileged_userns_clone=1` invariati; unit RestrictNamespaces=no.
AppArmor nega le capacità necessarie dentro il namespace del browser. Non è
un bug dimostrato del sito, né una mancanza di chiavi R2/backup. La
[documentazione Chromium](https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md)
descrive questo vincolo Ubuntu e opzioni selettive; non autorizza ad applicarle.

Gli artefatti privati sono in
`/var/lib/private/portfolio-qa-pilot-d1ef9a74-3bac-4619-a1e6-15cdec4ff4ce/`:
`chromium-prepare.json/log`, `chromium-canary.json/log`, snapshot/dipendenze/cache.
Il log contiene diagnostica della sola canary, nessun dato di produzione.

## Gate e prossimo passo

Non procedere al sito senza canary PASS reale. AppArmor è una scelta di sicurezza
nuova: occorre approvazione e piano del profilo mirato al runtime QA immutabile,
con matching del binario verificato, nessun wildcard su directory scrivibili,
test/rollback e audit. Non disattivare protezioni globali, non usare --no-sandbox,
non installare helper SUID o modificare profili preesistenti implicitamente.
Modifiche di sistema non sono già autorizzate dal semplice via libera al browser.

Davide ha autorizzato la **preparazione del piano** successivo:
[Task0C — eccezione mirata e temporanea](../superpowers/plans/2026-10-13-qa05-chromium-apparmor.md).
Audit readonly13ottobre10:12:29 Europe/Rome conferma AppArmor4.0.1/ABI4,
systemd255 e restrizione1; nessuna modifica. Il piano propone copia root-owned
versionata, attachment esatto headless-shell, osservazione sandbox e rimozione
della policy a fine prova. Implementazione e apply ancora da approvare; canary
e sito non sono stati ritentati.
La policy proposta supera il parser host con `--skip-kernel-load --skip-cache`;
compilazione/nome verificati senza file, cache o kernel load. Questo non prova
che l'attachment nel pilot funzioni.

Restano validi i risultati precedenti unit1400PASS/3skip e buildPASS sucd0552a;
non sono rieseguiti né invalidati da questo blocco ambientale. WebKit/footer/
readiness/Worker, baseline visuali, QA08 e accettazione umana restano aperti.
Nessun push/merge/deploy, timer/servizio permanente, reboot o modifica ai servizi.

Aggiornamento successivo: il
[collaudo Task0C approvato](2026-10-13-qa05-apparmor-pilot.md) ha verificato
attachment AppArmor e rendering, senza completare la prova renderer/sito.
La policy temporanea è stata rimossa. Questo report conserva il BLOCKED storico
Task0B, non descrive una nuova canary fallita dopo l'eccezione.
