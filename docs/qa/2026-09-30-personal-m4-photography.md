# QA M4 — Fotografia personale

**Esito:** `M4 LOCAL PARZIALE — staging pending`
**Sorgente locale:** branch `codex/personal-photography-m4-qa`, commit `e17b13fdba57385a98365bbc3d960094846c9b67`.
**Ambiente:** macOS, Chrome tramite browser Codex, Vite locale. Nessuna modifica o pubblicazione Cloudflare.

## Baseline e regressioni

Alla partenza il worktree era sul commit previsto; l’unico file non tracciato era il piano M4 importato. `git merge-base HEAD e17b13f` ha restituito lo stesso commit. Baseline: `npm test` — 78 file, 592 pass, 1 skip, exit 0; `npm run build` — exit 0; `git diff --check` — exit 0.

In `custom/photography/PhotoAtlas.test.jsx` sono state aggiunte le tre regressioni richieste: stato con un album senza azione “Prossima serie”, relazione pulsante/pannello editoriale e stato vuoto senza serie inventate. Verifica mirata: `npm test -- custom/photography/PhotoAtlas.test.jsx custom/photography/entry.test.jsx` — 2 file, 16 test pass, exit 0. Non è emerso un difetto semantico o comportamentale che richieda modifiche al componente.

## Matrice locale

| Controllo | Esito | Evidenza / limite |
|---|---|---|
| 320 CSS px | PASS parziale | Review con override viewport del browser: `scrollWidth = clientWidth = 320`; due schede seed e CTA nei limiti del documento. Selettori 139×135 e 139×151 px; link album 135×51 e 135×49 px; CTA 270×48 px. Non prova titoli lunghi/quattro album/foto reali. |
| 390 CSS px | PASS parziale | `scrollWidth = clientWidth = 390`; selettori 169×136 e 168×134 px, link album 166×50 e 165×49 px, CTA 166×48 px. Non prova contenuti stress/immagini reali. |
| 768 CSS px | PASS parziale | `scrollWidth = clientWidth = 768`; selettori 152×170 e 151×190 px, link album 148×49 e 147×48 px, CTA 134×48 px. Layout con due schede seed; contenuti stress non verificati. |
| 1440 CSS px | PASS parziale | `scrollWidth = clientWidth = 1440`; selettori 230×175 e 228×172 px, link album 224×54 e 223×52 px, CTA 134×48 px. Layout con due schede seed; contenuti stress non verificati. |
| Zoom browser 200% a 320/768 | UNVERIFIED | Non è stato possibile aprire la finestra nativa di Chrome né impostare lo zoom con l’interfaccia browser disponibile. |
| Tastiera e focus | PASS parziale | Su `/fotografia` locale: Tab segue brand → Contatti → selezione Sport → link album Sport → selezione Around the world. Spazio seleziona la seconda serie, aggiorna pannello/CTA e conserva URL `/fotografia`; il focus blu sul link album è visibile nello screenshot osservato. Flusso footer, “Prossima serie” e quarto album non verificato nel browser. |
| VoiceOver | UNVERIFIED | Non attivato; gli attributi DOM non sostituiscono una prova con lettore di schermo. |
| Touch e hit area a 390 px | PASS dimensioni / UNVERIFIED gesto | Misurati nel browser: selettori almeno 168×134 px, link album almeno 165×49 px, CTA e Prossima 166×48 px. Il tap su dispositivo touch reale non è stato provato. |
| Contrasto testo / CTA / focus | PASS parziale | Rapporti calcolati con formula WCAG: inchiostro/pagina 12,09:1; inchiostro/carta 13,36:1; inchiostro/scheda 13,67:1; testo CTA bianco/fondo inchiostro 13,90:1; accento/carta 5,85:1; focus/carta 7,09:1. La review ha confermato via `getComputedStyle` inchiostro `rgb(20,47,64)`, carta `rgb(255,250,240)` e CTA bianco su `rgb(20,47,64)`; non tutte le sovrapposizioni decorative sono state misurate. |
| Bordo scheda | FAIL potenziale, minore | `#b9b7ac` su `#fffdf7` misura 1,98:1, sotto 3:1 se usato come unico confine significativo del controllo. La selezione attiva ha anche un bordo accentato (5,99:1) e i link sono testuali/sottolineati. Non corretto: l’interfaccia non ha permesso di salvare il confronto prima/dopo e ripetere i controlli a tutte le larghezze richieste; non è quindi dimostrata la necessità del bordo come unico indicatore. Da decidere/reverificare con viewport browser controllabili. |
| `prefers-reduced-motion` | UNVERIFIED | Il CSS riduce a 0,01 ms animazioni e transizioni, ma non è stato possibile emulare il media feature. La selezione e i contenuti non dipendono da animazioni secondo codice e test; non equivale a una verifica runtime. |
| Dati e fallback | PASS unitario | Test di componente coprono `cards: null`, errore di rete, lista vuota e assenza di anteprima senza contenuti inventati. La pagina Vite locale ha caricato i due seed di `config/albums.config.js`; non sono foto R2 e le copertine non vengono renderizzate perché la configurazione R2 runtime locale non è disponibile. |
| Regressioni `/`, `/about`, album e galleria | PASS parziale / UNVERIFIED dati reali | Browser locale: `/` espone nav, album seed e footer; `/about` espone titolo, form e footer; `/sport` apre il template album con 0 foto. Il guscio delle rotte è servito da Vite, ma senza manifest/API Worker non prova album o galleria con contenuti reali. Rotta mancante e altre gallerie non verificate. |
| Screenshot a 4 viewport | PASS osservazione / non archiviati | La review ha osservato screenshot a 320 e 1440 px con override viewport; 390 e 768 hanno misure DOM ma nessun file immagine. L'interfaccia non ha fornito un export affidabile nel worktree; il requisito di quattro screenshot durevoli resta aperto. |

