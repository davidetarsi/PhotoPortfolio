# T1 — Dipendenze e parser front matter

Data: 2026-10-10

Ambito: bonifica dipendenze e parser del contenuto Software, solo build locale.

## Esito

T1 completato. I test verificano il contratto YAML esistente e impediscono l'esecuzione di front matter JavaScript. La build locale resta senza progetti pubblicati: `public/generated/software/projects-index.json` contiene `[]`.

## Dipendenze

| Pacchetto/catena | Prima | Dopo |
| --- | --- | --- |
| `wrangler` | 4.146.0 (`^4.107.0`) | 4.149.0 (`^4.149.0`) |
| `gray-matter` | 4.0.3 | 4.0.3 |
| `gray-matter → js-yaml` | 3.15.2 | 4.3.2 |
| `js-yaml → argparse` | `argparse` 1.0.10 → `sprintf-js` 1.0.3 | `argparse` 2.0.1 |
| `source-map-js` | 1.2.1 | 1.2.2 |
| `wrangler → miniflare → sharp` | Wrangler 4.146.0, Miniflare 5.20261001.0-alpha, sharp 0.35.4 | Wrangler 4.149.0, Miniflare 5.20261006.1-alpha, sharp 0.35.5 |

La baseline del brief riportava quattro advisory high e quattro moderate (tre GHSA unici). L'installazione della prima versione prevista, `js-yaml` 4.1.1, ha invece mostrato advisory nuovi per il parser; perciò, dopo aver consultato il coordinatore, è stato scelto `js-yaml` 4.3.2, ultima patch della stessa major disponibile e compatibile. `package.json` fissa questa versione e l'override limitato a `gray-matter` usa `$js-yaml`, rimuovendo la catena YAML 3 senza sostituire o abbassare `gray-matter`.

## Parser e test

`loadProjects(contentDir)` passa a `gray-matter` un engine YAML personalizzato basato su `js-yaml.load`; gli engine `js` e `javascript` rifiutano il contenuto con `JavaScript front matter is not supported`. La diagnostica del filename resta nel `try` esistente. `compileMarkdown`, schema, artefatti e formati pubblicati non cambiano.

I test aggiunti coprono array, booleani, riepilogo multilinea, data quotata, front matter JSON valido, HTML del body invariato, tag YAML `!!js/function` e fixture `---js`/`---javascript` che provano a impostare flag globali; i flag vengono rimossi anche se un'aspettativa fallisce. RED, con `npm test -- custom/software/project-content.test.js`, ha mostrato il caso `js` rifiutato solo in seguito dalla validazione (`title is required`), dopo che l'engine era già stato eseguito. GREEN sullo stesso comando passa con il messaggio di rifiuto previsto e i flag assenti. Un'aspettativa iniziale sulla newline finale del riepilogo è stata corretta per rispettare il trim già previsto dallo schema.

## Verifiche finali

- Test mirati finali: 20/20 passati.
- Suite completa prima delle due aggiunte test-only richieste in review: 136 file passati; 1.076 test passati, 3 saltati. Dopo le sole aggiunte test-only è stata rieseguita la suite `custom/software/project-content.test.js` (20/20); suite completa e build non sono state ripetute perché il codice di produzione e le dipendenze non sono cambiati.
- Build: completata; `content:build` ha prodotto 0 progetti e l'indice è `[]`.
- `npm audit --json`: 0 advisory.
- `npm audit --omit=dev --json`: 0 advisory.
- `npm ls gray-matter js-yaml argparse sprintf-js source-map-js sharp miniflare wrangler`: nessuna dipendenza invalid; catene e versioni sopra indicate.

## Rischio residuo

`gray-matter` inizializza al momento dell'import i suoi engine YAML legacy chiamando `safeLoad`/`safeDump.bind`; js-yaml 4 mantiene export stub deprecati che permettono il bind/import ma generano errore se invocati. L'import è verificato dai test; il percorso del sito passa l'engine YAML personalizzato e non invoca quegli stub. I test respingono i tag JavaScript e i linguaggi `js`/`javascript`; non certificano la resistenza del parser a ogni input ostile o la sfruttabilità remota. La dipendenza resta di sviluppo; l'audit runtime è pulito.
