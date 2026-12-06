# R1 — specifica visiva approvata

**Stato:** direzione visiva approvata da Davide il 2026-10-01 per procedere con R2. Il tema Software blu notte e Photography carta chiara sono approvati per l'integrazione personale; composizione desktop, font finali, SVG, teaser, shell condiviso e rotte restano aperti secondo il perimetro seguente. La tavola non certifica conformità WCAG.

## Riferimenti e confini

- Photography desktop/mobile: `/Users/davide/Downloads/photo_2026-09-30_10-54-20.jpg`.
- Software mobile: `/Users/davide/Downloads/photo_2026-09-29_20-40-42 (2).jpg`.
- Non sono stati forniti asset distribuibili: i riferimenti JPG restano locali e non vanno copiati nel repository. La tavola Software desktop è una proposta, non una schermata di riferimento approvata.
- Il prototipo usa contenuti illustrativi e SVG decorativi locali; nessuna fotografia, località, coordinata, azienda o progetto demo rappresenta un contenuto pubblicato.

## Contratto condiviso

La scala spaziale proposta è 4, 8, 12, 16, 24, 32 e 48 px. Testo corrente almeno 16 px, didascalie almeno 12 px, interlinea 1.5 e misura editoriale 60–70ch. I controlli principali mirano a 44×44 CSS px. Il focus deve essere percepibile con un contorno di almeno 3 px; la selezione combina forma/etichetta e stato semantico, non dipende dal colore. Gli stack funzionali usano sans-serif e monospace locali o di sistema; titoli Photography/editoriali usano serif di sistema. L’identità Software usa gerarchia tecnica sans/mono, incluso il titolo scena in monospace. Sora, Fraunces e IBM Plex Mono sono i nomi correnti degli stack; eventuali font scaricati restano fuori da R1/R2.

I campioni sono controllati a 320, 390, 768, 1024 e 1440 CSS px, oltre a larghezze intermedie. Le soglie proposte sono 44rem (704px con root font da 16px) per passare dalla colonna alla scena a due colonne e 64rem (1024px) per la composizione ampia: sono soglie dipendenti dal contenuto, non l’obbligo di avere esattamente due breakpoint. Altezza ridotta, portrait, landscape, testo lungo e zoom devono conservare un normale flusso documento; non si riduce uno screenshot desktop e non si fissa una CTA fuori schermo.

Nel preview sotto 44rem identità, selettori, scena, pannello, azioni e lista sono in colonna; i primi tre controlli sono schede compatte e le voci restanti una lista. Da 44rem i primi tre controlli diventano una griglia a due colonne, ma il pannello e CTA restano sotto la scena e la lista. Da 64rem Photography mostra fino a tre stampe illustrate larghe sulla carta, con nota d’identità e bussola; Software mostra tre chip tecnici su tracciati decorativi. Le voci quattro–otto restano una lista separata; pannello selezionato, teaser Photography e campioni editoriali seguono in flusso normale. La scena e il pannello non sono affiancati. Altezza sotto 520px o viewport portrait da 64rem riportano selettori, lista e confronto a una colonna. Riduzione movimento disattiva trasformazioni e transizioni decorative.

## Photography — proposta carta nautica

Carta chiara color avorio, mare/costa, curve di livello, rotta e bussola come decorazioni SVG aria-hidden. Nota d’identità “taped” e massimo tre illustrazioni demo tipo polaroid sulla scena ampia; ogni entry mostra anche una “Illustrazione demo” SVG autonoma, titolo e testo. Nessun pin significa GPS. Le voci successive restano una lista ordinata e accessibile. Il pannello “giornale di bordo” mostra la selezione con due azioni dimostrative locali e Next. In stato missing-cover compare un fallback testuale. Nessun album demo apre rotte reali.

## Software — proposta circuito scuro

Software rimane la prima identità e primaria nel contenuto. La direzione usa fondo blu notte, tracce circuitali decorative SVG aria-hidden, nota d’identità tipo terminale, chip compatti e pannello tecnico selezionato; titolo scena monospace, contenuti e chip rimangono semantici e utilizzabili da tastiera. La tavola mette due campioni editoriali con identici heading, testo, tags, link campione e codice: il campione scuro usa tipografia terminale, quello chiaro serif editoriale. Da 44rem sono affiancati, sotto questa soglia sono in colonna. Il mini teaser Photography resta un blocco dopo la selezione e non può coprire o spostare fuori flusso la CTA Software. Davide ha approvato la direzione del tema scuro anche su indice/dettaglio; composizione e case study definitivi restano aperti.

## About, gallerie e responsabilità degli asset

About e gallerie usano solo come ipotesi uno shell sobrio condiviso con navigazione attuale; R1 non riscrive gallerie o navigazione. SVG, texture, cornici, tracciati e icone sono decorazione. Una futura fotografia reale sarebbe contenuto e richiederebbe fonte, diritti, alt text e fallback deliberati; nessun fixture di questa tavola può sostituirla. Se manca una copertina, il fallback esplicita che non è disponibile.

## Stati e selezione

