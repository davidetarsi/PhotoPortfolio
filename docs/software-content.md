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

I file `content/projects/<slug>.md` sono l'unica fonte dei progetti pubblicati. Un file assente significa che il progetto non compare; non vengono importati README, dati GitHub o contenuti remoti. La directory può restare vuota: la build produce un indice `[]` senza schede segnaposto.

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
