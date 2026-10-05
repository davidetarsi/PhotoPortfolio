# Sito personale — indice dei piani e coda autonoma

Data: 2026-10-05. Stato: **A0–A4 implementate e approvate dal coordinatore come audit locale; C1–C5 restano condizionati**.

Questo documento organizza i lavori residui. Il perimetro e la preparazione SEO separata dall'attivazione sono approvati; i piani A0–A4 sono scritti e la coda è autorizzata per esecuzione locale sequenziale. Un solo agente Luna 6 implementa un piano alla volta; il coordinatore verifica e fa la review prima del successivo.

## Obiettivo e priorità

Completare prima struttura, correttezza e QA locale; raccogliere poi in un unico elenco le decisioni editoriali, visive e live che spettano a Davide. Le bozze Software possono essere usate nella preview isolata, senza diventare contenuti pubblicabili. Software resta la modalità iniziale; About ospita anche i contatti.

Si mantengono React + Vite multipagina, i due temi personali e le primitive già implementate. Le rifiniture tecniche possono correggere layout, leggibilità e interazioni dentro la direzione approvata. Artwork definitivo, nuova composizione desktop, font distribuiti, teaser e shell About/galleria richiedono la decisione visiva indicata più avanti.

## Baseline verificata e fonti

- Il repository principale è `/Users/davide/Desktop/Personal/Progetti/PhotoPortfolio`, branch `staging`, HEAD `92b356c746d86da1a15be62bc3ce8af85a77dd25`. Contiene modifiche locali dell'utente: non usarlo come checkout esecutivo e non incorporarli nei checkpoint dei nuovi lavori.
- A0 ha ricostruito il checkout stabile `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio` dal commit `b86bbd2c86fa7be745f75e261d853978d9b8d344` e sovrapposto i residui presenti senza dedurre cancellazioni dalle assenze. Report e inventario sono in `docs/qa/2026-10-05-a0-recovery.md` e `.superpowers/recovery/` (locale/ignorato).
- R2 e R3 sono implementate e revisionate localmente. R4 comprende guardia degli asset e bozze/preview già implementate, con pubblicazione dei contenuti ancora aperta.
- Il piano `2026-10-04-personal-r5-software-structure.md` è implementato e revisionato: validazione runtime e stati React. Qui è indicato come **R5-S** per distinguerlo dalla **R5-QA** trasversale della roadmap, ancora aperta.
- Le evidenze R5-S riportano 890 test passati, 2 skipped e build riuscita il 2026-10-04. Sono risultati storici da riconfermare sul checkout recuperato. Il report QA contiene ancora un'intestazione che dice review pendente, pur riportando la review conclusa: A0 allinea quel testo.

Fonti del lavoro avanzato, da trasferire nel checkout recuperato:

1. `/private/tmp/photoportfolio-m3-YOnwQjJ7/docs/roadmaps/2026-10-01-sito-personale-design-system-qualita-release.md`.
2. `/private/tmp/photoportfolio-m3-YOnwQjJ7/docs/superpowers/plans/2026-10-04-personal-r4-real-content.md`.
3. `/private/tmp/photoportfolio-m3-YOnwQjJ7/docs/superpowers/plans/2026-10-04-projects-draft-preview.md`.
4. `/private/tmp/photoportfolio-m3-YOnwQjJ7/docs/superpowers/plans/2026-10-04-personal-r5-software-structure.md` e relativo report in `docs/qa/`.
5. `/private/tmp/photoportfolio-m3-YOnwQjJ7/docs/design/r1/visual-spec.md`, `r2/design-system.md`, QA R3/R3B e `docs/security/r0-baseline.md`.

## Coda autonoma proposta

Ordine ordinario: **A0 → A1 → A2 → A3 → A4**. Ogni piano produce un risultato indipendentemente verificabile. Le dipendenze sotto permettono di continuare su attività utili anche quando un controllo browser è temporaneamente bloccato.