La roadmap M4 è stata importata nel worktree isolato dopo la prima passata QA; resta una bozza di lavoro, non una specifica approvata. La review ha inoltre attivato “Prossima serie” nel browser: il pannello è passato a `Around the world`, la CTA a `/around-the-world` e l'URL è rimasto `/fotografia`.

## Preflight staging — sola lettura

`wrangler.json` dichiara l’ambiente `staging` e il binding R2 `photo-portfolio-staging`; il file documenta che il bucket staging è distinto e può essere vuoto. Non è stato possibile identificare un alias version-preview, commit distribuito, stato Access o contenuto del bucket da config locale.

Il browser aveva una scheda preesistente all’host `prova-portfolio.davidetarsi.com`; il tentativo di leggere `/fotografia` su quel dominio ha restituito `net::ERR_NAME_NOT_RESOLVED`. La review ha verificato anche il precedente host noto `staging-photo-portfolio.davidetarsi-dev.workers.dev/fotografia`: risolve ma reindirizza alla pagina di login Cloudflare Access. Senza accesso autenticato e identificazione della versione preview, API, foto reali, album staging e commit distribuito restano **UNVERIFIED**. Nessuna richiesta di login code, upload, push, deploy, copia foto o modifica di Cloudflare è stata effettuata.

## Difetti e decisione

Non sono state modificate regole UI: alle quattro viewport misurate con i dati seed non è emerso overflow, ma restano non verificati zoom, VoiceOver, reduced motion, contenuti stress e staging con foto. Il contrasto del bordo scheda è un rilievo minore da rivedere con un audit più completo; non è stato dimostrato un blocco d'uso. I test strutturali aggiunti passano; M4 non è chiusa e non è una certificazione staging o deploy-ready.

**Stato finale:** `M4 LOCAL PARZIALE — staging pending` sul commit sorgente sopra più il diff M4. Per chiudere M4 servono test con titoli lunghi/quattro album/foto reali, zoom 200%, VoiceOver/riduzione movimento, quattro screenshot archiviabili e una preview identificata per commit con dati fotografici staging.
