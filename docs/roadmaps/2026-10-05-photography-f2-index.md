# Fase 2 fotografica — indice, decisioni e coda Luna → Codex

**Data:** 2026-10-05. **Stato:** cinque piani scritti, proposta da approvare;
nessuna implementazione F2 avviata. Baseline `297cae5` in
`/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`.
**Aggiornamento 2026-10-07:** Davide conferma G01, Adriatico centrale con le Marche,
e G02, costa panoramica regionale senza dettaglio di singoli porti o spiagge.
Le altre decisioni, l'approvazione complessiva e l'esecuzione restano aperte.

Questo è il punto di ingresso della Fase 2. Leggere prima la
[specifica proposta](../superpowers/specs/2026-10-05-photography-geography-phase-2-design.md).
La [roadmap generale](2026-10-05-atlante-fotografico-immersivo.md) resta valida;
qui se ne rendono eseguibili i cinque step, senza approvare al posto di Davide
le decisioni ancora aperte. La richiesta attuale autorizza i documenti, non gli agenti.

## Coda, dipendenze e completamento

| Piano | Dipende da | Uscita per review Codex |
| --- | --- | --- |
| [F2.1 — contratto geografico e fonte](../superpowers/plans/2026-10-05-photography-f2-1-geographic-contract.md) | Approvazione spec/piani; G01/G02/G05; proposte tecniche T01–T03 accettate | Config dell'area, proiezione pura testata, input locale con licenza/revisione/hash, build offline documentata; nessuna carta prodotto ancora cambiata. |
| [F2.2 — costa e griglia SVG](../superpowers/plans/2026-10-05-photography-f2-2-geographic-artwork.md) | F2.1 APPROVED; G07 | Geometria deterministica, costa autentica/griglia allineate, resize senza deformazione; nessun pin decorativo presentato come reale. |
| [F2.3 — serie, coordinate e collisioni](../superpowers/plans/2026-10-05-photography-f2-3-series-locations.md) | F2.2 APPROVED; G03/G08 | Sidecar opzionale, join senza alterare API, punti/gruppi/stampe leggibili, ogni serie sempre raggiungibile; fixture non pubblicate. |
| [F2.4 — confronto desktop degli overlay](../superpowers/plans/2026-10-05-photography-f2-4-desktop-interaction.md) | F2.3 APPROVED; G04 conferma confronto | Preview comparabile sheet/laterale con identico contenuto, dialogo/accessibilità invariati; scelta visiva registrata o esplicitamente aperta, senza switch prodotto arbitrario. |
| [F2.5 — QA integrata e consegna](../superpowers/plans/2026-10-05-photography-f2-5-integrated-qa.md) | F2.1–F2.4 APPROVED | Test/build/HTTP/browser, controlli geografici indipendenti e budget misurati, screenshot e report del candidato; accettazione manuale e gate live distinti. |

## Decisioni che spettano a Davide

Non occorre che Davide scelga formule, librerie o formati tecnici. Occorre invece
decidere cosa racconta la mappa, cosa deve mostrare e quale compromesso visivo è accettabile.
G01 e G02 sono **CONFERMATE** il 2026-10-07; le altre righe sono **APERTE**, non implicite
approvazioni della raccomandazione. I limiti numerici sono una proposta tecnica
da verificare nella composizione, non coordinate approvate esplicitamente da Davide.

| ID | Cosa decidere | Raccomandazione da confermare | Alternativa / conseguenza | Blocca |
| --- | --- | --- | --- | --- |
| G01 — CONFERMATA 2026-10-07 | Inquadratura geografica | Adriatico centrale con le Marche e contesto circostante, scelto da Davide. Rettangolo tecnico candidato 11.5–16°E / 42–45°N | Verificare il ritaglio mantenendo quest'area; non restringere alle sole Marche o estendere ad altre aree senza nuova scelta. | Area definita; limiti tecnici da verificare in F2.1/F2.2 |
| G02 — CONFERMATA 2026-10-07 | Quanto deve essere riconoscibile la costa | Panorama regionale illustrato, scelto da Davide; niente dettaglio di singoli porti, baie o spiagge | La fonte tecnica resta T01 da approvare/verificare; non introdurre dettaglio locale o precisione nautica implicitamente. | Livello di dettaglio definito; fonte da verificare in F2.1 |
| G03 | Significato/pubblicità della posizione e casi senza punto | Punto rappresentativo pubblico facoltativo, scelto manualmente; nessuna posizione per raccolte generiche/multi-località senza luogo approvato, tutte comunque nell'elenco | Luoghi precisi, più punti o percorsi per serie richiedono altro modello e review privacy. Una coord pubblicata nel file è visibile anche se nascosta nell'UI. | F2.3 |
| G04 | Metodo di scelta dell'overlay desktop | Preparare confronto sheet/laterale modale; mantenere sheet sul sito finché Davide non sceglie | Scegliere subito laterale evita confronto, ma va aggiornato F2.4. Un pannello non-modale è un cambio architetturale, non solo CSS. | Avvio F2.4; scelta finale non blocca QA se resta sheet |
| G05 | Carta fissa o navigabile | Carta fissa senza zoom/pan, area sempre intera | Mappa navigabile: cambiano librerie, interazioni, caricamento e piani; non entra come extra a fine task. | F2.1 |
| G07 | Griglia e dettagli nautici | Coordinate della griglia reali e poche etichette; niente profondità/rotte inventate | Carta più pulita senza griglia: semplifica F2.2. Batimetria reale: nuova fonte e lavoro separato, non incluso. | F2.2 |
| G08 | Compromesso stampe/affollamento | Tutti i punti localizzati; massimo tre stampe dove entrano, altrimenti pin/gruppi. Nessun album escluso dall'elenco | Stampe sempre visibili anche mobile: richiede più spazio/scroll e diversa strategia collisioni; scegliere prima di F2.3. | F2.3 |