| ID | Piano | Dipendenze necessarie | Criterio di completamento |
| --- | --- | --- | --- |
| A0 | Recupero checkout e consolidamento R4/R5-S | Sorgenti avanzati disponibili e commit base risolvibile | Checkout Git stabile fuori da `/tmp`, inventario e copia di recupero delle modifiche preservati, diff confrontato con la base; R4/R5-S recuperati senza reimplementarli; suite/build verdi e checkpoint locale verificato. |
| A1 | Preview HTTP e verifica browser ripetibile | A0 | Percorsi home/indice/dettaglio delle bozze verificati; deep link/reload e risorse mancanti coperti; header di isolamento della preview verificati via HTTP; build standard ancora senza bozze. |
| A2 | Responsive e accessibilità dei percorsi locali | A0; A1 per la verifica browser completa | Problemi riproducibili corretti; matrice viewport/stati registrata; tastiera, focus, nomi accessibili, contrasto e movimento ridotto verificati con i mezzi disponibili; controlli manuali mancanti esplicitamente aperti. |
| A3 | Meccanismi SEO configurabili e testati | A0 | Composizione URL, canonical/social e generazione sitemap testate con fixture; nessun dominio fittizio inserito negli artefatti normali; comportamento con origine assente esplicito; attivazione pubblica vincolata a C3. |
| A4 | QA integrata locale e pacchetto di release | A0; A1–A3 per chiudere il pacchetto | Report unico sul commit candidato, test/build pertinenti, misure locali di prestazioni, audit dipendenze aggiornato se accessibile, preflight documentato e lista dei gate residui con owner. Nessuna dichiarazione di release pronta se manca una verifica richiesta. |

### A0 — Recupero checkout e consolidamento

Prima inventariare file modificati, nuovi e ignorati della directory avanzata e preservarne una copia di recupero. Non rimuovere quella directory, non fare prune delle registrazioni Git e non sovrascrivere il checkout `staging` come scorciatoia.

Ricostruire il collegamento o creare un checkout stabile dalla base verificata; trasferire solo le modifiche pertinenti confrontandole con il commit base. File ignorati eventualmente utili restano locali; credenziali, stato Terraform e artefatti di build non entrano nei commit. Il percorso effettivo e il branch sono registrati nel ledger prima di A1.

Allineare i documenti di stato e questo indice nel checkout recuperato, rendendo indice, piani e QA raggiungibili dal README. Dopo review e verifiche, creare checkpoint locali dei cambiamenti recuperati con scope riconoscibile. Il coordinatore gestisce le operazioni Git; non si ricomincia il lavoro già approvato di R4/R5-S.

### A1 — Preview HTTP e browser

Riutilizzare `scripts/projects-preview-server.js`, `scripts/projects-preview.integration.test.js` e il comando `projects:preview`. Eseguire la prova HTTP opt-in esistente (`RUN_PROJECTS_PREVIEW_HTTP=1 npx vitest run scripts/projects-preview.integration.test.js`) nell'ambiente che permette il bind locale.

Verificare `/software`, le due schede di bozza, ritorno all'indice, reload/deep link, cover, stati vuoti/errore/loading e assenza di CTA demo/store inventate. Le bozze restano fuori da `content/projects/` e dal build pubblico.

Preparare un modo ripetibile di eseguire la matrice browser. Il piano esecutivo sceglierà tra strumenti già disponibili e un harness browser dedicato; eventuali dipendenze di sviluppo devono rispondere a una verifica concreta, senza introdurre un nuovo framework applicativo. Un impedimento a socket/browser blocca le relative evidenze, non i test offline indipendenti.

### A2 — Responsive e accessibilità

Usare le pagine e i componenti reali: home Software, atlante fotografico, indice/dettaglio Software, navigazione; verificare anche About e galleria esistenti senza avviare un loro redesign.

Matrice: 320, 390, 768, 1024 e 1440 CSS px, larghezza intermedia e landscape 844×390. Usare fixture isolate con zero, uno, quattro e più record, titoli lunghi, cover mancante e dati in errore. Queste larghezze sono punti di prova, non nuovi breakpoint obbligatori.

Correggere overflow, sovrapposizioni, CTA/focus nascosti, target principali, semantica e comportamento reduced-motion dentro le regole R1/R2. Registrare zoom reale e reflow separatamente; una viewport ridotta non certifica il test zoom. VoiceOver e telefono reale restano D08 se non verificati effettivamente.

### A3 — SEO configurabile

**Variazione proposta rispetto al piano R4:** quel piano richiede origine canonica e contenuti approvati prima del Task 4. Qui si propone di separare la preparazione tecnica dall'attivazione: si possono testare i meccanismi con origine e manifest sintetici esclusivamente nelle fixture, rinviando i valori e i percorsi pubblici definitivi a C3.

