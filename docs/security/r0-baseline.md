# Baseline di sicurezza R0

**Stato:** rollout live completato il 28/11/2026. Bucket privati, Turnstile, rate limiter,
migrazione dei messaggi e verifica su staging e produzione sono stati eseguiti da Davide,
che ha chiuso i quattro gate qui sotto. Il codice in produzione è quello di
`fix/messaggi-bucket-privato` (PR #7, passata da staging con la PR #9).

## Controlli implementati

- I contatti vengono scritti solo in `PRIVATE_BUCKET`. L'admin legge, pagina ed elimina
  solo da quel binding. Binding mancante: `500 STORAGE_UNAVAILABLE`; errore R2:
  `503 STORAGE_ERROR`. Non esiste fallback al bucket foto `BUCKET`.
- `/api/contact` richiede POST e `application/json`, limita il corpo a 16 KiB effettivi
  in byte e interrompe lettura oltre limite o dopo 5 secondi. `Content-Length` è un
  controllo anticipato, mai l'unico. Errori di stream, UTF-8 o JSON non espongono payload
  o eccezioni.
- Prima di leggere il body, verifica che secret e sitekey Turnstile siano presenti e che
  `CONTACT_RATE_LIMITER.limit` sia disponibile. Il limiter usa l'origine e il percorso
  della richiesta con il solo header `CF-Connecting-IP`; senza IP usa una chiave anonima
  condivisa. Negazione: `429 RATE_LIMITED` con `Retry-After: 60`; errore o risultato non
  valido: `503 PROTECTION_UNAVAILABLE`.
- Il token Turnstile deve essere una stringa non vuota entro 2048 caratteri. Siteverify
  usa timeout di 5 secondi e richiede risposta 2xx, JSON valido, `success: true`, hostname
  della richiesta e action `contact`. La modalità opzionale del helper generico resta
  disponibile solo fuori dall'endpoint personale, che passa sempre `required: true`.
- La CSP condivisa (`src/shared/securityHeaders.js`, la stessa per build e Worker) autorizza
  solo self, origini foto validate e Turnstile quando configurato. Le origini di Google
  Fonts compaiono solo se `theme/fonts.js` le chiede: dal 28/11/2026 i font sono serviti dal
  sito. Non abilita `unsafe-inline` né `unsafe-eval`; `'wasm-unsafe-eval'` serve
  all'encoder WebP della dashboard in Safari. Le pagine pubbliche hanno
  `frame-ancestors 'self'` (anteprima della dashboard), la dashboard `'none'` e `noindex`;
  COOP `same-origin` e CORP `same-site` ovunque. Il Worker aggiunge policy e header comuni a
  HTML, JSON ed errori, preservando body, status, Content-Type e cache. Gli asset possono
  bypassare il Worker: `dist/_headers` resta necessario.
- Dopo verifica JWT, le mutazioni admin con Origin cross-origin o
  `Sec-Fetch-Site: cross-site` ricevono 403 prima dello storage. Richieste same-origin e
  CLI con JWT e senza Origin continuano a essere ammesse.
- `npm run security:check -- [config-path] [production|staging]` controlla i binding
  nominati, strutture e valori compilati, i bucket foto/messaggi distinti anche tra
  ambienti, la configurazione Access, la Site Key, i limiter e l'isolamento
  messaggi/namespace staging. Gli errori riportano solo i campi, non i valori. È di sola
  lettura e non verifica secret remoti o privacy reale del bucket.

## Quattro gate live — chiusi il 28/11/2026

Davide li ha chiusi esplicitamente il 28/11/2026, dopo averli verificati sul pannello
Cloudflare e sul sito vero. Il promemoria in ogni messaggio non serve più.

- [x] **Chiuso — Bucket privati reali:** `photo-portfolio-private` e `photo-portfolio-private-staging`, senza `r2.dev` né dominio; verificare dal dashboard privacy del bucket messaggi e separazione foto/messaggi per ambiente.
- [x] **Chiuso — Protezioni configurate:** Site Key/secret Turnstile, hostname, limiter e Access per ambiente; eseguire il preflight senza esporre valori.
- [x] **Chiuso — Migrazione messaggi** (`npm run migrate:messages`, copia verificata prima della cancellazione): definire necessità e procedura; backup e copia verificata prima di autorizzare qualsiasi rimozione dalla vecchia posizione.
- [x] **Chiuso — Verifica completa in staging,** poi ripetuta in produzione: contatto, header, login/admin, lettura/cancellazione e rollback con configurazione e storage reali di staging.

## Limite del rate limiter

La configurazione d'esempio propone 20 chiamate ogni 60 secondi, con namespace distinti
per production e staging. Cloudflare applica questo limite in modo approssimato per
location, non come quota globale. Usare l'IP può bloccare insieme persone dietro NAT o
reti mobili condivise. Il form anonimo non offre un identificativo utente stabile; il
codice non salva né registra gli IP. Gli ID d'esempio `1001` e `1002` provengono dalla
documentazione Cloudflare e non sono dichiarati disponibili nell'account personale.

## Provenienza e adattamenti downstream

La separazione bucket riusa selettivamente la feature privata locale del repository
`PhotoPortfolioTemplate`, branch `codex/private-contact-buckets-template-2026-09-25`,
commit sorgente `b03105c9682be916376f231bb8723fa84135b160`. L'adattamento personale mantiene
i contratti di Worker e le guide già presenti; il template non è stato modificato. Le
modifiche generiche da proporre upstream in seguito includono binding privato, paginazione
admin, body bounded, controlli Siteverify, limiter e header comuni.

## Verifica locale

- Baseline iniziale: 89 file di test, 718 passati e 1 saltato.
- `npm test`: **93 file, 761 passati, 1 saltato** nella verifica indipendente finale
  di Codex del 2026-10-01, dopo le correzioni richieste a Luna.
- Dopo i finding della review, i test mirati su contact, preflight e CLI: **3 file, 35
  passati**, inclusi cross-env bucket, input malformati, placeholder e risposte 429.
- `npm run build`: completata. La policy statica è stata generata senza alterare
  `wrangler.json`.
- `npm run security:check`: esito non superato atteso sulla configurazione esistente,
  con i soli campi mancanti elencati sopra. Le prove sintetiche valide per production e
  staging passano e verificano che i file non vengano modificati.
- Audit iniziale pre-remediation: 8 voci (6 high, 2 moderate). È un dato storico, non lo stato corrente; le sezioni [verifica locale](#verifica-locale) e [review finale](#review-finale-codex) documentano il refresh successivo a zero.
  `npm audit --omit=dev` iniziale: zero.
  Aggiornamenti compatibili di `vitest`, `wrangler`, `sharp`, `postcss` e `nanoid` hanno
  portato npm a riportare zero vulnerabilità senza `--force` o override: `sharp` 0.35.5,
  `vitest` 4.1.11, `wrangler` 4.146.0, `postcss` 8.5.28, `nanoid` 3.3.19 e `miniflare`
  5.20261001.0-alpha. Il controller ha aggiornato l'audit completo il 2026-10-01:
  zero vulnerabilità. Un precedente refresh era fallito per DNS, ma questo dato è superato
  dall'audit riuscito.
- Test compress/migrate per `sharp`: 22 passati.
- `terraform -chdir=infra test`: 5 passati, 0 falliti con `mock_provider`; non sono stati
  usati tfvars, stato o credenziali. `terraform -chdir=infra fmt -check`: superato.
- Wrangler `--dry-run` su configurazione d'esempio sintetica ha completato il bundle e
  riconosciuto i binding R2 e rate limiter senza upload; il CLI ha anche riportato EPERM
  tentando di scrivere un log fuori dal checkout.
- `git diff --check`: superato; `wrangler.json` reale invariato.

## Review finale Codex

Piano scritto da Codex, implementazione e correzioni affidate a un solo agente Luna 6,
review finale del diff e verifiche indipendenti eseguite da Codex. La review ha richiesto
e verificato cinque correzioni: isolamento bucket tra ambienti, preflight robusto contro
strutture malformate e placeholder, guide coerenti con le protezioni obbligatorie,
header sulle risposte 429 e normalizzazione del percorso del limiter, rimozione del
report temporaneo dal versionamento (conservato localmente).

Il codice revisionato è al commit `4b0d360`, sul branch
`codex/personal-r0-security-baseline`. Nessun finding locale resta aperto nel perimetro
revisionato. Test e audit non garantiscono assenza di ogni vulnerabilità, né dimostrano
che la configurazione Cloudflare reale sia pronta. Non sono stati effettuati push,
merge, deploy, migrazione o cancellazione di messaggi reali.

## Gate prima del deploy

Questa checklist non è stata eseguita live. Va completata in quest'ordine:

1. Provisionare o selezionare il bucket messaggi reale; verificare dal dashboard che non
   abbia URL pubblico `r2.dev` né dominio custom. Decidere se serve un bucket staging e
   scegliere namespace distinti per i due ambienti.
2. Configurare Site Key in ciascun ambiente e `TURNSTILE_SECRET` come secret remoto;
   associare il widget agli hostname corretti. Verificare il limiter nella configurazione
   Wrangler dell'ambiente, quindi eseguire il preflight.
3. Prima di cambiare la lettura admin, fare backup e copia paginata dei vecchi oggetti
   `_messages/` dal bucket foto, mantenendo le chiavi; verificare tutte le chiavi e i
   payload nel bucket privato senza stampare contenuti.
4. Solo dopo verifica completa, e con autorizzazione del proprietario, rimuovere i soli
   oggetti `_messages/` dalla vecchia posizione pubblica. Non cancellare bucket o foto.
5. Tenere il form in manutenzione durante il passaggio; verificare su staging contatto,
   header, login/admin, lettura e cancellazione. Se storage o protezioni falliscono,
   disabilitare gli invii finché il percorso privato non è ripristinato.
6. Superare il gate di produzione dopo staging, conservando backup e una procedura di
   rollback che non riscriva messaggi nel bucket pubblico.

Le scelte su informativa, retention dei messaggi e dominio custom delle foto restano
aperte. Questa baseline non inventa policy privacy né dichiara attiva alcuna protezione
Cloudflare live.
