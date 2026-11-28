# Contenuti dei progetti Software

## Pubblicazione delle pagine

La pagina indice è disponibile su `/software`; ogni file valido genera anche una pagina
statica condivisibile su `/software/<slug>`. Il registro F3 legge l'indice prodotto da
M5 durante la build e crea HTML soltanto per gli slug dichiarati. Un percorso inesistente
non viene pubblicato; il fallback di sviluppo mostra la pagina non trovata con `noindex`.

Prima di avviare la build, esegui:

```bash
npm run content:build
npm run build
```

Gli artefatti sono scritti in `public/generated/software/` e copiati in
`dist/generated/software/`; sono output ignorati da Git. L'indice resta valido anche
quando `content/projects/` è vuota: in quel caso contiene `[]`, `/software` mostra uno
stato vuoto e non viene creata alcuna pagina dettaglio.

La CTA primaria usa il primo URL disponibile in questo ordine: `productUrl`, `storeUrl`,
`caseStudyUrl`. `repositoryUrl`, se presente, compare come link secondario; se manca,
non viene mostrato alcun placeholder e il progetto resta completo. Nessuna pagina o
rotta software viene aggiunta al Worker: F3 genera HTML statico e il browser legge i JSON
prodotti da M5.

Canonical e `og:url` delle pagine pubbliche sono aggiunti soltanto quando
`PUBLIC_SITE_ORIGIN` contiene un'origine HTTPS pubblica valida, passata alla build Vite.
Senza configurazione non vengono dedotti dall'host di preview; le cover site-relative
diventano URL assoluti solo quando l'origine è disponibile. La stessa variabile nel Worker
governa gli album e la sitemap. `/sitemap.xml` comprende le pagine pubbliche statiche, i
dettagli presenti nell'indice M5 e gli album raggiungibili: se l'origine, l'indice o il
manifest album manca o non è valido, risponde `503` con `Cache-Control: no-store`, senza
pubblicare una sitemap parziale. Configurazione reale e dominio attendono la decisione C3.

I file `content/projects/<slug>.md` sono l'unica fonte dei progetti pubblicati. Un file assente significa che il progetto non compare; non vengono importati README, dati GitHub o contenuti remoti. La directory può restare vuota: la build produce un indice `[]` senza schede segnaposto.

## Preview locale delle bozze non pubblicabili

Le bozze autorizzate come punto di partenza sono in `docs/drafts/software-projects/`, fuori dalle sorgenti M5. Per visualizzarle con i componenti Software reali, avvia il server dedicato:

```bash
npm run projects:preview
```

Apri una di queste URL:

- `http://127.0.0.1:4175/software`
- `http://127.0.0.1:4175/software/packlog`
- `http://127.0.0.1:4175/software/photo-portfolio-template`

La preview legge Markdown e cover placeholder solo in memoria, mostra un avviso visibile e invia `X-Robots-Tag: noindex, nofollow` e `Cache-Control: no-store`. Non copia file in `public/`, non aggiorna gli artefatti M5 e non è una modalità di build o deploy. Il normale `npm run content:build` e `npm run build` continuano a escludere queste bozze. Modifica Markdown, manifest o SVG solo dopo aver fermato il processo e riavvialo per caricare le modifiche.

Questa anteprima serve a discutere struttura e resa, non approva ruolo, stato, risultati, CTA, testo o cover per la pubblicazione. Sostituisci i placeholder e porta i contenuti in `content/projects/` soltanto dopo la revisione editoriale esplicita. Le immagini/GIF incluse nel README non costituiscono un link a una demo interattiva o a uno store.

Il server è limitato a `127.0.0.1:4175`, non apre automaticamente il browser e non tenta un host alternativo. Fermalo con `Ctrl-C`. Se il sistema nega il bind locale (`EPERM`/`EACCES`) o la porta è occupata, non cambiare il bind a `0.0.0.0`: usa un terminale locale autorizzato o libera la porta. La preview via browser deve essere verificata separatamente dai test offline; i test HTTP opt-in non equivalgono a una revisione visuale.

Per ripetere lo smoke browser locale con API e immagini sintetiche isolate:

```bash
npm run qa:browser
```

Il comando usa Chromium Playwright; su macOS si può selezionare Chrome installato con `QA_BROWSER_CHANNEL=chrome npm run qa:browser`. Screenshot e report sono salvati in `.superpowers/qa/browser/`. Axe registra la baseline corrente senza renderla un gate di accessibilità; `--strict-a11y` è riservato alla fase A2.

Il server esporta anche `createProjectsPreviewServer({ root, port: 0 })` per test concorrenti: riserva una porta loopback effimera tramite Node, poi la rilascia prima del bind Vite. Poiché Vite normalizza `0` a una porta predefinita, questa allocazione evita quel fallback; resta una breve race tra reservation e bind, che con `strictPort` fallisce esplicitamente con `EADDRINUSE` senza cambiare porta.

## Schema del front matter

```md
---
title: "Nome pubblico del progetto"
slug: "nome-progetto"
summary: "Una descrizione breve per card e metadati."
status: "active" # active | completed | archived
featured: false
order: 10
cover: "/projects/nome-progetto/cover.webp"
technologies:
  - Flutter
  - Supabase
productUrl: "https://example.com"
repositoryUrl: "https://github.com/owner/repository"
storeUrl: "https://example.com/store"
caseStudyUrl: "https://example.com/case-study"
startedAt: "2024-01-15"
completedAt: "2024-06-30"
role: "Sviluppo mobile e architettura"
---

## Problema

Descrivi il bisogno affrontato, le scelte tecniche e il risultato.
```

L'esempio è documentazione dello schema: non è un progetto pubblicato e non va copiato nella directory dei contenuti senza redazione. I campi obbligatori sono `title`, `slug`, `summary`, `status`, `featured`, `order`, `cover` e `technologies`. I campi URL e le date sono facoltativi; quando presenti, gli URL devono usare HTTPS e le date il formato ISO `YYYY-MM-DD`. Il repository è facoltativo e accetta solo un URL `https://github.com/<owner>/<repo>` senza query o fragment.

Lo `slug` deve contenere lettere minuscole, numeri e trattini singoli, corrispondere al nome del file e non usare namespace riservati del sito o del template. `cover` è obbligatoria e in M5 punta a un asset locale sotto `/projects/<slug>/`; la scelta dell'hosting delle cover, incluso un eventuale uso di R2, resta aperta. Le immagini nel corpo Markdown devono essere locali e avere testo `alt` non vuoto.

Il corpo è Markdown e viene convertito in HTML durante la build, poi filtrato con una allowlist di tag e attributi. Non inserire script, stili, iframe o markup SVG: vengono rimossi. I link nel corpo possono essere HTTPS o relativi al sito. I dati generati sono JSON statico sotto `public/generated/software/`, escluso da Git; il Markdown sorgente resta tracciato.

`featured` seleziona solo i progetti destinati alla futura home; l'indice Software include tutti i progetti pubblicati. La build ordina prima per `order`, poi per `slug`. Un link GitHub resta un normale link editoriale: il sito non interroga GitHub né verifica la visibilità del repository e non richiede token.

M5 prepara l'indice e un JSON dettagliato per progetto. M6 registra con F3 `/software` e le pagine statiche `/software/<slug>`, usando i metadati dell'indice per le voci `{ slug, title, description, image }`. Il Worker non riceve nuove rotte: le pagine sono generate come HTML statico e i dati runtime sono letti dagli artefatti M5.
