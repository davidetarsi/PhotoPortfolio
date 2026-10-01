# R2 — design system personale

**Stato:** implementazione R2 locale; revisione finale e QA browser da completare.
**R1:** direzione visiva approvata da Davide il 2026-10-01. L'approvazione copre il tema Software blu notte e Photography carta chiara, non font/artwork finali, rotte, teaser o rilascio.

R2 centralizza scale, colori semantici e controlli, lasciando ogni pagina proprietaria dei propri dati, stato e composizione. La navigazione personale vanilla e le pagine React consumano gli stessi token senza modificare i token generici del template.

## Struttura e ordine

`custom/theme.css` importa, in quest'ordine:

1. `design-system/tokens.css` — scale e stack locali/sistema;
2. `design-system/themes.css` — variabili semantiche per i due temi;
3. `design-system/controls.css` — azioni, selezione, stato, pannello, focus e movimento ridotto.

Il punto di ingresso già supportato dal template collega il tema personale per le pagine pubbliche e lo riporta in fondo dopo gli stili caricati da slot. Non vengono ridefiniti `--color-*`, `--font-*`, `--space-*`, `:root` o `body`.

## Catalogo dei token

| Famiglia | Token |
| --- | --- |
| Spazi | `--personal-space-1/2/3/4/6/8/12`: 4/8/12/16/24/32/48px |
| Interazione | `--personal-target`: 44px; focus 3px con offset 3px; movimento 180ms |
| Raggi | `--personal-radius-1/2/3`: 4/8/16px |
| Testo | corpo 16px/1.5, didascalia minima 12px; stack Sora, IBM Plex Mono e Fraunces con fallback locali/sistema |
| Software | sfondo `#111c24`, superficie `#1a2b35`, testo `#f3f6f4`, attenuato `#d1dcdf`, accento/focus `#8bd9cb`, bordo `#829da0`, testo su accento `#111c24` |
| Photography | sfondo `#f4f0e5`, superficie `#fffdf6`, testo `#253238`, attenuato `#46565d`, accento/focus `#174e63`, bordo `#7f9ca0`, testo su accento `#fffdf6` |

Ogni variabile semantica inizia con `--personal-`. Le scale sono limitate a `.personal-theme` e `.personal-nav`; il tema Software include la navigazione scura, Photography si applica solo al proprio contenuto. Le coppie testo, attenuato, link e testo su azione primaria vengono controllate con luminanza sRGB nei test sorgente; focus ha soglia sorgente 3:1. La prova browser resta necessaria per gli stati effettivamente renderizzati.

## Primitive e proprietari

| Primitiva | Consumatori | Contratto |
| --- | --- | --- |
| `ActionLink` | Home Software, PhotoAtlas, SoftwareProject | Ancora nativa, variante primaria/secondaria/testo; inoltra gli attributi dell'ancora. Il teaser fotografia e la scheda indice restano link composti nativi. |
| `SelectionButton` | Home Software, PhotoAtlas | Pulsante nativo type=button; `aria-pressed` e `aria-controls`; il genitore possiede selezione e fallback. |
| `StatusMessage` | Stati home, PhotoAtlas, indice e dettaglio Software | Contenitore div con titolo h2 opzionale e ruolo esplicito; nessun markup HTML interpretato dai children. |
| `EditorialPanel` | Progetto selezionato home e giornale PhotoAtlas | Sezione con ID e associazione al titolo; non è un live region. |

I case study mantengono il percorso `bodyHtml` già sanitizzato durante la build. La regola per tabelle, `code`, `pre`, blockquote e link usa colori semantici; `pre` e tabelle possono scorrere nel proprio contenitore.

## Uso e QA riproducibile

Per cambiare un colore, modificare la variabile semantica nel selettore tema corrispondente in `custom/design-system/themes.css`, aggiornare il test di contrasto se cambia il ruolo e verificare sia la pagina Software sia Photography. Non aggiungere copie esadecimali nelle pagine. Se si cambia una misura comune, aggiornare `tokens.css` e controllare nav, link, selettori e stati.

Test mirati:

```sh
npx vitest run custom/ui/primitives.test.jsx custom/design-system/design-system.test.js
npx vitest run custom/landing/SoftwareHome.test.jsx custom/photography/PhotoAtlas.test.jsx custom/software/SoftwareIndex.test.jsx custom/software/SoftwareProject.test.jsx
```

Per confrontare i componenti reali in un singolo flusso, avviare `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` e aprire `http://127.0.0.1:5173/docs/design/r2/preview.html`. La tavola usa fixture sintetici locali: non contiene immagini o URL remoti, non fa richieste/fetch, non invia moduli e non entra nella build di produzione. Provare 320, 390, 768, 1024 e 1440 CSS px, landscape breve, tastiera, titoli lunghi, stati singoli e mancanti, più propagazione indipendente dei due temi. Il harness e i test jsdom non attestano geometria, ordine reale degli annunci, zoom o VoiceOver.

## Confini mantenuti e questioni aperte

- La geometria di mappe, circuiti, ombre e gradienti resta locale alle pagine: è decorazione, non palette funzionale. Gli alias storici `--home-*`, `--atlas-*` e `--software-*` puntano solo a token `--personal-*`.
- Breakpoint e composizioni correnti restano invariati in R2; layout e artwork fedeli al riferimento sono R3.
- About, footer e gallerie restano upstream. Non si modificano `/fotografia`, `/software`, `/software/:slug`, `/about` o gli URL album.
- SVG finali, texture e font scaricati/autogestiti restano aperti; gli stack attuali usano font nominati e fallback di sistema.
- Zoom, VoiceOver, riduzione movimento effettiva e staging restano verifiche manuali; le gate live restano aperte.

La review R2 va registrata separatamente da questa implementazione. La specifica R1 conserva le sue evidenze storiche e i limiti di accessibilità manuale.
