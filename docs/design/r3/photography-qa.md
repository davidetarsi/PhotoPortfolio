# R3A Photography — QA locale

Specifica vincolante: [Atlante fotografico R3A](./photography-spec.md). Piano eseguito: [R3A](../../superpowers/plans/2026-10-01-personal-r3-photography.md). Per la prova visuale dei componenti reali usare la [preview locale](./preview.html).

## Struttura e responsabili

`PhotoAtlas` mantiene la selezione per slug e l'azione Prossima serie. `AlbumPrint` rende ogni stampa con selettore nativo e link diretto; il suo stato locale registra solo il fallimento visuale della cover e viene rimontato quando cambia slug o URL. `OpeningPhoto` possiede lo stato dell'hero e viene rimontato sul cambio URL. L'anteprima riprova al cambio slug/URL e al ritorno a una serie già fallita. `AtlasArtwork` è un SVG decorativo senza contenuto interattivo o dati geografici; la bussola è un SVG separato nella riserva in flusso sotto le stampe. La scheda del giornale precede sempre le serie successive.

| Modalità | Regola CSS prevista | Verifica browser |
| --- | --- | --- |
| Base sotto 44rem | Una colonna; intro, stampe, bussola in riserva, giornale e CTA in flusso | Pending |
| Da 44rem | Intro e stampe su due colonne | Pending |
| Da 64rem, landscape, altezza ≥521px | Stampe su tre colonne sfalsate | Pending |
| Portrait o altezza ≤520px | Stampe in una colonna | Pending |
| Riduzione movimento attiva | Rotazioni, transizioni e animazioni rimosse | Pending nel browser |

I test CSS coprono queste regole come guardie strutturali; non provano geometria, overflow o intersezioni. La preview consente di selezionare 0/1/3/8 serie, titolo/identità/bio con parole senza spazi, copertina assente/fallita, hero normale/assente/fallito e dati in errore. Usa una sola istanza reale di `PhotoAtlas`, illustrazioni SVG `data:` sintetiche e link locali dimostrativi. Il fixture è solo documentazione e non è incluso nel bundle di prodotto.

## Corrispondenze col concept e scelte

- Carta chiara, costa stratificata e curve ancorate in basso a sinistra, batimetrie, rotta tratteggiata, pin e rosa dei venti SVG in riserva dedicata: ricostruzione vettoriale locale ispirata al riferimento, senza copiare il JPG.
- Nota d'identità con nastro decorativo, copertine in cornici tipo stampa e giornale di bordo sotto la carta: gerarchia e materiali riprendono il concept, mentre tutti i contenuti restano in flusso.
- Hero configurata resta distinta dalle copertine. Se il caricamento fallisce appare il messaggio testuale; cover e anteprima mostrano `Copertina non disponibile`.
- Nessun nome di luogo, coordinate o didascalia inventata nell'artwork. I colori supplementari sono confinati alla decorazione; testo, controlli, focus e spaziatura consumano i token R2.
- SVG e proporzioni sono una prima ricostruzione tecnica, non l'artwork finale approvato né una corrispondenza pixel-perfect. L'header di navigazione rimane quello esistente.

## Verifiche locali

RED iniziale: `npx vitest run custom/photography/PhotoAtlas.test.jsx` → 1 file, 16 passati e 4 falliti intenzionalmente. I fallimenti erano fallback/reset di cover, hero e preview, e bussola mancante nell'SVG. RED della correzione review: stessa suite Photography più preview, 18 passati e 6 falliti intenzionalmente su roundtrip A→B→A, bussola in riserva dedicata e controlli demo long/hero. L'ordine della scheda rispetto alle serie aggiuntive e il wrap tra l'ottava e la prima serie erano già verdi.

GREEN finale mirato: `npx vitest run custom/photography/PhotoAtlas.test.jsx custom/photography/photo-atlas.css.test.js docs/design/r3/preview.test.jsx custom/design-system/design-system.test.js custom/ui/primitives.test.jsx` → 5 file, 39 test passati. Comprende stati immagine e roundtrip URL/slug, selezione/link, preview locale, primitive e token R2.

`npm test` → 99 file, 803 test passati e 1 skipped; eseguito prima dell'ultima correzione consolidata della review. `npm run build` dopo la correzione → build riuscita; il fixture `R3A local atlas fixture` non compare in `dist` e `docs/design/r3/preview.html` non è emessa nel bundle. `git diff --check` dopo la correzione → nessun errore. Non sono state aggiunte dipendenze.

## Accettazione ancora pending

- Review visuale da browser del controller su `/fotografia` e sulla preview: 320, 390, 768, 1024, 1440 px; 703/704/705 e 1023/1024/1025; 844×390 e 1024×1366 portrait. Misurare overflow, bounds e intersezioni di titoli/controlli, pannello prima della lista, focus, link e selezione/Next, oltre a reset delle immagini.
- Il browser finale non è stato verificato da questo task. Non dedurre dimensioni o mancanza di sovrapposizioni dal CSS o da jsdom.
- R3B Software resta aperta. Restano aperti font distribuiti, artwork finale, teaser, shell About/galleria, zoom, VoiceOver, telefono reale e verifiche staging/R5–R6. I quattro gate live R0 non vengono modificati né dichiarati chiusi.
