# Provini e consegna foto nel template

Documento di passaggio per una nuova sessione, aggiornato il 23 novembre 2026.

L'obiettivo è aggiungere a PhotoPortfolioTemplate un'area lavori clienti nella dashboard. Il fotografo prepara i provini, riceve una selezione esportabile e successivamente consegna le foto finali a clienti e invitati. Questo documento raccoglie il contesto, una proposta architetturale e la roadmap. Le decisioni aperte vanno risolte prima dei rispettivi piani esecutivi.

## Repository e punto di partenza

**Repository di destinazione** `/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate`.

**Checkout osservato** `codex/dashboard-react-4-3-continuation-2026-09-29`, commit `72e8d37`, titolo `fix: close Dashboard 4.4 review findings`. La rilettura del 23 novembre conferma questi riferimenti locali. La presenza su GitHub e l'integrazione nel main vanno controllate all'avvio della nuova sessione.

Il checkout contiene già materiale non tracciato, fra cui `docs/superpowers/`, `azioni-manuali.md` e un PDF di concept. Va preservato. Individuare la base di lavoro corretta prima di creare il branch della funzione.

La proposta versionata è conservata nei maintainer di PhotoPortfolioTemplate; l'originale è nella cartella personale della chat. L'implementazione riguarda PhotoPortfolioTemplate. Il sito personale ha una roadmap e un checkout distinti.

La conversazione storica è **Valuta la funzione provini**, del 30 settembre 2026, ID `01a0f178-7cd5-7cf3-b9c5-8ef84d128f9e`. Aveva esplorato selezione, CSV, consegna, storage e conservazione. Nell'ispezione precedente non era emersa un'implementazione dedicata.

## Requisiti espressi da Davide

- Il fotografo gestisce i lavori dalla propria dashboard.
- Carica provini che possono essere visti tramite un link condiviso.
- Chi consulta i provini può segnare le foto preferite con un cuore.
- Il fotografo recupera i nomi dei file selezionati, per esempio attraverso un CSV, e li usa per lavorare sulle immagini originali.
- Quando i file finali sono pronti, li carica e condivide la galleria con più persone, come gli invitati a un matrimonio.
- La consegna deve permettere consultazione, organizzazione in sezioni o cartelle e download.
- La funzione appartiene al template e deve poter essere riutilizzata dai fotografi che lo installano.

La precedente discussione comprendeva ordini di grandezza di 500–1000 foto e lavori da decine di GB. Sono scenari progettuali da misurare su un campione, utili a verificare trasferimenti e navigazione.

## Proposta di prima versione

Un lavoro contiene raccolte di provini e raccolte di consegna. Le sezioni costituiscono un livello semplice, per esempio preparativi, cerimonia e ricevimento. Ogni foto possiede un ID stabile e conserva il nome del file originale.

Per dimensionare questa roadmap si assume una selezione ufficiale per lavoro e una galleria di consegna consultabile da molti invitati. Il fotografo dispone di due accessi distinti da condividere, uno per la selezione e uno per la consegna. Con il solo link, tutti i suoi possessori possono contribuire alla stessa selezione ufficiale. Un cliente incaricato viene identificato effettivamente solo introducendo un meccanismo nominativo. Questa è una proposta di Codex da confermare con Davide. Se occorrono preferenze individuali per tutti gli invitati, cambiano identità dei selezionatori, riepiloghi ed esportazioni.

Il cliente trova una griglia con cuori, conteggio delle foto scelte, filtro delle selezionate e comando per confermare. Il fotografo vede la selezione ricevuta ed esporta i riferimenti dei file. Gli invitati trovano le sezioni della consegna, il visualizzatore e i download autorizzati.

L'abilitazione del modulo è opzionale. Un'installazione che lo lascia disabilitato deve poter continuare il proprio setup ordinario. Lavori clienti, selezioni e consegne hanno un proprio ciclo di vita nella dashboard.

## Componenti esistenti e modifiche necessarie

