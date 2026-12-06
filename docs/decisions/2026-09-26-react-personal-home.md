# React per la home personale

Data: 2026-09-26
Stato: direzione approvata da Davide; implementazione non avviata.

## Decisione

La nuova home di `PhotoPortfolio` userà React con Vite. L'obiettivo è
realizzare il concept T e imparare il modello a componenti e stato di React,
sfruttando l'esperienza di Davide con Flutter.

- Software è la modalità iniziale e il percorso professionale principale.
- Fotografia rimane una sezione autonoma, accessibile dal secondo livello
  della home. Come rendere riconoscibile la carta nautica già all'arrivo
  resta una decisione visuale aperta.
- React riguarda la home personale: non è una migrazione dell'intero sito.
- Next.js non viene adottato.
- Il template `PhotoPortfolioTemplate` mantiene JavaScript modulare, Vite
  e CSS. Non vengono riscritti galleria, lightbox, dashboard, API o backend.
- I progetti software continuano a essere dichiarati esplicitamente in
  Markdown; GitHub resta un link opzionale a repository pubblici.

Questa decisione aggiorna, limitatamente alla home, il vincolo precedente
"nessuna migrazione a framework" nella
[spec del portfolio personale](../superpowers/specs/2026-09-21-software-photography-portfolio-architecture-design.md).
Non autorizza una migrazione globale né l'esecuzione del vecchio piano senza
aggiornare le parti relative alla home.

## Integrazione da progettare

F1 del template introduce lo slot `landing`, con contratto
`mount(container, ctx)` e handle opzionale `destroy()`. F2a introduce
`src/api/index.js` per importare helper pubblici senza dipendere dagli
interni del template.

La proposta da verificare è un adattatore della landing personale che
monti la root React nel contenitore e la smonti in `destroy()`, lasciando
caricamento dei dati fotografici e infrastruttura al template.
Aggiornamento del 2026-09-26: F1 e F2a sono nel `main` locale del template.
F2a è stato integrato con merge `8f3b4d8`, dopo revisione delle correzioni
finali. Sul merge passano 59 file di test (470 test superati, uno saltato)
e la build con CSP placeholder. Questo non attesta pubblicazione remota,
deploy o sincronizzazione con il sito personale.

Il contratto attuale non sostituisce navigazione e footer. Il design T
comprende controlli propri: prima dell'implementazione va deciso come
comporli con la shell, senza aggirare il contratto manipolando elementi
esterni al contenitore della landing.

React governerà componenti, dati e stato; SVG e CSS governeranno il disegno.
GSAP è il candidato per le animazioni, non una dipendenza già installata
o una scelta obbligatoria del template.

## Metodo di apprendimento

Durante il lavoro spiegare le corrispondenze utili con Flutter:
componenti/widget, props/parametri, stato e composizione. Evidenziare anche
le differenze: DOM, hooks, effetti e cleanup non equivalgono direttamente
al ciclo di vita di Flutter o a Riverpod.

## Prossimi passi

1. Chiudere la verifica del lavoro incompleto di Claude nel template.
2. Verificare e integrare esplicitamente l'upstream nel sito personale.
3. Preparare spec e piano della home React, includendo shell, dati,
   lifecycle, accessibilità, animazioni e verifica CSP in staging.
4. Implementare inizialmente una home minima, poi l'esperienza T.

Nessuna dipendenza è stata installata e nessun codice applicativo è stato
modificato per questa decisione.

## Addendum 2026-09-30 — stato implementato

La frase originale «React riguarda la home personale» definiva il perimetro
iniziale della decisione, non descrive più tutto il codice corrente: la pagina
personale `/fotografia` usa già React nei branch M2/M3 e nel concept `e17b13f`.
La home Software non è stata ancora realizzata. Questo non autorizza una
migrazione del template, della galleria, della dashboard o del Worker a React.
M5 riguarda soltanto i contenuti Software build-time; M6/M7 definiranno le
rispettive pagine e la home React.
