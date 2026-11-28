# QX5 — Revisione SEO tecnica

Questo controllo locale produce un envelope collegato allo SHA del codice, le celle di copertura QX1 e un report operativo. È diagnostico e non decide da solo un gate di pubblicazione.

## Esecuzione

```sh
npm run qa:seo -- --out .superpowers/qa/qx5-seo
```

La directory deve essere nuova e privata. Il runner richiede HEAD verificato e worktree pulito, esegue la normale `npm run build` con `prebuild` e `atlas:check`, usando una directory production nuova sotto l’output del run. Registra SHA e pulizia anche dopo la build. La build fallita, una rotta mancante o un ambiente non verificato non diventano PASS.

`PUBLIC_SITE_ORIGIN` può essere fornita nell’ambiente o con `--origin`; non viene inventata né dedotta dall’host di preview. Se manca, canonical e Open Graph dipendenti risultano BLOCKED, mentre i controlli indipendenti continuano.

## Copertura

Il parser legge l’HTML iniziale della home, Software, About e Fotografia con JSDOM, che non esegue gli script. Controlla title, description, H1, canonical, robots, `og:url`, attributi alt e link. Gli URL esterni sono raccolti senza richieste. I link interni vengono confrontati solo con rotte note; destinazioni dinamiche senza manifesto completo restano UNVERIFIED. I titoli uguali tra pagine sono raccomandazioni editoriali, non errori automatici. Non vengono imposti limiti arbitrari di caratteri.

Il Worker reale è esercitato localmente con indici sintetici per la sitemap, il caso senza origine e gli indici vuoti. `rewriteHead` è verificato con metadata album sintetici. Queste prove non attestano i binding R2 correnti o gli album pubblicati. L’assenza di `sitemap.xml` in `dist` non viene usata per inferire l’assenza dell’endpoint Worker.

JSON-LD malformato è FAIL; JSON-LD valido è UNVERIFIED per la revisione semantica. Se assente, è NOT_APPLICABLE solo tramite il motivo esatto previsto nel catalogo per il singolo check JSON-LD.

In questo checkout `content/projects` contiene solo `.gitkeep`: `/software/packlog` non viene emessa né verificata. La copertura del catalogo progetti è quindi limitata; il runner non genera contenuti o rotte fittizi nella build personale.

Non si misurano indicizzazione, ranking, impression o traffico. Non sono contattati motori di ricerca, domini, preview o servizi esterni; non si modificano contenuti o metadata.

## Esito della run locale

Eseguita una sola volta la CLI con `PUBLIC_SITE_ORIGIN` assente, sullo SHA `c5bba7db5e376c95947a9bb735916f68361aa68a`. Build production standard riuscita; controlli di SHA e pulizia prima/dopo riusciti. Il report ha 41 celle: **20 PASS, 4 FAIL, 13 BLOCKED, 0 UNVERIFIED, 4 NOT_APPLICABLE**. `coreStatus` è PASS, ma `coverageStatus` è FAIL.

I quattro FAIL riguardano il solo H1 nell’HTML iniziale: nessun H1 statico trovato per Home, Software e Fotografia; About contiene un H1 vuoto. JSDOM non esegue React: questi risultati descrivono l’HTML statico, non il DOM dopo hydration e non provano da soli un difetto dell’interfaccia renderizzata. La verifica del rendering effettivo resta aperta.

Anche i PASS sugli attributi alt si riferiscono ai soli tag iniziali, talvolta assenti: non attestano tutte le immagini create da JavaScript. L’exit0 della CLI significa che l’analisi diagnostica è terminata, non che la SEO sia verde o il gate di release superato. Codex ha verificato indipendentemente 74test in6file e reimportato le41celle, identiche al report salvato.

I 13 BLOCKED sono i controlli di canonical, `og:url` e link delle quattro rotte, che dipendono dall’origine pubblica, più la verifica runtime della sitemap. Sono BLOCKED perché l’origine non è stata configurata, non perché sia stato scelto un fallback. I quattro JSON-LD assenti sono NOT_APPLICABLE secondo la motivazione esplicita del catalogo.

Le prove locali del Worker, con origine e dati sintetici, hanno restituito sitemap HTTP 200 con sei URL pubbliche attese, sitemap degli indici vuoti HTTP 200 valida, caso origine mancante HTTP 503 con `Cache-Control: no-store`, e contratto di head album PASS. Non attestano il runtime Cloudflare o i dati R2 reali.

Envelope importato e ricostruito contro il catalogo SEO corrente: 41 osservazioni e 41 celle; celle ricostruite identiche a `quality.json`. Ambiente registrato: macOS arm64, Node `v25.8.1`, Vite `8.1.3`, JSDOM `29.1.1`.

Report e prove sono locali in `.superpowers/qa/qx5-seo/`; la directory è privata (0700) e i report/envelope principali hanno permessi 0600. Evidenze: `envelope.json`, `quality.json`, `quality.md`, `seo-review.md`, HTML della build, XML sitemap e album head sintetici, più `worker-contracts/contracts.json`. Non sono state interrogate risorse esterne o binding reali. Origine pubblica, audit semantico/editoriale, sitemap runtime effettiva, rotte/progetti assenti dal catalogo e verifiche manuali su device restano da completare.

Consultazione locale: [report qualità](../../.superpowers/qa/qx5-seo/quality.md), [envelope](../../.superpowers/qa/qx5-seo/envelope.json). Gli artefatti ignorati dal Git non sono distribuiti insieme al repository.