| Area | Situazione osservata | Intervento da pianificare |
| --- | --- | --- |
| Dashboard React | Router, schermate Album, Sito e Messaggi, componenti UI condivisi | Aggiungere Lavori clienti e le sue viste usando lo stesso sistema di navigazione |
| Stato remoto | TanStack Query e client API già presenti | Query e mutazioni dei lavori con stati loading, error, empty e retry |
| Accesso fotografo | Le API amministrative verificano il JWT Cloudflare Access | Riutilizzare la verifica per ogni endpoint amministrativo del modulo |
| Upload corrente | Converte in WebP, lato massimo 1900 px, limite server 10 MiB | Riutilizzare le parti adatte ai provini, aggiungere upload a risoluzione originale per la consegna |
| Nomi dei file | Naming e deduplicazione assegnano nomi di pubblicazione | Conservare separatamente nome originale, ID foto e chiave storage |
| Storage | BUCKET pubblico e PRIVATE_BUCKET per messaggi e bozza | Definire storage privato e ciclo di vita dei lavori clienti |
| Pubblicazione | Bozza e pubblicazione del portfolio hanno prefissi e logica propri | Verificare che pubblica, scarta e pulizia delle bozze operino soltanto sui dati del portfolio |
| Galleria | Griglia e visualizzazione foto già disponibili | Verificare riuso attraverso ID foto e URL autorizzati, aggiungere selezione e download |
| Infrastruttura | Terraform, generazione Wrangler e staging opzionale | Collegare le nuove risorse al flag del modulo e al flag staging |

Riferimenti verificati nel checkout del template

- [Dashboard e router](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/dashboard/App.jsx)
- [Query della dashboard](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/dashboard/api/queries.js)
- [Pipeline immagini](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/dashboard/lib/pipeline.js)
- [Upload a lotti](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/dashboard/lib/upload-manager.js)
- [Naming](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/dashboard/lib/naming.js)
- [Validazione dei contenuti](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/shared/content-rules.js)
- [API amministrative](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/worker/admin-routes.js)
- [Storage delle bozze](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/worker/draft-store.js)
- [Router Worker](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/src/worker.js)
- [Bucket Terraform](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/infra/r2.tf)
- [Indicazioni per i documenti maintainer](/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate/docs/maintainers/README.md)

## Architettura proposta

### Interfacce e rotte

La dashboard continua a usare React e il router esistente. La parte cliente può essere una nuova entry pubblica servita dal Worker, con componenti coerenti con il design system del template. Il suo stile deve essere neutro e personalizzabile attraverso i meccanismi del template.

Nomi candidati delle rotte, da controllare con il registro dei percorsi esistente

- `/admin#/jobs` per la lista dei lavori.
- `/admin#/jobs/:jobId` per provini, selezioni e consegna del lavoro.
- `/galleries/:galleryId` per il cliente o l'invitato autorizzato.
- `/api/admin/jobs/...` per le operazioni del fotografo.
- `/api/client/...` per sessione, raccolte, selezione e download.

Usare slug di rotta in inglese. Nella nuova sessione verificare anche fallback locale, deep link, path riservati e servizio degli asset in produzione. Un'eventuale pagina Contacts rimane estranea a questa funzione.

### File e metadati

La proposta di partenza usa un bucket R2 privato dedicato ai lavori, con un binding candidato `CLIENT_BUCKET`. Un bucket dedicato permette di controllare accesso, quote e pulizie dei lavori indipendentemente dalla bozza e dai messaggi. L'alternativa più compatta riutilizza PRIVATE_BUCKET con un prefisso dedicato e richiede una verifica accurata di tutti i percorsi di pubblicazione, backup e pulizia. La scelta va confermata in P0.

Per lavori, permessi e selezioni propongo un database D1. Gli aggiornamenti dei cuori devono supportare richieste contemporanee, retry e conferme coerenti. Un unico JSON riscritto dopo lettura espone al rischio di perdere modifiche concorrenti. L'alternativa solo R2 richiede un protocollo esplicito di scritture condizionali, versioni e conflitti, da collaudare prima di sostituire D1.

