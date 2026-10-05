# F1.5 — QA integrata dell’atlante fotografico immersivo

**Data:** 2026-10-05. **Stato:** QA tecnica locale completata e review Codex APPROVED sul commit `0f2c003`; confronto visivo con Davide ancora aperto.
**Baseline:** `ab2eb84`. Nessun push, merge, deploy o modifica di router/config/infra/dipendenze.

## Esito

| Verifica | Esito | Evidenza |
| --- | --- | --- |
| Suite completa | PASS — 113 file, 978 test passati, 3 skipped | `npm test` — exit 0 |
| Build | PASS — 124 moduli trasformati; indice contenuti locale vuoto | `npm run build` — exit 0 |
| Preview HTTP opt-in | PASS — 5 test | `RUN_PROJECTS_PREVIEW_HTTP=1 npx vitest run scripts/projects-preview.integration.test.js` — exit 0 |
| Test server preview + HTTP | PASS — 30 pass, 2 skipped | `npx vitest run scripts/projects-preview-server.test.js scripts/projects-preview.integration.test.js` — exit 0 |
| Chrome smoke | PASS — 14 pagine, zero errori/violazioni axe | `QA_BROWSER_CHANNEL=chrome npm run qa:browser --` — exit 0 |
| Chrome matrice completa + axe strict | PASS — 74 casi, zero errori e zero violazioni axe | `QA_BROWSER_CHANNEL=chrome npm run qa:browser -- --matrix --strict-a11y` — exit 0 |
| Patch whitespace | PASS | `git diff --check` — exit 0 |

La suite offline include i test S3/filesystem con mock già presenti; non sono stati usati account, bucket o dati esterni.

## Matrice ed evidenze

La matrice combina le sette rotte pubbliche con sette viewport (49 casi) e 25 fixture aggiuntive: progetti 0/1/4/8, serie fotografiche 0/1/3/4/8, API slow/error, titoli lunghi, cover missing/broken, e larghezze 703/704/1023/1024 con tre album. Ha inoltre verificato la soglia dei target, l’assenza di overflow, `prefers-reduced-motion`, il contenuto e l’ordine degli slug confrontati con fixture indipendenti, link CTA effettivi e pagine non fotografiche.

Per ogni fixture fotografia il browser misura lo stato iniziale e cattura menu, lista e scheda effettivi; i fallback copertina vengono verificati aprendo la scheda. La lista completa resta dentro lo stesso dialog (`photo-atlas-overlay`). Le misure comprendono il tentativo di focus sullo sfondo con dialogo nativo aperto, Tab e Shift+Tab da inizio/fine contenuto, target focalizzato con rettangolo e scroll del dialog, Escape/Chiudi/backdrop, click non-interattivo nel pannello, posizione del close durante resize e ripristino focus/scroll. Il controllo focus tollera al massimo 1 CSS px per gli arrotondamenti subpixel e fallisce oltre; i rettangoli, la tolleranza e `scrollTop` sono registrati nel JSON.

L’apertura da pagina scorsa è verificata rispetto alla coordinata pre-apertura e al limite `maxScrollY` disponibile: non si dichiara identità assoluta quando la geometria impone un clamp. Il JSON riporta coordinate iniziali, all’apertura e dopo due frame dalla chiusura, `maxScrollY` e stili overflow/padding del body. Dopo quel run PASS è stato aggiunto al risultato del helper anche il campione immediato dopo la chiusura; è solo metadato, non un’asserzione nuova, quindi il JSON del run completato non contiene quel valore. Il test resize esegue viewport interazione 320 px → viewport nominale → 320 px con dialog aperto; verifica che Chiudi resti raggiungibile e che la chiusura ripristini la posizione rappresentabile, tenendo conto del `maxScrollY` della geometria finale.

L’axe iniziale e quello di ciascun overlay attendono il foglio `data-custom-theme` caricato e attivo, verificano `--personal-text`/`--atlas-ink` sul tema fotografia e aspettano due `requestAnimationFrame`; registrano inoltre l'ordine del foglio. Una prima scansione non stabilizzata aveva riportato contrasto errato; nel repro settled il foglio risultava presente/attivo/in coda, i token e il colore fotografia erano `#253238`, e axe non rilevava violazioni. Non è stato mantenuto alcun override colore isolato nel prodotto.

Root ha inoltre osservato in IAB locale, separatamente dalla matrice Chrome, Menu → Tutte le serie → scheda con cover fallback: un solo dialog attivo, focus su Chiudi nelle transizioni, chiusura che ripristina l’opener. In un secondo spot-check: Shift+Tab da Chiudi verso Tutte le serie, Tab di ritorno a Chiudi ed Escape alla bussola, con AX che conferma il focus. Queste osservazioni non sostituiscono la matrice Chrome né certificano un dispositivo reale.

## Artefatti e codice

Report Playwright: `.superpowers/qa/photography-f1/matrix-report.json` (run PASS delle 18:13 UTC: 74 casi, zero errori/axe).
Screenshot matrice e riproduzioni mirate: `.superpowers/qa/photography-f1/` (176 PNG al momento dell’inventario; include riproduzioni oltre alla matrice), inclusi `fotografia-320x740-overlay-320x320-menu.png`, `fotografia-390x844-albums-8-overlay-390x320-series-list.png` e `fotografia-1024x700-atlas-threshold-1024-overlay-1024x320-album.png`.

SHA-256 dei file di codice verificati:

| File | SHA-256 |
| --- | --- |
| `custom/ui/PersonalDialog.jsx` | `853de974e4dbe70ea903cfb950387ee5bbcba21b6b641bda0cfb2f93b604a8ca` |
| `custom/ui/PersonalDialog.test.jsx` | `f33b6ca7df0d5b6cb7bded2557e0a4011ee5a3493597e8e1a9a6d84a0461e083` |
| `scripts/qa/photography-overlays.js` | `b8dc1922575023ac4b9767583f2ba616d14cb8c7b71363f45c831dba87023baf` |
| `scripts/qa/public-pages-browser.js` | `6614205327de35caba33a787a2cbad6cab097da7c357a68994479d8c81fafe60` |

Il test HTTP è stato reso indipendente dalla porta fissa 4175, usando la porta effimera assegnata dal server; un preview locale già attivo su 4175 è stato lasciato intatto. La porta standard resta coperta dai test unitari di `createProjectsPreviewServer`.

## Limiti non verificati

- Zoom browser reale al 200%, VoiceOver, telefono reale e confronto estetico/di contenuto con Davide: **UNVERIFIED**.
- Review finale Codex: **APPROVED** sul commit `0f2c003`. Suite e build ripetute indipendentemente: 978 PASS, 3 skipped, 124 moduli; diff check verde. Ispezionati codice e report matrice: 74 PASS, 21 casi fotografici, nessuna barra superiore nei dati misurati, 60 cicli focus corretti, screenshot presenti e ordine delle otto serie verificato.
- Staging, contenuti e fotografie reali, geografia e Fase 2: fuori ambito.
- I warning `Not implemented: Window's scrollTo()` compaiono in jsdom; la suite termina comunque con exit 0 e le misure scroll reali sono quelle della matrice Chrome.
