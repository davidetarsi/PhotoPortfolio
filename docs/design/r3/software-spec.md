# R3B — Software: circuito e composizione

**Stato:** specifica di implementazione locale del 2026-10-02. Davide richiede il flusso piano Codex → un solo Luna6 → review Codex. La direzione R1 è approvata; questa composizione desktop è una proposta reversibile da valutare nella preview, non artwork finale approvato.

## Intento e scelta

Far scoprire e usare i prodotti prima di presentare il curriculum: Software resta l'ingresso principale, fotografia un accesso secondario visibile dopo il percorso Software. R3B rifinisce il componente esistente, senza nuove rotte o nuovi contratti dati.

Riferimento mobile: `/Users/davide/Downloads/photo_2026-09-29_20-40-42 (2).jpg`, da non copiare nel repository. Conservare terminale, chip con pin e piste, scheda tecnica; evitare coordinate assolute per testi/azioni e una schermata alta fissata. Una libreria grafica/GIS aggiungerebbe dipendenze senza risolvere il layout; un circuito solo sullo sfondo manterrebbe lo scostamento dal concept. Scelta: SVG originale decorativo e griglia HTML in normale flusso.

## Contratto e confini

- Conservare `SoftwareHome({ site = {}, projects = [], status = 'loading' })` e il mount esistente.
- Tutto il codice prodotto di R3B resta in `custom/landing/`; nessuna modifica a `src/`, `config/`, `infra/`, `content/`, navigazione, temi/primitive R2 o dipendenze.
- React + Vite + CSS + SVG locali; nessun Next.js, router SPA, store globale, font scaricato o allargamento CSP.
- Riusare token e primitive R2. Testo almeno 16px, didascalie almeno 12px, controlli principali almeno 44×44 CSS px, focus almeno 3px. Spaziatura 4/8/12/16/24/32/48px.
- Nessun progetto reale nuovo; fixture sintetici esclusivamente in `docs/design/r3b/`, esclusi da `dist`.
- `/fotografia` rimane invariata: decisione `/photography` aperta. About include contatti, nessuna Contacts separata.
- Nessun push, merge, deploy o accesso Cloudflare. Quattro gate live R0 ancora OPEN.

## Composizione e comportamento

Identità terminale con nome da `site.name` e descrizione esistente, cornice tecnica e piste SVG originali. Non inventare categorie Flutter/Web o numerazioni come attributi reali: un eventuale indice U1/U2/U3 è solo posizione nella lista. Chip mostrano titolo e tecnologie effettive. Selezione annunciabile con `aria-pressed` e indicatore testuale/forma, non solo colore.

Un solo stato di selezione nel genitore. Prima voce inizialmente selezionata; un clic su qualunque chip/lista aggiorna titolo, sintesi, tecnologie e azioni. Se la selezione sparisce, tornare al primo progetto presente. Pannello immediatamente dopo i primi tre chip, prima della lista degli altri: anche selezionando l'ottavo, scheda e CTA non vengono spinte dopo otto card. “Prossimo” è un bottone nativo che scorre tutti i progetti con wrap, assente con una sola voce. Nessuno spostamento focus automatico alla selezione. Pannello con annuncio polite conciso, non un nuovo alert a ogni cambio.

CTA prodotto → store → case study tramite `primaryProjectAction`, dettagli interni sempre separati. Repository mai promosso a CTA primaria; senza URL esterno mostrare soltanto dettagli. Titoli e tecnologie completi, niente ellissi o HTML non sanitizzato. Stati loading/error/empty hanno titolo/messaggio leggibili e accessi a indice Software/About/Fotografia, senza chip o pannello fittizi, anche se arrivano props progetti stale.

Fotografia segue pannello/lista in flusso; non convertirla in thumbnail flottante o approvare un nuovo teaser definitivo. Conservare immagine da `site.heroUrl`; assente/errore reale mostrano fallback esplicito, senza icona broken. Cambiando URL e tornando a un URL precedentemente fallito deve poter ritentare il caricamento (reset per cambio sorgente).

Decorazioni SVG `aria-hidden="true"`, `focusable="false"`, `pointer-events:none`; nessuna falsa bussola-menu cliccabile. Se c'è bussola riservarle una riga, non un angolo sovrapposto ai chip. Cornice/piste possono essere assolute, contenuti mai.

## Responsive

Sotto 44rem: una colonna di chip compatti. Da 44rem: due colonne. Da 64rem, solo landscape con altezza ≥521px: tre chip, leggera composizione sfalsata ammessa mediante padding/margine in griglia, non trasformazioni che coprono elementi. Pannello sempre sotto scena, mai affiancato o fixed/sticky. Altezza ≤520px o portrait da 64rem: una colonna. Testi non spezzati con spazi e testi senza spazi devono andare a capo. Focus non tagliato da overflow hidden. Reduced-motion elimina trasformazioni/transizioni decorative.

Verificare 320×900, 390×844, 768×1024, 1024×768, 1440×960, 703/704/705×650, 1023/1025×768, 844×390, 1024×1366. Misurare viewport reale e overflow; zoom/VoiceOver/preferenza OS restano R5 se non provati esplicitamente.

## Accettazione e limiti

Preview con il vero componente, un'unica istanza e controlli per 0/1/3/8 progetti, ready/loading/error, titoli/nome/tecnologie/sintesi lunghi senza spazi, CTA prodotto/store/case study/assente, foto valida/assente/rotta. Fixture riconoscibili e nessuna chiamata remota. Provare Space/Enter, selezione ottava e wrap, recupero foto, ordine pannello/lista e home vera vuota.

Test mirati con comportamento DOM, suite completa e build, controllo diff/perimetro, assenza fixture nella build. Nessuna promessa di certificazione WCAG, prestazioni con immagini reali o sicurezza live. Font distribuiti, artwork finale, teaser definitivo e shell About/galleria rimangono decisioni aperte. Piano collegato dal README; QA distingue test automatici, browser misurato e verifiche non svolte.

**Da chiudere:** bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging. Registro: [R0](../../security/r0-baseline.md).

## Checkpoint locale

Implementazione Luna6 `23f29b2` e correzioni `fd1de92`, review finale Codex del2026-10-02: [evidenze, limiti e rilievo minore preview](../r3b/software-qa.md#review-finale-codex).816 test passati/1 saltato, build e12viewport. Composizione locale verificata, non approvazione automatica dell'artwork finale o chiusura gate live.
