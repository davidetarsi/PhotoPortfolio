# Report Task 1 — baseline sicurezza R0 personale

## Esito

Implementazione locale completata sul branch `codex/personal-r0-security-baseline`, a
partire dalla baseline `7f5a7f393dddcb6f96a43d12a8708599b764bdf2`. Il rollout live resta
intenzionalmente fuori da questo task. `wrangler.json` reale è rimasto invariato; non sono
stati eseguiti deploy, push, Terraform apply/import/destroy o accessi a secret/dati reali.

## RED / GREEN

Le modifiche sono state guidate dai test: prima sono state aggiunte asserzioni che
fallivano sulla baseline, poi è stata introdotta l'implementazione e rieseguita la suite.

- **RED — storage privato:** test contatto/admin fallivano perché i messaggi usavano il
  bucket foto o mancava il bucket dedicato. **GREEN:** `MESSAGES_BUCKET` è l'unico binding
  usato per scrittura e operazioni admin; errori/mancanza falliscono chiusi.
- **RED — input e protezioni:** test per limite sul body reale, `Content-Length` anticipato,
  MIME, Turnstile richiesto e validato, configurazione protettiva mancante, limiter ed
  errori injected fallivano. **GREEN:** body JSON limitato a 16 KiB e 5 secondi, limiter
  eseguito prima della lettura, risposta honeypot `200` solo con protezioni/configurazione
  presenti e richiesta limitata correttamente; configurazione assente dà `503` anche con
  verifier iniettato. Siteverify controlla HTTP/JSON/hostname/action `contact`.
- **RED — header e mutazioni:** test per CSP/header comuni, azione widget Turnstile e
  blocco mutazioni admin cross-origin fallivano. **GREEN:** policy comuni per risposte
  Worker e builder statico, azione widget esplicita, mutazioni cross-site negate prima
  dello storage.
- **RED — config/deploy:** test del builder, dei bucket staging/prod e del preflight
  fallivano. **GREEN:** generazione Wrangler usa binding nominati e non modifica binding
  estranei; checker solo-lettura con errori per campo e controlli di separazione per
  ambiente. Terraform aggiunge bucket messaggi distinti.

## Comandi e risultati

- Baseline: `npm test` — 89 file, 718 passati, 1 saltato.
- Verifica mirata finale: `npm test -- src/worker/contact-routes.test.js src/utils/deploySecurity.test.js scripts/check-deploy-security.test.js` — 3 file, 29 passati.
- Suite completa finale: `npm test` — **93 file, 755 passati, 1 saltato**.
- `npm run build` — completata; generato `dist/_headers`.
- `npm run security:check` sulla configurazione attuale — fallimento atteso per campi
  assenti/placeholder (binding messaggi, Site Key, rate limiter); le prove sintetiche
  valide per production e staging passano e controllano che i config restino invariati.
- Audit dipendenze iniziale: 8 vulnerabilità (6 high, 2 moderate); `npm audit --omit=dev`
  iniziale: 0. Dopo aggiornamenti compatibili autorizzati, npm ha riportato **0
  vulnerabilità** sia nell'audit completo sia in quello senza dev. Versioni risolte
  rilevanti: `sharp` 0.35.5, `vitest` 4.1.11, `wrangler` 4.146.0, `postcss` 8.5.28,
  `nanoid` 3.3.19, `miniflare` 5.20261001.0-alpha. Un refresh finale non è riuscito per
  `getaddrinfo ENOTFOUND registry.npmjs.org`; il dato zero è l'ultimo audit completato.
- Test mirati compress/migrate: 22 passati.
- `terraform -chdir=infra fmt -check` — superato. `terraform -chdir=infra test` — **5
  passati, 0 falliti**, usando `mock_provider`; nessun tfvars, state o credenziali.
- Wrangler `--dry-run` con `wrangler.example.json` sintetico — bundle generato e binding
  R2/rate limiter riconosciuti, senza upload. Il CLI ha segnalato EPERM nel tentativo di
  scrivere il proprio log fuori dal checkout.
- `git diff --check` — superato. `git diff --exit-code -- wrangler.json` — invariato.

## Configurazione, provenance e audit

L'esempio `wrangler.example.json` definisce binding separati per bucket foto e messaggi,
limiter 20/60 e namespace dimostrativi distinti (`1001`, `1002`); non sono attestati come
disponibili nell'account. Il limiter Cloudflare è approssimato per location; l'uso dell'IP
può coinvolgere utenti dietro NAT condivisi. Il codice non conserva né registra l'IP.

La separazione bucket riusa selettivamente la feature privata del sibling
`PhotoPortfolioTemplate`, branch `codex/private-contact-buckets-template-2026-09-25`,
commit sorgente `b03105c9682be916376f231bb8723fa84135b160`. È stata portata nel solo checkout
personale; il sibling e il checkout primario non sono stati modificati.

## Gate live ancora aperti

1. Verificare/creare il bucket messaggi reale e provare dal dashboard che sia privato;
   predisporre un ambiente staging separato e namespace non confliggenti.
2. Configurare Site Key e secret Turnstile remoti per hostname corretti, limiter e Access;
   eseguire il preflight dopo avere aggiornato localmente la config senza esporre i valori.
3. Pianificare backup e copia paginata degli oggetti `_messages/` esistenti, verificare
   chiavi e payload nel nuovo bucket privato e solo dopo autorizzazione rimuovere gli
   oggetti dalla vecchia posizione pubblica.
4. Eseguire smoke test staging per contatto, header, login/admin, lettura/cancellazione e
   rollback; solo in seguito valutare il gate produzione.

Non è stata verificata alcuna configurazione o protezione Cloudflare live. Restano inoltre
da decidere retention dei messaggi, informativa privacy e dominio custom delle foto.