Una sola selezione locale per la sezione. All’avvio: Photography, ready, quattro entry. Sono selezionabili Software/Photography, stati ready/empty/loading/error/missing-cover/long-title, conteggi 1/4/8, selezione e prossimo con wrap. Tutti gli stati sono dimostrati per entrambe le sezioni: missing-cover mostra un placeholder di copertina o screenshot, long-title un titolo completo. Cambiare sezione o conteggio resetta la selezione. Con una entry Next è disabilitato. Stati empty/loading/error hanno titolo e messaggio leggibile senza CTA ad album/progetto; empty e error hanno un recupero locale e portano il focus sul primo selettore della vista ready. Azioni demo mostrano una spiegazione locale, senza navigazione o invio.

## Palette dimostrativa e checklist

Il preview usa coppie di colori nominate in `preview.js`/`preview.css`; il test calcola la luminanza sRGB dalle coppie dichiarate. Testo normale almeno 4.5:1; focus e controlli pertinenti almeno 4.5:1 contro la superficie dichiarata. Questo non sostituisce la verifica dei colori e stati finali in browser.

| Categoria | Criterio | Evidenza in questa consegna | Stato |
| --- | --- | --- | --- |
| Layout responsive | 320/390/768/1024/1440 e dimensioni intermedie; CTA e contenuti in flusso | Browser: entrambe le sezioni, 8 voci e titoli lunghi, nessun overflow orizzontale | Pass locale |
| Tastiera/focus | Controlli nativi, focus ≥3px, focus resta sul controllo attivato | Test del recupero focus e controllo browser; controlli misurati almeno 44px in altezza | Pass limitato ai controlli verificati |
| Stato selezione | Un proprietario, `aria-pressed`, shape/label, pannello polite | Test jsdom e API del preview | Verificabile localmente |
| Contrasto | Testo 4.5:1 e focus/controlli 4.5:1 sulle coppie dichiarate | Test luminanza sRGB | Verificabile localmente |
| Movimento | Rispetto di `prefers-reduced-motion` | CSS preview | Verificabile localmente |
| Landscape, bassa altezza | Ordine e reflow reali | Browser a 844×390 e 720×520, nessun overflow orizzontale | Pass locale |
| Zoom e VoiceOver | Reflow con zoom e annunci assistivi | Non verificati in questa consegna | Pendenti |
| Feature solo piattaforma | Notifiche native, biometria, permessi OS | Non presenti in questa tavola | N/A |

Non viene dichiarata certificazione WCAG o conformità legale. Il giudizio completo responsive, zoom e assistive technology resta aperto al controllo browser/manuale. La direzione di palette e temi è approvata; artwork finale, font scaricati, teaser, shell About/galleria e route fotografia restano aperti. `/fotografia` contro `/photography` è una decisione ancora aperta.

## Approvazione R1 — 2026-10-01

Davide: “perfetto, mi piace, andiamo col solito approccio per r2”. La decisione autorizza questa direzione e il refactor R2. Non approva nuove rotte, font/artwork finali, contenuti o gate live. Gli stati di questa review restano evidenze della tavola R1; zoom 200/400%, VoiceOver e reduced-motion effettiva sono ancora da verificare manualmente.

## Revisione finale Codex — 2026-10-01

Implementazione affidata a un solo agente Luna 6, commit `bd62982`; revisione indipendente di Codex sul diff e sul browser. Corrette nello stesso ciclo: stati Software davvero dimostrativi; recupero del focus dopo empty/error; test del contrasto collegati alle variabili CSS e cleanup degli eventi; confronto editoriale chiaro/scuro con contenuti identici e stili isolati; riferimenti documentali durevoli e distinzione fra audit R0 storico e stato attuale. Non restano rilievi bloccanti nel perimetro del prototipo locale.

Evidenze finali: 14 test mirati passati; suite completa 94 file, 775 test passati e 1 saltato; build completata (108 moduli); `git diff --check` pulito. Nessuna modifica a sorgenti del prodotto, contenuti, configurazioni, infrastruttura o dipendenze rispetto al piano `5d79c27`. Nessun file preview/fixtures R1 emesso in `dist`. Nessun nuovo audit npm o test Terraform in questa fase: le relative evidenze R0 rimangono distinte.

Browser: entrambe le sezioni con 8 voci e titoli lunghi a 320×800, 390×844, 768×1024, 1024×768, 1440×960, 844×390 e 720×520; una sola selezione, nessun overflow orizzontale e controlli alti almeno 44px. Dopo il riavvio della preview, riconfermata Photography a 1280px senza overflow. Le coppie colore dichiarate passano i test sRGB; non è una certificazione di ogni stato renderizzato. Il CSS contiene reduced-motion, ma la preferenza di sistema non è stata provata; zoom 200/400% e VoiceOver restano da verificare.

Questa è una tavola di confronto, non il design finale fedele ai mockup. R2 integra i due temi e i primitive condivisi; la composizione, il teaser e la direzione tipografica completa non sono stati tutti approvati come artwork finale. R3 curerà artwork/SVG e dettagli. Con molte voci, valutare la distanza fra selettore e CTA, attualmente dopo la lista. Nessun push, merge o deploy eseguito.

**Da chiudere, soltanto su conferma di Davide:** bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging. Registro canonico: [quattro gate live OPEN](../../security/r0-baseline.md).
