# Report Task 1 — diagnosi WebKit riproducibile

## Stato

**UNVERIFIED su WebKit/Safari; PASS sui controlli mirati Chromium disponibili.** Nessun difetto WebKit riprodotto, quindi nessuna correzione prodotto e nessuna modifica agli harness. Nessuna installazione di browser, chiamata a servizi esterni, push o deploy.

## Evidenze

- Worktree: `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`.
- Branch: `codex/personal-autonomous-prep-2026-10-05`; base iniziale: `919805db068b095440b93ef1375d1c0d3c9d9910`.
- WebKit Playwright: percorso `/Users/davide/Library/Caches/ms-playwright/webkit-2359/pw_run.sh`, non installato. Non è stato possibile avviare un test WebKit; Safari reale non è stato testato.
- Chromium di sistema: `155.0.8059.39`.
- Preview testato: `http://127.0.0.1:54279/fotografia`, usando otto album dalle fixture sintetiche esistenti e blocco/intercettazione delle richieste esterne.
- Sequenza: 390×844 iniziale → 1440×900 → 390×844 → 1440×900 → reload a 1440×900.
- In ogni fase SVG e stage hanno dimensioni pari al viewport; la scala CTM passa da circa `0,6500` a `1,6316` e ritorna. Il path costa è presente (1 path, `d` di 11.917 caratteri), insieme a 4 path di isobate e 4 bande. La costa ha visibility visible, display inline e stroke `rgb(169, 148, 103)`.
- Tutte le schermate Chromium hanno costa e geometria dipinte; nessun errore pagina/richiesta. Il blocco dei servizi esterni ha intercettato Google Fonts e abortito ogni altra origine non locale.
- Screenshot diagnostici temporanei in `/private/tmp/v1-webkit-qa/`; il report QA elenca i cinque file.

## Verifiche

Comando:

```sh
npx vitest run custom/photography/geo/useAtlasViewport.test.jsx custom/photography/AtlasArtwork.test.jsx custom/photography/geo/AtlasStage.test.jsx
```

Esito: **3 file passati, 8 test passati**.

Il primo tentativo nel sandbox non ha potuto avviare Vite/Chrome (`EPERM` su file temporaneo Vite e processo Chrome). L’esecuzione locale circoscritta è poi riuscita; questo limite non ha richiesto modifiche al repository.

## Decisione e limite

Il difetto «carta azzurra senza costa in Safari dopo riduzione finestra» resta **UNVERIFIED**: con WebKit assente, l’esito Chromium non è prova sul motore Safari. Poiché la causa non è stata riprodotta, non è stata introdotta alcuna correzione speculativa. Per completare V1 serve una prova WebKit disponibile o Safari reale.

Dettagli e misure per viewport: [docs/qa/2026-10-08-v1-webkit.md](../../../docs/qa/2026-10-08-v1-webkit.md).

## Commit

Commit locale di chiusura V1: indicato nella risposta di chiusura V1.