D1 è una risorsa aggiuntiva da configurare e migrare. La sua API offre batch transazionali. Le operazioni devono comunque esprimere correttamente condizioni e controlli di versione. Una transazione D1 e una scrittura R2 restano operazioni distinte da coordinare. [API D1](https://developers.cloudflare.com/d1/worker-api/d1-database/)

Modello concettuale minimo da affinare in P1

| Entità | Responsabilità |
| --- | --- |
| Lavoro | Titolo, stato, date, eventuali limiti e politiche scelte |
| Raccolta | Appartenenza al lavoro, fase provini o consegna, ordinamento |
| Sezione | Raggruppamento delle foto dentro una raccolta |
| Foto | ID stabile, nome originale, riferimento sorgente, dimensioni, stato di caricamento, riferimenti al file e alla sua anteprima |
| Accesso condiviso | Ambito autorizzato, permessi, digest del segreto, revoca e scadenza opzionale |
| Selezione | Cliente incaricato, versione, stato di bozza o confermato, ID delle foto scelte |
| Upload | Stato e riferimenti necessari a completare, riprendere o annullare un trasferimento |

La selezione riferisce l'ID della foto. In P0 va deciso se provini e consegna sono raccolte indipendenti oppure se ogni finale deve essere associato al provino. Nel secondo caso occorre una relazione esplicita, capace di sopravvivere al cambio di nome. Le rimozioni devono rispettare selezioni già confermate e versioni della raccolta.

### Link condivisi e autorizzazione

Il link è una credenziale condivisibile. Chi lo riceve può inoltrarlo. Il modello di prima versione va descritto chiaramente al fotografo e al cliente.

Proposta tecnica da affinare in P1

- Segreto casuale robusto, conservato sul server come digest.
- Link con ID raccolta e segreto nel frammento URL, seguito da scambio del segreto per una sessione tramite una richiesta al Worker.
- Sessione in cookie HttpOnly e Secure, con durata e ambito definiti. Configurazione locale e staging documentata.
- Controllo server di raccolta, permessi, scadenza e revoca su ogni API e richiesta immagine.
- Distinzione fra permesso di selezionare, consultare e scaricare.
- Protezione delle mutazioni contro richieste cross-site, limiti di frequenza e payload validati.
- Token esclusi da log applicativi, analytics e messaggi d'errore. Pagine con noindex e Referrer-Policy coerente.

La proposta con frammento riduce il passaggio del segreto nei normali URL delle richieste. Dopo il suo consumo, la UI deve chiarire quale link viene copiato e come si riapre la galleria su un altro dispositivo. Il fotografo deve poter emettere o rigenerare l'accesso dalla dashboard. La rigenerazione e l'eventuale revoca del vecchio link richiedono un comportamento esplicito.

Un PIN opzionale, l'accesso nominativo e la verifica email sono decisioni di prodotto ancora aperte. Se si richiede una selezione individuale per visitatore, occorre definire anche come riconoscere la stessa persona su dispositivi diversi. Un identificatore nel browser identifica quel browser.

### Selezione e CSV

Le modifiche devono avere una risposta visibile di salvataggio. Un cuore apparentemente salvato deve corrispondere a uno stato persistito, oppure mostrare chiaramente il retry necessario. Il client deve poter ricaricare la selezione dal server.

Gli aggiornamenti possono essere idempotenti per foto oppure basati su una versione della selezione. La conferma deve fissare un insieme coerente di foto e una revisione della raccolta. Due schede aperte, richieste fuori ordine e doppio invio non devono produrre sovrascritture silenziose.

Il CSV esporta almeno ID foto e nome originale, con raccolta/sezione e stato della selezione dove servono. I nomi originali vanno conservati anche se il provino diventa WebP o viene rinominato nello storage. Gli originali omonimi richiedono un riferimento sorgente disambiguante, per esempio una cartella relativa fornita dal fotografo o un riferimento concordato per l'importazione. Il browser non può ricostruire liberamente i percorsi locali. P0 deve verificare come l'export ritrova concretamente gli omonimi nel catalogo Lightroom.

Vanno provati Unicode, virgole, virgolette e campi interpretabili come formule da un foglio di calcolo. La policy di esportazione sicura deve essere documentata e verificata con il concreto flusso Lightroom del fotografo.

La conferma può bloccare la selezione fino alla riapertura da parte del fotografo, oppure creare revisioni successive. È una scelta da chiudere con Davide in P0.

### Upload e consegna

Il provino è una derivata leggera. Il file finale deve conservare i byte caricati dal fotografo. Le anteprime dei finali possono riutilizzare la pipeline di riduzione, mentre il download deve restituire il file originale verificato. L'eventuale associazione provino–finale dipende dalla decisione D10.

Per il primo percorso propongo download autenticati in streaming attraverso il Worker, usando il binding R2. Questo consente di controllare la validità dell'accesso prima di servire un file. Il progetto deve gestire HEAD, Range, nome del download, cache privata e risposta alle interruzioni. [API R2 per Workers](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/)

Per i trasferimenti più impegnativi R2 offre multipart upload, con possibilità di riprovare le parti fallite. Va costruita la gestione applicativa di avanzamento, ripresa, completamento e annullamento. In caso di reload del browser potrebbe essere necessario far riselezionare il file locale e verificarne l'identità prima di proseguire. [Caricamenti R2](https://developers.cloudflare.com/r2/objects/upload-objects/)

Una possibile ottimizzazione successiva usa URL S3 firmati per trasferimenti diretti. Richiede firma server e gestione delle credenziali S3. Il binding R2 non genera da solo questi URL. Un link firmato già emesso può restare valido fino alla propria scadenza anche dopo la revoca della sessione della galleria. Questa scelta aggiunge requisiti di setup e revoca da valutare. [URL firmati R2](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

Nella prima consegna il fotografo può preparare sul computer archivi ZIP per sezione e caricarli insieme alle foto. Un comando Scarica sezione compare soltanto quando l'archivio è pronto. Scarica tutto il lavoro richiede un archivio globale preparato oppure un insieme di archivi chiaramente indicato. La generazione automatica degli ZIP richiederebbe un successivo piano per job asincroni, risorse e retry.

Le operazioni fra database e file vanno rese recuperabili. Una foto diventa disponibile soltanto dopo controllo del caricamento. Gli oggetti incompleti rimangono in uno stato identificabile e vengono ripresi o puliti. Il completamento ripetuto di una richiesta deve restituire un risultato coerente.

### Conservazione e spazio

Sono tre aspetti da decidere separatamente

1. Durata dell'accesso alla galleria.
2. Durata della conservazione dei file.
3. Backup e recupero del lavoro e delle selezioni.

I 12 mesi di accesso discussi in passato erano una proposta. Nessuna durata è adottata da questo handoff. Le pulizie automatiche richiedono una policy approvata, verifiche di coerenza e comportamento chiaro per lavori con download o upload in corso.

Il budget va calcolato su file originali, anteprime, provini, archivi duplicati e trasferimenti incompleti. Per esempio, 1000 JPEG da 20 MB occupano circa 20 GB prima delle copie aggiuntive. È un esempio di dimensionamento. La quota gratuita è dell'account, quindi i lavori condividono il budget con le altre risorse R2 dell'installazione. Tariffe, limiti e costo delle operazioni vanno ricontrollati quando si approva la soluzione infrastrutturale.

## Decisioni da chiudere nella nuova sessione

| ID | Decisione | Proposta per la bozza | Conseguenza |
| --- | --- | --- | --- |
| D01 | Chi seleziona | Una selezione ufficiale condivisa dai possessori del link | Un cliente nominativo o più selezionatori richiedono identità e regole di attribuzione |
| D02 | Modifica dopo conferma | Il fotografo può riaprire la selezione | Definisce stati, versioni e contenuto dell'esportazione |
| D03 | Metadati e storage | D1 e bucket R2 clienti dedicato | Aggiunge risorse e migrazioni al setup opzionale |
| D04 | Protezione dell'accesso | Link riservato e revocabile | PIN o identità nominativa cambiano flusso e recupero accessi |
| D05 | Download | File singoli e ZIP preparati per sezione | ZIP generati dal server richiedono un piano ulteriore |
| D06 | Durate | Da definire con un caso reale | Condiziona spazio, avvisi, pulizie e costi |
| D07 | Dimensioni e formati | JPEG finali e anteprime leggere come prima base | TIFF, RAW, video e file molto grandi modificano validazione e trasferimenti |
| D08 | Organizzazione | Raccolte con un livello di sezioni | Una gerarchia arbitraria di cartelle amplia navigazione ed esportazione |
| D09 | Volumi da collaudare | Campione 500–1000 foto e più visitatori contemporanei | Determina prove, paginazione, memoria e budget |
| D10 | Rapporto fra provini e consegna | Da verificare con il lavoro reale | Raccolte indipendenti sono più semplici; associazione foto per foto richiede mapping esplicito |

La prima domanda consigliata per Davide riguarda D01. La sua risposta influenza il modello dei dati e il significato dei cuori. Le altre decisioni possono essere risolte nell'ordine delle rispettive fasi.

## Roadmap proposta

Le ore indicano lavoro concentrato di analisi, implementazione, correzioni, test e review. Non sono tempi garantiti di esecuzione degli agenti. La stima presuppone riuso dello stack corrente, una selezione ufficiale e archivi preparati dal fotografo.

| Fase | Risultato | Dipendenze | Ore stimate |
| --- | --- | --- | --- |
| P0 | Base Git verificata, decisioni di prodotto e specifica approvata | Conversazione e audit mirato | 6–10 |
| P1 | Modello dati, accessi, storage e setup opzionale | D01–D04, P0 | 16–26 |
| P2 | Dashboard lavori e caricamento provini | P1 | 14–20 |
| P3 | Galleria cliente, cuori accessibili e salvataggio | P1, P2 | 12–18 |
| P4 | Conflitti, conferma, riepilogo ed esportazione | P3, D02 | 10–16 |
| P5 | Consegna finale, sezioni e download | P4, D05, D07–D10 | 14–22 |
| P6 | Trasferimenti riprendibili e gestione dei grandi lavori | P5, D09 | 16–26 |
| P7 | Quote, conservazione, pulizia e ripristino | P1, D06, P6 per upload pendenti | 10–16 |
| P8 | Collaudo completo, documentazione e pilot | P2–P7 | 12–20 |
| Totale | Modulo provini e consegna verificato nel perimetro sopra | Decisioni risolte | **110–174** |

P1 comprende il provisioning locale e il setup necessario alle fasi successive. P7 completa gestione dello spazio e conservazione. Ogni fase include le verifiche specifiche della propria modifica. P8 aggiunge il collaudo trasversale e il pilot.

### P0 Base e specifica

Verificare repository, worktree, branch, merge della dashboard e file già presenti. Leggere le indicazioni maintainer e cercare eventuali sviluppi successivi a questo documento. Concordare i requisiti su un lavoro reale, il significato dei cuori, il riferimento sorgente per il CSV e il tipo di consegna. Registrare dimensione massima per file e ZIP collaudabile in P5. Se il campione richiede già trasferimenti riprendibili, P6 diventa necessario per completare il pilot della consegna.

**Completata quando** esistono specifica approvata, elenco delle decisioni risolte, volumi del pilot e piano esecutivo di P1 riferito al codice effettivo. Le modifiche pendenti preesistenti sono identificate.

### P1 Dati, accessi e storage

Definire schema e migrazioni, risorse opzionali, ID foto, stato delle raccolte, autorizzazioni del cliente e del fotografo. Integrare flag del modulo, binding, risorse per ambiente e migrazioni nel setup prima di usarli. Costruire bootstrap della sessione, revoca, controllo dell'ambito e isolamento per lavoro. Definire contratto delle risposte e comportamento nei fallimenti fra R2 e database.

**Completata quando** un accesso autorizzato vede solo le proprie raccolte, un link revocato o scaduto viene rifiutato, richieste prive di autorizzazione non leggono immagini o selezioni, e il modulo disabilitato mantiene utilizzabile il template. Setup e migrazioni si provano su ambiente locale pulito, con isolamento staging/prod nella configurazione. Il dato di prova rimane privato dopo pubblica e scarta della dashboard.

### P2 Dashboard e provini

Aggiungere elenco lavori, creazione, dettaglio, raccolte, sezioni e upload di provini. Conservare nomi originali e ID indipendenti dalle chiavi R2. Mostrare avanzamento e fallimenti per file, con retry dei soli caricamenti necessari.

**Completata quando** un fotografo crea un lavoro, carica un lotto con un fallimento parziale, recupera il caricamento e ottiene un link utilizzabile. La gestione degli album pubblici supera i controlli di regressione pertinenti.

### P3 Esperienza del cliente

Realizzare griglia responsive, visualizzatore, selezione con cuore, filtro e conteggio. Collegare il salvataggio idempotente dei cuori al server e il ripristino dopo reload. Prevedere loading, galleria vuota, immagini fallite, accesso scaduto e rete instabile. I controlli devono essere usabili da tastiera e con tecnologie assistive, con stato del cuore comprensibile.

**Completata quando** il cliente naviga il campione previsto da mobile e desktop, seleziona e deseleziona senza ambiguità e distingue i cambi salvati da quelli in attesa. Paginazione e caricamento delle immagini rispettano un budget misurato sul campione.

### P4 Conferma e file selezionati

Completare gestione dei conflitti, conferma idempotente, eventuale riapertura, riepilogo del fotografo ed esportazione CSV. Definire comportamento quando il fotografo modifica o rimuove foto già selezionate.

**Completata quando** reload, due schede e retry conservano una selezione coerente, la conferma fissa una versione identificabile, e il CSV permette al fotografo di ritrovare i file sul proprio archivio. Verificare l'esportazione con nomi problematici e un esempio reale Lightroom.

**Primo traguardo utile** provini utilizzabili in un pilot controllato. Anticipare un collaudo mirato di 8–12 ore da P8; il setup è incluso in P1. Concordare in P0 le modalità minime di conservazione e recupero per i dati del pilot. Ordine di grandezza **66–102 ore**, già incluse nel totale complessivo. I download dei finali arrivano con P5.

### P5 Consegna delle foto finite

Caricare file finali conservandone i byte, generare o associare anteprime e organizzare le sezioni. Aggiungere il collegamento provino–finale solo se richiesto da D10. Abilitare un accesso di consegna in lettura e i download singoli o degli ZIP già preparati, entro le dimensioni collaudate in P0. Gli archivi di sezione e l'eventuale archivio globale devono avere comandi distinti e descritti chiaramente.

**Completata quando** un invitato autorizzato sfoglia le sezioni e scarica file corretti, con nomi e contenuti verificati nel campione supportato. Il permesso di consultare o scaricare non consente di modificare la selezione ufficiale. Verificare HEAD, Range e isolamento fra lavori. Se i file del pilot superano la soglia prevista per il trasferimento iniziale, completare P6 prima dell'accettazione della consegna.

### P6 Ripresa e volumi

Aggiungere multipart dove giustificato dalle dimensioni concordate, stato persistito dei trasferimenti, retry delle parti, annullamento e pulizia degli upload abbandonati. Gestire completamento parziale fra storage e metadati, richieste duplicate e riselezione del file dopo reload. Misurare la memoria del browser e del Worker.

**Completata quando** interruzione di rete, chiusura della scheda e completamento duplicato producono un risultato recuperabile, i file scaricati corrispondono agli originali e il campione di lavoro viene consegnato nei limiti concordati. La ripresa del download viene verificata con il client effettivamente usato nel pilot.

### P7 Quote e conservazione

Sul setup predisposto in P1, esporre le policy decise, l'occupazione stimata e la chiusura dell'accesso. Preparare pulizia recuperabile e backup/ripristino dei lavori, coerenti con la policy. Considerare anche upload incompleti, metadati e selezioni, oltre alle immagini.

**Completata quando** installazione da clone pulito e installazione con modulo disabilitato funzionano, staging e produzione sono isolati e un ripristino di prova conserva file, accessi previsti e selezioni. Una pulizia del lavoro non tocca messaggi o portfolio.

### P8 Collaudo e rilascio del modulo

Eseguire i test pertinenti di unità, integrazione e browser, la build e le verifiche infrastrutturali applicabili. Provare flusso fotografo e cliente, esportazione reale, isolamento, rete instabile, scadenza e revoca. Collaudare Firefox/Chromium/WebKit ove disponibili, con prove reali su telefono e Safari per l'accettazione.

Aggiornare README, guida fotografi e runbook con attivazione, condivisione, caricamento, download, scadenze e recupero. Fare un pilot con un fotografo su un lavoro autorizzato e risolvere gli attriti emersi.

**Completata quando** il fotografo completa creazione, selezione, esportazione e consegna seguendo la documentazione, e il report registra commit testato, risultati e limiti residui. L'accettazione del pilot precede la distribuzione ai fotografi interessati.

## Rischi principali e prove mirate

| Rischio | Misura progettuale | Prova di accettazione |
| --- | --- | --- |
| Esposizione di foto clienti | Storage privato e autorizzazione per risorsa | Conoscere ID o chiave oggetto non permette di scaricarlo |
| Accesso a un altro lavoro | Controllo server dell'appartenenza di ogni foto e raccolta | Sessione lavoro A contro risorsa B respinta |
| Perdita di cuori | Aggiornamenti idempotenti, versioni e conflitti espliciti | Due schede, retry e richieste fuori ordine |
| CSV scollegato dai file | ID, nome originale e riferimento sorgente disambiguante | I file scelti sono ritrovabili anche con nomi duplicati e preview rinominate |
| Corruzione o upload incompleto | Stati espliciti e verifica prima della disponibilità | Interruzione a metà e completamento ripetuto |
| File enormi e memoria | Streaming, multipart e concorrenza limitata | Campione reale e misure di memoria |
| Riutilizzo di accessi revocati | Verifica delle sessioni e policy di cache | Vecchio link, sessione già aperta e URL file ottenuto prima della revoca |
| Cancellazione accidentale | Policy distinta per accesso, file e backup | Scadenza galleria, pulizia interrotta e ripristino del lavoro |
| Template difficile da installare | Modulo opzionale e guida collegata al README | Clone pulito su un ambiente indipendente |

## Stima e confini

La precedente conversazione indicava 80–130 ore per provini e consegna. La nuova stima di 110–174 ore rende espliciti schema concorrente, isolamento, trasferimenti riprendibili, setup opzionale, conservazione e pilot. Va aggiornata dopo P0. Più selezionatori identificati, ZIP generati dal server, secondo provider di storage o formati aggiuntivi richiedono una valutazione ulteriore.

Lo sviluppo può procedere una fase alla volta, con un piano esecutivo sul codice del momento, implementazione e review prima della fase successiva. La disponibilità del modello di implementazione va verificata nella nuova sessione. La convenzione del repository colloca nuovi piani e review in `docs/maintainers/superpowers/`.

Le attività tecniche possono essere preparate ed eseguite dall'agente. Davide deve definire selezionatori, politica dopo conferma, durate, formati e modalità di download, fornire o autorizzare il campione reale e accettare il flusso del pilot. Le modifiche all'infrastruttura e la distribuzione vanno eseguite nel perimetro autorizzato in quella sessione.

## Punti aperti del sito personale da mantenere tracciati

Il sito PhotoPortfolio ha ancora aperti design e contenuti, dominio e rotte, privacy, dispositivi reali e staging con bucket e protezioni verificati. Il lavoro sugli album sovrapposti è documentato nel checkout personale avanzato, commit `5395596`.

Per la suite VPS restano nella documentazione il problema di scroll fotografico Chromium Linux, backup esterno e ripristino, installazione operativa del runner, collaudo completo dei moduli e disconnessione. Lo stato remoto deve essere aggiornato prima di riprendere quelle attività.

Questi punti hanno documenti di riferimento nel checkout `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`. La roadmap clienti qui proposta viene realizzata nel template.

## Avvio consigliato della nuova sessione

Aprire PhotoPortfolioTemplate, leggere questo handoff e le istruzioni locali, verificare la base Git e cercare eventuali lavori già avviati. Ripartire da P0 e risolvere prima D01. Preparare poi la specifica aggiornata e il piano esecutivo P1 sui file correnti. Le decisioni marcate come proposte restano disponibili alla discussione con Davide.