Mantenere le URL correnti fino alla decisione D04. Il piano dettagliato dovrà definire precisamente il comportamento quando l'origine non è configurata: nessuna origine di esempio pubblicata e nessuna sitemap apparentemente completa che ometta album in errore. La generazione dei metadati e la risposta Worker restano coerenti con F3, senza aggiungere routing Software duplicato.

La review può chiudere la correttezza del meccanismo; il gate SEO pubblico resta aperto fino alla verifica con dominio, slug e album approvati.

### A4 — QA locale e consegna

Integrare le evidenze precedenti in un report che distingua `PASS`, `FAIL`, `UNVERIFIED` e test saltati, con SHA, ambiente e comandi eseguiti. Misurare bundle, immagini della preview e caricamento locale; usare questi dati per correggere problemi concreti, senza considerarli misure di produzione con asset reali.

Riutilizzare `security:check` e i test R0. La configurazione reale incompleta può fallire il preflight: registrare i campi mancanti senza stampare segreti, non modificare valori Cloudflare per rendere il comando verde. Ripetere l'audit dipendenze al checkpoint pertinente; assenza di rete significa audit non verificato, non zero vulnerabilità.

Preparare checklist staging/release e rollback riferita al commit candidato. Concludere con elenco dei piani completati, risultati, decisioni rimaste e prossimo lavoro eseguibile; R0 live e R6 non sono chiusi da questo report locale.

## Piani condizionati da decisioni e dati

Aggiornamento visivo del 2026-10-05: Davide ha definito la direzione fotografica di
C1 nella [roadmap atlante immersivo](2026-10-05-atlante-fotografico-immersivo.md),
con [specifica fondativa Fase 1](../superpowers/specs/2026-10-05-photography-immersive-phase-1-design.md).
Cartiglio conservato, barra superiore rimossa solo in Fotografia, menu nella bussola,
carta senza cornice, scheda chiusa all'ingresso e futura geografia Adriatico/Marche.
D01 è quindi parzialmente definita per Fotografia; non si chiudono composizione
Software, artwork finale, QA visuale o C1. L'implementazione non è avviata.

Questi piani possono essere descritti nell'indice e predisposti quanto possibile, ma le parti che dipendono dagli input elencati non entrano nella coda autonoma iniziale.

| ID | Piano | Dipendenze e input | Criterio di completamento |
| --- | --- | --- | --- |
| C1 | Rifinitura visiva definitiva | A2; D01 e D02 | Composizioni/artwork/font scelti implementati; confronto visuale e review tecnica superati; approvazione estetica di Davide registrata. |
| C2 | Progetti, immagini e About definitivi | A0 e percorso preview A1; D03 | Solo materiali approvati inseriti; almeno due percorsi Software reali verificati, CTA reali quando disponibili, About completo e review editoriale conclusa. |
| C3 | Attivazione SEO pubblico e scelta rotte | A3; C2; D04 e D05; manifest album reale autorizzato | Canonical/sitemap/social coerenti con l'origine finale, eventuali redirect verificati, anteprime e immagini raggiungibili tramite HTTP. |
| C4 | Configurazione e verifiche live R0 | A4; D06 e D07; accesso all'ambiente concordato | Evidenze su bucket/protezioni reali, migrazione verificata oppure dichiarata non necessaria sulla base dei dati; i gate sono chiusi esplicitamente da Davide. |
| C5 | Accettazione staging e promozione R6 | A4 e C1–C4; D08; autorizzazione all'operazione finale | Stesso commit testato e promosso, percorsi live verificati, canary autorizzato se previsto, rollback disponibile e accettazione registrata. |

Se C1 o C2 modificano l'aspetto o i contenuti, ripetere solo le parti interessate della matrice A2/A4; il risultato precedente non certifica automaticamente il nuovo commit. C4 può iniziare in parallelo alla raccolta editoriale quando autorizzato, ma precede il deploy del nuovo codice.

## Registro delle decisioni

