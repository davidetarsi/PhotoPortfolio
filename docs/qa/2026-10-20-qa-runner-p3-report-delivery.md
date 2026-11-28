# P3 — ricevuta di consegna del report sulla VPS

Il20ottobre2026 Davide ha autorizzato il trasferimento del solo report Markdown
nella directory evidence privata già esistente. Luna6 ha eseguito la copia;
Codex revisiona comando, ricevuta e concordanza con il file locale senza
duplicare accessi SSH o test.

## Consegna

- Sorgente: [report P3 del19ottobre](2026-10-19-qa-runner-p3-chromium-pilot.md).
- Destinazione sulla VPS Netcup tramite SSH/Tailscale, alias `vps`, utente
  `davide`: `/var/tmp/qa05-p3-upload.a0dec920/evidence/2026-10-19-qa-runner-p3-chromium-pilot.md`.
- Preflight read-only exit0: directory canonica non-symlink,1000:1000/0700;
  target assente. Copia esclusiva con `O_EXCL|O_NOFOLLOW`, senza sudo.
- Ricevuta dopo rilettura: `COPIED_AND_READBACK_VERIFIED`, SSH exit0,
  7315byte,1000:1000/0600, file regolare con un solo link.
- SHA256 locale e remoto concordante:
  `4e39a05add833a239e74ca75694802435699701a66a7d3c8e84073cecf1c1e16`.
- Nessun altro file trasferito, nessuna modifica al manifest dei22artefatti,
  nessuna installazione, test, profilo, cleanup, push o deploy.

Il report copiato è una snapshot immutata del checkpoint19ottobre: il paragrafo
che descrive il precedente consenso mancante è storico e viene superato da
questa ricevuta. La ricevuta è solo locale/versionata, non un secondo payload
trasferito. I JSON e gli screenshot già raccolti restano nella stessa evidence.

## Stato dei lavori

La consegna Markdown è chiusa. Non cambia gli esiti del pilot: canary/isolamento
PASS, sito FAIL, aggregato UNVERIFIED, rollback/postflight PASS.
Restano diagnosi preview/scroll, QA04 e attivazione permanente P2, altri moduli
P3 e prova P4 di disconnessione. Nessun test è in esecuzione.

Promemoria aperti: design/contenuti; dominio/rotte e privacy; prove reali sui
dispositivi; bucket/protezioni, eventuale migrazione e staging.
