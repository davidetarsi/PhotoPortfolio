# Roadmap delle correzioni — dall'audit del 28 novembre 2026

Fonte: `docs/audit/2026-11-28-stato-del-sito.md`. I codici (S1, U6, A2…) rimandano alle voci dell'audit.

**Ordine deciso:** prima tutte le correzioni, dalla più urgente alla meno urgente, poi il merge della nuova dashboard nel sito, poi i quattro blocchi della parte fotografica.

**Unità di stima:** una *sessione* = 2–4 ore di lavoro concentrato.

## La regola che tiene insieme l'ordine

Correggere *prima* del merge funziona solo se le correzioni non aumentano i conflitti. Ogni voce dice **dove** si lavora:

| Dove | Quando si usa | Perché |
|---|---|---|
| **main** | Problemi attivi in produzione | Il sito online non può aspettare il merge |
| **template** | File che appartengono al template (Worker, build, pagine, header) | Arrivano nel sito *con* il merge, invece di andargli contro |
| **sito** | Solo `custom/`, `config/` del sito, `wrangler.json`, documenti | Il template non tocca mai `custom/`: zero conflitti |

Nel sito **non si modificano file del template** fino al merge. Se serve, la modifica si fa nel template.

## Flusso di lavoro per ogni voce

1. Ramo dedicato dal punto giusto (`main` del sito, `main` del template o ramo di lavoro del sito).
2. Test che riproduce il problema, poi la correzione (TDD dove ha senso).
3. `npm test` e `npm run build` verdi.
4. PR: decidi tu se unire.
5. Per la produzione: prima staging, poi lo **stesso tree** in produzione, come da procedura del 23/09.

---

## P0 — Urgente: produzione, sfruttabile da chiunque

Ramo `hotfix/messaggi-e-turnstile` da `main` del sito.