G06 (menu nella bussola sulle altre pagine) resta **rimandata, fuori Fase 2**.
Non bisogna risponderle per avviare questa coda. La scelta G03 conferma anche il
fallback delle serie fuori area: non spostarle artificialmente sulle Marche.

### Input che non servono per iniziare

- Coordinate vere di tutte le serie: il sidecar nasce vuoto e i percorsi vengono
  provati con fixture sintetiche. Davide potrà fornire slug + luogo rappresentativo
  approvato prima della pubblicazione dei punti reali.
- Foto definitive: copertine disponibili/fallback e fixture locali bastano per QA.
- Dominio delle foto, cambio `/fotografia` → `/photography`, origine canonica e
  testi Software finali: gate separati, non prerequisiti geografici.
- Scelta definitiva sheet/laterale: il confronto può essere consegnato mantenendo
  la sheet attuale. Non dichiarare però approvazione estetica in sua assenza.

## Proposte tecniche del coordinatore

| ID | Proposta | Evidenza / arresto |
| --- | --- | --- |
| T01 | Natural Earth Land 1:10m locale; revisione/hash/licenza bloccati in F2.1 | Pubblico dominio, dati generalizzati. Verificare resa nell'area: nessun claim di accuratezza locale/nautica. Fonte diversa richiede nuovo gate G02. |
| T02 | Mercator nord in alto, SVG offline; `d3-geo` solo devDependency esatta, nessun motore nel browser | Un frame condiviso tra geometria e pin. Winding/clipping testati; nessun import d3 dal codice custom runtime. |
| T03 | ≤150 KiB gzip geometria, ≤15 KiB gzip JS runtime aggiuntivo, nessuna richiesta cartografica esterna | Budget proposti, non misure già raggiunte. Superamenti richiedono correzione o decisione esplicita; mai PASS alzando la soglia. |

Approvare le raccomandazioni G01–G05/G07/G08 e T01–T03 è sufficiente per rendere
esecutiva questa variante. Prima degli agenti Codex aggiorna lo stato delle righe,
riporta le eventuali scelte diverse in spec/piani e verifica tutti i contratti.

## Protocollo del ciclo autonomo (dopo autorizzazione)

1. Verificare Git/checkout isolato, nessuna modifica estranea; non usare la copia
   principale su `staging` e non fare reset, merge, push o deploy.
2. Consegnare a **un Luna 6** la spec, il solo piano corrente e il checkpoint base.
   Contesto breve; l'implementatore non crea altri agenti. Le microtask TDD del
   piano sono svolte dallo stesso agente senza una nuova review ad ogni test.
3. Luna consegna diff, RED/GREEN reali, comandi/exit, limiti e commit locali.
4. Codex fa review del diff/contratti e ripete verifiche pertinenti. Se ci sono
   finding, correzione con lo stesso Luna; nessun piano successivo durante il fix.
5. Solo dopo APPROVED e checkpoint pulito, avviare un nuovo Luna per il piano
   successivo. Regressione completa in F2.5, non giro integrale per ogni microtask.
6. STOP su scelta di prodotto non approvata, fonte inadeguata/licenza incerta,
   budget non rispettato, dato privato necessario o scope remoto. Registrare il
   punto e fare una sola domanda mirata; non inventare coordinate né chiudere gate.

## Avanzamento

- [x] Spec proposta e cinque piani scritti; collegati dal README.
- [x] Contratti e link controllati dal coordinatore sul pacchetto documentale.
- [x] G01: Davide sceglie Adriatico centrale con le Marche (2026-10-07).
- [x] G02: Davide approva il dettaglio panoramico regionale (2026-10-07).
- [ ] Davide definisce/approva G03–G05/G07/G08 e T01–T03.
- [ ] Spec e piani aggiornati alle scelte, approvati; esecuzione locale autorizzata.
- [ ] F2.1 implementata / review.
- [ ] F2.2 implementata / review.
- [ ] F2.3 implementata / review.
- [ ] F2.4 implementata / review; scelta estetica distinta dalla review tecnica.
- [ ] F2.5 implementata / review.
- [ ] Accettazione visuale finale, telefono, zoom reale 200% e VoiceOver.

**Gate permanenti da ricordare:** bucket privati reali; protezioni configurate;
eventuale migrazione messaggi; verifica completa in staging. Fase 1 tecnica è
revisionata, ma accettazione manuale resta aperta. Contenuti, origine canonica,
slug della pagina e release non vengono risolti automaticamente dalla Fase 2.
