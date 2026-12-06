# R3A Photography — QA locale

**Stato:** implementato da un solo agente Luna6 e revisionato da Codex; verifica locale conclusa il 2026-10-02. Nessun merge, push o deploy.

Specifica vincolante: [Atlante fotografico R3A](./photography-spec.md). Piano eseguito: [R3A](../../superpowers/plans/2026-10-01-personal-r3-photography.md). Per la prova visuale dei componenti reali usare la [preview locale](./preview.html).

## Struttura e responsabili

`PhotoAtlas` apre la scheda solo su richiesta e conserva lo slug nel solo stato overlay; `Prossima serie` cambia contenuto senza riaprire il dialogo o spostare il focus. `AlbumPrint` rende ogni stampa con pulsante dialogo e link diretto; il suo stato locale registra il fallimento visuale della cover. La scheda editoriale è in un portal modale dal basso, con contenuto scorrevole e chiusura persistente; le serie aggiuntive restano nel normale flusso della pagina. `AtlasArtwork` è un SVG decorativo senza contenuto interattivo o dati geografici; la bussola è un SVG separato nella riserva in flusso sotto le stampe.

| Modalità | Regola CSS prevista | Verifica browser |
| --- | --- | --- |
| Base sotto 44rem | Una colonna; intro, stampe, bussola in riserva, giornale e CTA in flusso | Pass locale320/390/703 |
| Da 44rem | Intro e stampe su due colonne | Pass locale704/705/1023 in landscape |
| Da 64rem, landscape, altezza ≥521px | Stampe su tre colonne sfalsate | Pass locale1024/1025/1440 |
| Portrait o altezza ≤520px | Stampe in una colonna | Pass locale768×1024,1024×1366 e844×390 |
| Riduzione movimento attiva | Rotazioni, transizioni e animazioni rimosse | Pending nel browser |

I test CSS coprono le regole di impaginazione della carta come guardie strutturali; non provano geometria, overflow o intersezioni del sheet. La preview consente di selezionare 0/1/3/8 serie, titolo/identità/bio con parole senza spazi, copertina assente/fallita, hero normale/assente/fallito e dati in errore. Usa una sola istanza reale di `PhotoAtlas`, illustrazioni SVG `data:` sintetiche e link locali dimostrativi. L'ingresso F1 parte con gli overlay chiusi; Menu, Tutte le serie e le stampe aprono i dialoghi reali. Il fixture è solo documentazione e non è incluso nel bundle di prodotto.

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

## Review finale Codex

Conclusa il 2026-10-02 sul commit prodotto `820d45f`. Spec compliance e qualità: pass nel perimetro locale. Il piano e la review sono di Codex; tutto il codice e le correzioni sono dello stesso implementatore Luna6.

Correzioni richieste: reset delle immagini anche nel roundtrip A→B→A e cambio album; bussola separata dal background perché prima coperta dalle stampe; stampe limitate a20rem e costa ancorata basso-sinistra; fixture con parole senza spazi e stati hero. I test RED della correzione e i risultati mirati sono riportati sopra; nessun allargamento a source generico, dipendenze o infrastruttura.

Verifica indipendente finale: `npm test`99 file, **805 passati e1 saltato**, uscita0; `npm run build`115 moduli, uscita0; `git diff --check` pulito. Nessuna modifica ai percorsi esclusi dal piano; build senza fixture/harness R3 e con un link tema per ogni pagina pubblica, zero per admin. La suite803 precedente è storica, non il risultato finale.

Browser reale sui componenti, con viewport effettivamente misurato:320×900,390×844,768×1024,1024×768,1440×960,703/704/705×650,1023/1025×768,844×390,1024×1366. In modalità8album con nome/bio/titoli senza spazi: nessun overflow della pagina, bounds entro viewport, nessuna intersezione tra identità/hero/stampe/bussola, target principali≥44px. Il giornale precede la lista aggiuntiva; Space sull'ottava serie e Enter su Next tornano alla prima con CTA coerente e focus3px.

Copertine/hero invalidi danno fallback espliciti e nessuna immagine rotta; tornando alle illustrazioni valide ci sono10 immagini caricate e zero fallite. Una serie non mostra Next; empty ed errore rete non mostrano un pannello fittizio e mantengono messaggio e azione pertinenti. Entrambi gli SVG sono aria-hidden/focusable=false.

Pagina reale `/fotografia` verificata a320/1440: identità configurata, due serie Sport/Around the world e URL invariati, una nav e un tema valido, nessun overflow. **Le cover non sono disponibili nel contesto locale:** questa verifica attesta i fallback e l'integrazione, non disponibilità, qualità o prestazioni delle foto reali. Preview della sessione: `http://127.0.0.1:5174/docs/design/r3/preview.html`; override viewport ripristinato.

| Checklist UX raggruppata | Esito e confine |
|---|---|
| Tipografia, spazi, superfici, consistenza, selezione non solo colore | Pass locale: token R2 e controlli condivisi, stampa/pannello con testi lunghi; resa finale font resta aperta |
| Target, focus, HTML nativo e decorazioni non interattive | Pass sui controlli verificati; annunci VoiceOver e focus su altri percorsi restano da provare |
| Stati empty/errore/asset assente e recupero | Pass locale: messaggi distinti, fallback e Next/link operabili |
| Zoom, lettura assistiva, movimento ridotto reale, dispositivo fisico | Non verificati; gate R5 aperto, nessuna certificazione WCAG dichiarata |
| RTL, autenticazione, modali, cancellazione/undo, notifiche, biometria, permessi OS | N/A a questa modifica: non implementati o modificati in R3A |

## Accettazione finale e passi aperti

R3A è completata **localmente**, non l'intera R3 né il rilascio. Il confronto col concept conferma carta, nastro, cornici, costa/rotta/bussola e giornale; la griglia cresce con i contenuti e il mobile privilegia una colonna leggibile, quindi non replica le coordinate strette del JPG. Il nuovo artwork è un candidato da valutare, non approvazione finale implicita.

Prossime priorità:1) definire/approvare la composizione R3B Software;2) approvare artwork/font e provare con fotografie reali;3) QA R5 (zoom, VoiceOver, reduced-motion effettivo) prima di staging/R6. Teaser e shell About/galleria restano decisioni aperte, non risolte qui.

**Da chiudere:** bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging. Registro canonico: [baseline R0](../../security/r0-baseline.md).
