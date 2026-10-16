# QX4 — review prestazioni produzione locale

## Esito e provenienza

La misurazione corretta è stata eseguita il 16 ottobre 2026 sul commit pulito `226e59e08254b573a29259693f91ad014d79043e`, con `QA_BROWSER_CHANNEL=chrome npm run qa:performance -- --out .superpowers/qa/qx4-performance-fixed`. La build Vite di produzione fresca, inclusi i prebuild standard `content:build` e `atlas:check`, è stata servita da Vite preview su loopback. Non è stata contattata la produzione né scaricata/installata alcuna dipendenza.

Ambiente: macOS arm64, Node `v25.8.1`, Playwright `1.63.0`, Vite `8.1.3`, Chrome system channel `155.0.8059.84`. Il runner ha terminato in `UNVERIFIED` dopo 388,848 s. Ha tentato 30 campioni su 10 celle (5 rotte × 2 viewport × 3 contesti freddi), con finestra di osservazione di 10 s dopo readiness; 23 campioni sono validi. Tutti i 30 context, il browser e il preview server risultano chiusi con esito `resolved`.

Una precedente prova distinta, sul commit `7d9f91c86505d66e8980d040f7c76e4dae0f4560`, si è fermata prima del browser: `spawn npm ENOENT`, zero campioni. Non è stata sovrascritta; la correzione del passaggio dell’ambiente safe ha preceduto la misura riportata qui.

## Mediane osservate

CLS è il massimo delle session windows raccolte nei 10 s osservati, con confini stretti `gap <1 s` e `window <5 s`; LCP è in ms. Le metriche sono lab su build preview e fixture QA, non Core Web Vitals reali né dati CrUX. Le richieste includono le risorse osservate; trasferimento HTML navigation e subtotal delle resource sono separati e in byte. I trasferimenti `0`/null non sono misurabili; nessun totale pagina è dichiarato. Metriche, conteggi e mediana sono calcolati sui soli campioni validi.

| Caso | Validi | CLS | LCP ms | Richieste | Immagini | HTML bytes | Resource subtotal bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| home 390×844 | 3/3 | 0.2676 | 164 | 29 | 0 | 1108 | 101585 |
| home 1440×900 | 3/3 | 0 | 128 | 29 | 0 | 1108 | 101585 |
| fotografia 390×844 | 3/3 | 0 | 100 | 26 | 1 | 1120 | 169883 |
| fotografia 1440×900 | 3/3 | 0 | 104 | 26 | 1 | 1120 | 169883 |
| software 390×844 | 3/3 | 0.0665 | 84 | 28 | 2 | 1119 | 97701 |
| software 1440×900 | 2/3 | 0.0084 | 100 | 28 | 2 | 1119 | 97701 |
| software/packlog 390×844 | 0/3 | — | — | — | — | — | — |
| software/packlog 1440×900 | 0/3 | — | — | — | — | — | — |
| about 390×844 | 3/3 | 0 | 88 | 22 | 0 | 1186 | 23465 |
| about 1440×900 | 3/3 | 0 | 56 | 22 | 0 | 1186 | 23465 |

INP non è stato misurato e resta `null`. L’unico page error è avvenuto su `/software` a 1440×900 nel primo campione; il runner registra il conteggio ma non la causa, quindi il campione è escluso dalle metriche. I sei campioni `/software/packlog` hanno atteso senza successo `#software-project-title` per 15 s: la build non contiene `production-dist/software/packlog/index.html` e non è stato fabbricato un fallback o pubblicato contenuto non approvato. Questi casi restano incompleti.

Variabilità da non nascondere nella mediana: home mobile CLS0,2676 in tutti e tre i campioni, desktop da0 a0,1170; Fotografia mobile da0 a0,0427. Min/max e singoli campioni rimangono nell’envelope. La review Codex ha verificato raw, 10 celle importabili e cleanup; 21 test mirati in4file PASS dopo l’ultima correzione. Il titolo `software-home-title` compare tra le sorgenti mobili che cambiano rettangolo, ma non identifica da solo la causa. Prossimi approfondimenti: asset/font approvati e caricamento degli stili della home; causa del singolo errore Software; dettaglio progetto quando sarà pubblicabile. Nessun fix UI o soglia automatica è stato applicato.

## Limiti e importazione

Le risposte API e immagini sono fixture sintetiche locali. Il foglio CSS Google Fonts è intercettato e sostituito con CSS vuoto: digest dei font e comparabilità del font finale non disponibili (`fontDigest: null`). Il browser ha usato contesti isolati freschi, ma `transferSize` nullo/zero per risorse cache/fixture rende i subtotal incompleti; `pageTotalTransfer` resta `null`. Il catalog digest è anch’esso `null`.

L’envelope è stato importato con `importQualityEnvelope` vincolando SHA ed environment attesi e passato al modello qualità con il catalogo corrente: tutte le 10 celle `sourceSuite: qa:performance` sono state risolte, `UNVERIFIED`; il modello non ha prodotto né approvato uno score. Il catalogo contiene anche altre celle performance non QX4.

La cattura storica su SHA `226e59e` conserva per ciascuna attribution ID/attributi allowlisted e rettangoli, ma non il `startTime`/`value` dell’entry associata: l’associazione sorgente→shift non è ricostruibile dai raw già scritti. Il runner aggiornato dopo la misura conserva quei due campi numerici validati; questa correzione non modifica l’envelope storico e non è stata eseguita un’altra misura.

Artefatti: [envelope.json](../../.superpowers/qa/qx4-performance-fixed/envelope.json) e [raw-samples.json](../../.superpowers/qa/qx4-performance-fixed/raw-samples.json). Questo risultato non chiude i gate umani per prove reali, contenuti, privacy, design o accettazione.