| ID | Audit | Cosa | Fatto quando | Stima |
|---|---|---|---|---|
| R0.1 | S2 | Vista Messaggi della vecchia dashboard costruita con `textContent` e `href` impostato come proprietà; `EMAIL_RE` che esclude `"`, `<`, `>` | Un messaggio con `<meta http-equiv="refresh">` nel nome e `"` nell'email appare come testo; test dedicati | 0,5 |
| R0.2 | S1 | Turnstile attivo in produzione. **Codice:** senza segreto il form rifiuta invece di accettare. **Tuo:** widget Turnstile, `TURNSTILE_SITEKEY` in `wrangler.json`, segreto con `wrangler secret put` (azione manuale #9) | La CSP pubblicata contiene `challenges.cloudflare.com`; un invio senza token riceve 403 | 0,5 + azione tua |

## P1 — Alta

**Prerequisito T0 (tuo):** unire la dashboard nel `main` del **template**, con la PR da `codex/dashboard-react-4-3-continuation-2026-09-29`. Tutte le correzioni sul template partono da lì. È un passo interno al template: non è il merge nel sito.

| ID | Audit | Dove | Cosa | Fatto quando | Stima |
|---|---|---|---|---|---|
| R1.1 | S1 | main | **Messaggi fuori dal bucket pubblico.** Bucket privato (nome: decisione D1), route contatti e messaggi riportate dal ramo di lavoro, lettura limitata del corpo, rate limiter. **Migrazione:** script che elenca `_messages/*`, copia nel privato, confronta i conteggi e solo allora cancella dal pubblico. **Tuo:** creare il bucket e il namespace del rate limiter | `_messages/` vuoto nel bucket pubblico; la dashboard legge dal privato; il 6° invio in un minuto riceve 429 | 1–2 + azioni tue |
| R1.2 | S3 | sito | `wrangler.json` completo per produzione e staging; `npm run security:check` obbligatorio nel comando di deploy | `security:check` verde; con una config incompleta il deploy si ferma | 0,5 |
| R1.3 | S4 | template | Controllo di origine **unico**, prima del dispatch di tutte le route admin (bozze e publish compresi), con la logica già scritta nel sito. **Tuo:** controllare l'attributo `SameSite` del cookie di Access | `POST /api/admin/publish` cross-site riceve 403, con test | 0,5–1 |

## P2 — Media: sicurezza e privacy

| ID | Audit | Dove | Cosa | Fatto quando | Stima |
|---|---|---|---|---|---|
| R2.1 | S5, U5 | template + sito | Font serviti dal sito: woff2 di Sora, Fraunces e IBM Plex Mono, un solo `@font-face`, origini Google tolte dalla CSP e `<link>` tolti dalle pagine. Nel sito: anche `custom/pages/*.html` | Nessuna richiesta verso Google su nessuna pagina; CSP senza `fonts.*` | 1 |
| R2.2 | S6 | template | Upload della dashboard con lettura del corpo limitata prima del controllo sulla dimensione; errori API a codici, con i testi nella dashboard | Un upload da 50 MB viene rifiutato senza essere letto; nessuna frase negli errori del Worker | 0,5–1 |
| R2.3 | S7 | template | Header `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy`; `X-Robots-Tag: noindex` su `/admin` e `/api/*`; `robots.txt`; header duplicati tolti da `http.js` | Header verificati da test; `robots.txt` nel build | 0,5 |
| R2.4 | S8, S9 | template + sito | `.gitignore` con `.dev.vars*` e `.env.*`; decidere cosa fare dei file tracciati in `.superpowers/` e `mockups/`; `npm audit fix` in entrambi i repo | `npm audit` pulito o con motivazione scritta; test verdi | 0,5 |

## P3 — Fondamenta: strumenti e allineamento col template

| ID | Audit | Dove | Cosa | Fatto quando | Stima |
|---|---|---|---|---|---|
| R3.1 | A9 | template, poi sito | **Prettier, ESLint** (con `react-hooks` e `jsx-a11y`), **Stylelint** e `.editorconfig`. Nel template, la riformattazione va in un commit isolato. Nel sito, stessa configurazione ma applicata **solo a `custom/`** fino al merge. Stylelint vieta i colori fuori dai file di token | `npm run lint` verde in entrambi; un colore esadecimale in un componente fa fallire il lint | 1–2 |
| R3.2 | A10 | template | **Riportare nel template le modifiche del sito ai file del template:** `bounded-body`, `securityHeaders`, sitemap, SEO delle pagine, `deploySecurity`, `public-site-origin`, `AlbumGallery` e il resto dell'elenco dell'audit. Ognuna va valutata: se è generale entra, se è personale diventa un punto di estensione | La differenza del sito sui file del template si riduce a quasi zero, quindi **il merge diventa quasi senza conflitti** | 2–3 |
| R3.3 | A8, A3 | template | `src/utils/` diviso in `build/`, `worker/lib/`, `shared/`, `admin/lib/`; il ciclo di vita delle pagine esportato nell'API pubblica | Nessun modulo di build importato dal browser o dal Worker; API documentata in `docs/` | 1 |

## P4 — UI del sito: centralizzazione (solo `custom/`)

| ID | Audit | Cosa | Fatto quando | Stima |
|---|---|---|---|---|
| R4.1 | U1 | Token personali come unica fonte; i token del template mappati per tema in `custom/theme.css`; mappatura pronta per il tema della dashboard | Cambiare `--personal-bg` cambia anche le pagine About e Album; nessun valore duplicato tra i sistemi | 1 |
| R4.2 | U2, U3, U4 | Palette dell'atlante e ombre in token; scala tipografica; tre o quattro breakpoint standard | Stylelint verde su `custom/`; zero colori letterali fuori dai token | 1–2 |
| R4.3 | U6, U7 | `custom/texts.it.js` con chiavi per area; tutti i componenti personali leggono da lì; nome da `site.name`, locale da `language`. Decisione D3 sulle etichette inglesi | Nessuna stringa visibile o `aria-label` scritta nei componenti; duplicati eliminati | 1–2 |

## P5 — Architettura del sito (solo `custom/`)

| ID | Audit | Cosa | Fatto quando | Stima |
|---|---|---|---|---|
| R5.1 | A1 | Rimuovere `AlbumSheet.jsx` con le sue circa 30 regole CSS e `src/personal/react-slot-probe.jsx` con il suo test | Nessun modulo non importato; build e test verdi | 0,5 |
| R5.2 | A2 | Componenti condivisi: `FallbackImage`, `ProjectCover`, `TechnologyList`, `AsyncState`, `AllSeriesLink`; `geo/rects.js` | Ogni pattern ha una sola implementazione, con test | 1–2 |
| R5.3 | A3, A4 | `mountReactPage` (sopra l'API di R3.3) e `loadSiteContext`; le tre entry ridotte all'essenziale | Nessuna gestione di `pagehide` o di `disposed` duplicata | 1 |
| R5.4 | A5, A6, A7 | `PhotoAtlas` diviso (`useAtlasGeometry`, `useReservedRects`, `AtlasMenu`); `PersonalDialog` con prop `theme`; navigazione da una sola implementazione | `PhotoAtlas` fa solo da compositore; il dialogo funziona anche col tema software | 1–2 |
| R5.5 | A12 | `manualChunks` con `vendor-react` | Il chunk di React ha un nome suo | 0,25 |

---

## M — Merge della nuova dashboard nel sito

Si fa quando P0–P5 sono chiuse. Ramo da quello di lavoro del sito; si unisce `main` del template.

- Conflitti attesi: pochi, grazie a R3.2. Restano gli spostamenti in `docs/maintainers/`, che sono meccanici.
- `wrangler.json` preservato a mano: il template lo toglie dal tracking.
- Binding privato secondo D1, già usato in produzione da R1.1.
- Testi: `config/texts.it.js` del template più l'overlay di R4.3.
- Rimozione della vecchia dashboard (`src/admin/`, `src/pages/admin.js`): completa A1.
- Lint attivato su tutto il repo, non più solo su `custom/`.
- Verifica: test, build, `security:check`, CSP generata. Poi PR.

Stima: 1–2 sessioni.

## Dopo il merge: i quattro blocchi

Come concordato: blocchi 1–3 (contenuti, accettazione, dominio), poi il blocco 4 (staging e pubblicazione). Dall'audit entrano qui:

- **Blocco 3:**
  - U8, cioè About col tema del sito (decisione D4);
  - S10: `workers_dev: false` e `preview_urls: false` quando il dominio è definitivo;
  - HSTS `preload`.
- **Blocco 4:** la migrazione dei messaggi è già fatta in R1.1. Resta il collaudo completo con rollback.
- **In seguito:**
  - A11 (QA in un repo suo, decisione D5);
  - revisione dei servizi systemd del QA prima di attivarli in modo permanente (S10).

---

## Decisioni che spettano a te

| ID | Decisione | Serve per | Raccomandazione |
|---|---|---|---|
| D1 | Nome e ruolo del bucket privato | R1.1 | `PRIVATE_BUCKET`, come nel template: un solo bucket privato, con prefissi `_messages/` e `_drafts/`. Usato già dall'hotfix, evita di rinominare al merge |
| D2 | Approvare l'hotfix in produzione (P0) | R0.1, R0.2 | Sì |
| D3 | Etichette in inglese ("About", "Case study", "Software") | R4.3 | Decidere caso per caso; le chiavi rendono la scelta reversibile |
| D4 | About col tema del sito | Blocco 3 | Sì, con R4.1 diventa una mappatura |
| D5 | Sistema QA in un repo separato | Dopo | Da valutare a sito pubblicato |

## Azioni che spettano a te (Cloudflare e GitHub)

| Quando | Azione |
|---|---|
| R0.2 | Creare il widget Turnstile, impostare sitekey e segreto |
| T0 | Unire la PR della dashboard nel `main` del template |
| R1.1 | Creare il bucket privato e il namespace del rate limiter |
| R1.3 | Controllare l'attributo `SameSite` del cookie di Access |
| Ogni voce | Rivedere e unire le PR; approvare i passaggi in produzione |

## Stima complessiva

| Fase | Sessioni |
|---|---|
| P0 | 1 |
| P1 | 2–3,5 |
| P2 | 2,5–3 |
| P3 | 4–6 |
| P4 | 3–5 |
| P5 | 3,75–5,75 |
| M | 1–2 |
| **Totale prima dei blocchi** | **circa 17–26** |

Nota: P4 e P5 toccano solo `custom/`, che il template non modifica mai. Non influiscono sul merge. Se un giorno servisse la dashboard prima, il merge si può anticipare a dopo P3 senza costi aggiuntivi.