| ID | Decisione/input aperto | Proposta corrente | Blocca |
| --- | --- | --- | --- |
| D01 | Composizione Software desktop, livello di dettaglio di SVG e artwork | Conservare il candidato attuale durante A0–A4; preparare confronto prima delle modifiche grafiche definitive. | C1, accettazione visuale C5 |
| D02 | Font distribuiti, teaser fotografico, shell About/galleria | Conservare gli stack/fallback e le composizioni attuali nella coda autonoma; concordare gli interventi estetici insieme. | Parti relative di C1 |
| D03 | Testi, ruolo, risultati, stato prodotto, CTA, immagini e About pubblicabili | I README autorizzano bozze locali; non equivalgono all'approvazione editoriale. | C2, chiusura R4 |
| D04 | `/fotografia` oppure `/photography` | Tenere `/fotografia` fino alla decisione; About continua a includere i contatti. | C3, accettazione URL C5 |
| D05 | Origine canonica HTTPS | Nessun valore dedotto dal nome del sito, da localhost o dagli hostname di preview. | C3 |
| D06 | Bucket privati reali e protezioni configurate per ambiente | Verificare storage messaggi, Turnstile, limiter e Access con evidenze reali. | C4, ogni nuovo deploy |
| D07 | Eventuale migrazione messaggi e relative operazioni | Accertare prima la necessità; backup/copia/lettura verificata precedono qualunque rimozione autorizzata. | Parte migrazione di C4 |
| D08 | Accettazione manuale e completa in staging | Zoom/VoiceOver/telefono reali e percorsi live restano aperti fino alle prove effettive; non chiudere automaticamente i gate richiesti da Davide. | C5 |
| D09 | Dominio custom delle fotografie | Scelta facoltativa separata, senza farne un prerequisito del lavoro locale. | Solo la sua configurazione, salvo diversa decisione |

## Regole di avanzamento senza interventi intermedi

1. Dopo l'accordo su questo indice, scrivere i piani A0–A4 con scope, file, criteri e verifiche concreti. L'autorizzazione all'esecuzione del pacchetto può valere per l'intera coda; non richiedere un nuovo sì a ogni passaggio ordinario.
2. Prima di ogni piano ricontrollare dipendenze e baseline. Piccoli adattamenti tecnici coerenti con lo scope sono autonomi; cambiamenti di prodotto o contraddizioni tra decisioni sono registrati e sottoposti a Davide.
3. Un solo implementatore Luna 6 attivo. Review del coordinatore sul diff rispetto ai criteri del piano; correzioni allo stesso implementatore e verifica dei finding prima di chiudere la fase.
4. Dopo verifiche pertinenti e review favorevole, checkpoint Git locale con soli file del piano. Niente commit cumulativi alla cieca né cambiamenti intended lasciati senza checkpoint prima del piano successivo.
5. Un blocco indipendente viene registrato e si passa al piano con dipendenze soddisfatte. Una dipendenza non soddisfatta non viene aggirata con dati inventati, test saltati o riduzione silenziosa dei criteri.
6. Se non resta lavoro utile eseguibile nel perimetro approvato, consegnare stato e una richiesta mirata sul blocco prioritario. Permessi/tooling non disponibili possono richiedere intervento anche nella coda locale.
7. Verifiche mirate per ogni piano; regressione complessiva al checkpoint integrato e dopo cambiamenti che la giustificano. Handoff brevi, lettura selettiva, review per piano: nessun giro completo del contesto storico per ogni microtask.
8. La coda iniziale termina alla consegna A4. Push, merge, deploy, modifica remota, migrazione/cancellazione dati e chiusura dei gate live richiedono lo scope e l'autorizzazione previsti dai piani condizionati.

## Registro di avanzamento

- [x] Indice proposto con dipendenze, criteri di completamento e decisioni aperte.
- [x] Accordo con Davide sul perimetro, inclusa la preparazione SEO separata dall'attivazione.
- [x] Piani esecutivi A0–A4 scritti e controllati.
- [x] A0 — recupero checkout: implementata, verificata e approvata dal coordinatore.
- [x] A1 — preview HTTP/browser: implementata, verificata e approvata dal coordinatore.
- [x] A2 — responsive/accessibilità: implementata, verificata e approvata dal coordinatore.
- [x] A3 — SEO configurabile: implementata, verificata e approvata dal coordinatore.
- [x] A4 — QA integrata: report e checklist revisionati e APPROVED dal coordinatore per il perimetro locale; il finding home/layout è non bloccante per A4 ma va seguito e chiuso prima di C5.
- [ ] C1–C5 — decisioni, configurazione live, staging e release: aperti secondo dipendenze e owner nella checklist.

Promemoria da mantenere nei messaggi: **bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging**. Restano inoltre aperti design definitivo, contenuti/About, canonical/rotta fotografica, QA manuale e release; il dominio custom foto è facoltativo.
