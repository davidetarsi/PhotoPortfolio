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
