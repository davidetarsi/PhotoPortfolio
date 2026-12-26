# Progetti software dalla dashboard

Parte 1 di 2. Richiesta di Davide, 25/12/2026. Ramo del sito `feat/progetti-dashboard`, più un
ramo del template per gli agganci.

## Perché

La pagina software deve raccontare i progetti di Davide senza niente di scritto nel codice.
Davide vuole creare e aggiornare progetti, categorie, testi e foto dalla dashboard, con la stessa
logica degli album: si modifica una bozza, poi si pubblica. Oggi i progetti sarebbero file Markdown
in `content/projects/` (cartella vuota), con un deploy a ogni modifica.

## Cosa comprende

**In questa parte**

- Gli agganci generici nel template.
- I dati dei progetti e la parte Software della dashboard, nel sito.

**Nella parte 2, con un documento suo**

- La pagina pubblica `/software`: scheda, elenco con i filtri, pagina del progetto.
- L'anteprima della bozza, i titoli e le immagini per i link condivisi, la mappa del sito.
- Il passaggio animato tra fotografia e software.
- L'addio al percorso Markdown (`content/projects/`, `scripts/build-projects.js`).

**Fuori**

- Progetti nascosti o pubblicazione di un progetto alla volta.
- Formattazione dentro i testi (grassetto, link).
- Sincronizzazione automatica con GitHub.

**Da evitare a ogni costo:** un progetto che compare tra le foto, una foto degli album cancellata
da un'operazione sui progetti, un template che parla di software.

## Strade considerate

| Strada | Pro | Contro |
| --- | --- | --- |
| **Agganci nel template, progetti in `custom/`** (scelta da Davide) | Il template resta un template fotografico; gli allineamenti restano puliti | Due PR, prima il template |
| Funzione "progetti" nel template, spenta di default | Tutto in un posto | Il template si porta dietro una cosa solo di Davide |
| Modifiche alla dashboard solo nel sito | Nessuna PR al template | Oggi `src/dashboard` è identica nei due repo: da lì in poi ogni allineamento rischia conflitti |
| Progetti come album speciali | Meno codice all'inizio | Da escludere uno per uno da carta, serie, cuori e indirizzi degli album |

## Cosa si vede

Schermate approvate da Davide il 25/12/2026.

- **Interruttore Fotografia / Software** in alto. Cambia le prime due voci del menu: Album e
  Categorie diventano Progetti e Categorie. Sito, Messaggi e Cuori sono in comune e non cambiano
  la parte scelta. All'apertura la parte è Fotografia, salvo un indirizzo che appartiene a Software.
- **Progetti:** una riga per progetto con stella, titolo, categoria e stato. Si riordina trascinando
  o con le frecce. L'ordine è quello dell'elenco sul sito.
- **Nuovo progetto:** si scrive il titolo. L'indirizzo (`/software/<nome>`) nasce dal titolo e poi
  non cambia, come per gli album.
- **Scheda del progetto:** i campi della tabella sotto, poi la pagina a blocchi con "+ Testo" e
  "+ Foto", poi "Elimina progetto" con conferma.
- **Categorie:** si creano, rinominano, riordinano, eliminano. Sono i filtri dell'elenco. Eliminarne
  una lascia i suoi progetti senza categoria. Non hanno colori.
- **Sito:** in fondo si aggiunge "Riga sotto il nome · Software".
- **Pubblica, Scarta, elenco delle modifiche:** gli stessi di oggi, per foto e progetti insieme.
  Il conteggio comprende entrambi e ogni riga dice che cosa cambia ("Progetto modificato: PackLog").
- **Anteprima:** nella parte Software il pulsante non compare finché la parte 2 non la rende
  possibile.

## Dati

Un solo documento JSON con tutto, come `albums.json`:

```json
{
  "tagline": "Sviluppatore · app Flutter e strumenti web.",
  "categories": [{ "slug": "app", "title": "App" }],
  "projects": [
    {
      "slug": "packlog",
      "title": "PackLog",
      "summary": "Le tue cose tra case e viaggi, e la valigia senza dimenticare niente.",
      "category": "app",
      "status": null,
      "featured": true,
      "language": "Dart",
      "technologies": ["Flutter", "Supabase"],
      "links": { "repository": "https://github.com/davidetarsi/PackLog", "store": null, "product": null },
      "blocks": [
        { "id": "b1", "type": "text", "heading": "Il problema", "text": "…" },
        { "id": "b2", "type": "photo", "name": "lista-k3f9a2.webp", "width": 1080, "height": 1900, "caption": "…" }
      ]
    }
  ]
}
```

| Campo | Regola |
| --- | --- |
| `title` | obbligatorio, al massimo 40 caratteri (deve stare sul chip) |
| `summary` | al massimo 80 caratteri (tre righe sul chip); può restare vuota |
| `category` | una categoria esistente, oppure nessuna |
| `status` | nessuno, `upcoming` (in arrivo), `personal` (uso personale) |
| `featured` | al massimo 3 progetti; con 3 scelti la casella degli altri è spenta e dice perché |
| `language` | testo libero, al massimo 30 caratteri; può restare vuoto |
| `technologies` | al massimo 12, scritte in un campo solo separate da virgole |
| `links` | solo `https://` |
| `blocks` | al massimo 40; testo al massimo 3000 caratteri, titolo 80, didascalia 200 |
| `categories` | al massimo 8, titoli di 60 caratteri, tutti diversi |
| `tagline` | al massimo 80 caratteri |

- Nel testo, una riga vuota separa i paragrafi. Il testo è sempre mostrato come testo, mai come HTML.
- Un blocco di testo vuoto si può salvare, ma il sito non lo mostra.
- La didascalia fa anche da testo alternativo. Senza, il sito usa "Immagine di <titolo>".
- Prima del primo salvataggio il documento vale: riga vuota, nessuna categoria, nessun progetto.

Le regole stanno in un solo file, usato sia dalla dashboard sia dal worker.

## Agganci nel template

Il template non nomina mai progetti o software: conosce solo **raccolte** (un documento JSON con le
sue foto) e **aree** della dashboard. Senza `custom/` si comporta esattamente come oggi.

### Worker

`src/worker.js` diventa `createWorker()`, da un nuovo file `src/worker/create-worker.js`. Un sito con
raccolte ha il suo punto d'ingresso, indicato da `main` in `wrangler.json`:

```js
// custom/worker.js
import { createWorker } from '../src/worker/create-worker.js';
import { software } from './software/data/collection.js';
export default createWorker({ collections: [software] });
```

Il worker è costruito da wrangler e non può cercare da solo un file facoltativo, come invece fa Vite:
per questo l'aggancio è un punto d'ingresso.

Una raccolta è un oggetto senza dipendenze da React o dal worker:

| Voce | Cosa fa |
| --- | --- |
| `name` | nome breve, minuscolo: `software` |
| `empty` | il documento quando non c'è ancora niente |
| `validate(doc)` | `{ ok: true }` oppure `{ ok: false, error }` |
| `photos(doc)` | le foto nominate: `[{ slug, name }]` |
| `diff(prima, dopo)` | le modifiche: `[{ type, slug, title }]` |

**Dove stanno i file**

| | Bozza (privata) | Pubblicato |
| --- | --- | --- |
| Documento | `draft/collections/<nome>.json` | `_collections/<nome>.json` |
| Foto | `staging/_collections/<nome>/<slug>/<foto>` | `_collections/<nome>/<slug>/<foto>` |

Un album non può iniziare con `_`, quindi le due cose non si incontrano mai.

**Indirizzi**

| Indirizzo | Cosa fa |
| --- | --- |
| `GET`, `PUT /api/admin/draft/collections/<nome>` | legge e salva la bozza |
| `PUT`, `DELETE /api/admin/staging/collections/<nome>/<slug>/<foto>` | foto in attesa |
| `GET /api/admin/preview/photo/collections/<nome>/<slug>/<foto>` | foto per la dashboard: in attesa, altrimenti pubblicata |
| `GET /api/data/collections/<nome>` | documento pubblicato, senza cache |

Gli indirizzi `/api/admin/` restano dietro Access e il controllo sull'origine, come gli altri. Una
raccolta non dichiarata risponde 404. Per le foto valgono le regole di oggi: solo WebP, al massimo
10 MB, nome di una foto già pubblicata rifiutato.

**Pubblica** resta una sola operazione, a passi e ripetibile:

1. Controlla: una foto nominata da una raccolta che non esiste da nessuna parte ferma tutto, prima di
   toccare il sito.
2. Copia le foto nuove, 25 per passo contando insieme album e raccolte.
3. Annota cosa cancellare.
4. Scrive i manifest, poi i documenti delle raccolte, poi album e sito.
5. Cancella le foto che nessuno nomina più. Per le raccolte cancella solo foto nominate dal documento
   pubblicato prima, o copiate da un passo interrotto: mai un'intera cartella.
6. Chiude la bozza.

**Scarta** toglie bozza e foto in attesa anche delle raccolte. La pulizia delle copie di una
pubblicazione interrotta oggi ricava l'album dal nome del file: va estesa, altrimenti cancellerebbe
foto pubblicate delle raccolte.

### Dashboard

Il template cerca `custom/dashboard.jsx`, come già fa con `custom/slots.js`:

```js
export default {
  mainLabel: 'Fotografia',
  areas: [
    {
      id: 'software',
      label: 'Software',
      collection: software,
      sections: [{ path: '/software', label: 'Progetti', icon: '<tracciato SVG>' }],
      routes: [{ path: 'software', element: <ProjectsScreen /> }],
      sitePanel: <SoftwareSitePanel />,
      describeChange,
      describeProblem,
      previewPath: null,
    },
  ],
};
```

- Senza aree non c'è interruttore e il menu resta quello di oggi.
- Gli indirizzi della parte Software sono `/software`, `/software/categories` e
  `/software/project/<slug>`, così nessun progetto può coincidere con "categories".
- Le schermate del sito importano dal template solo `src/dashboard/extension.js`, la porta pubblica:
  pulsanti, pannelli, conferme, frecce, trascinamento, `useCollection(nome)`,
  `useCollectionUpload(nome)` e l'indirizzo delle foto.
- `useCollection` salva con la coda di oggi (0,8 secondi dopo l'ultima modifica, errori e "Riprova"
  compresi). Due modifiche veloci non si annullano a vicenda.
- `useCollectionUpload` comprime come per gli album (WebP, 1900 px) e aggiunge al nome sei caratteri
  casuali, così un nome non viene mai riusato. Pubblica aspetta i caricamenti in corso.

## Nel sito

| File | Compito |
| --- | --- |
| `custom/worker.js` | punto d'ingresso del worker |
| `custom/dashboard.jsx` | dichiara l'area Software |
| `custom/software/data/collection.js` | regole, foto nominate, modifiche |
| `custom/software/data/edit.js` | operazioni sul documento: crea, sposta, elimina, evidenza, blocchi |
| `custom/software/dashboard/` | schermate Progetti, Progetto, Categorie, riga in Sito, stili |
| `wrangler.json` | `main: "custom/worker.js"` |

I testi delle schermate stanno in `custom/software/dashboard/texts.it.js`, separati da
`custom/texts.it.js`: quello lo scaricano i visitatori, questi servono solo alla dashboard.

## Casi particolari

- **Titolo svuotato:** resta l'ultimo valido, come per gli album.
- **Valore troppo lungo:** il campo lo dice e non salva; non si taglia mai il testo da soli.
- **"+ Foto" con più file:** un blocco per foto, nell'ordine scelto. Un file che non si apre (HEIC)
  viene nominato, gli altri vanno avanti.
- **Schermata chiusa durante un caricamento:** la foto entra comunque nel progetto. Se intanto il
  progetto è stato eliminato, la foto in attesa viene tolta.
- **"Sostituisci foto":** il blocco resta al suo posto con la sua didascalia. Se il caricamento
  fallisce resta la foto di prima.
- **Progetto eliminato e ricreato con lo stesso titolo:** è un progetto nuovo; le foto del vecchio
  spariscono alla pubblicazione.
- **Documento illeggibile sul cloud:** la schermata mostra l'errore e non permette di salvare, per non
  sovrascrivere tutto con un documento vuoto.
- **Pubblicazione in corso:** le modifiche aspettano e si salvano dopo.

## Riservatezza

- Pubblica manda online tutta la bozza. Un progetto di cui non si può ancora parlare non va inserito.
- Il documento pubblicato è leggibile da chiunque appena si pubblica, anche prima che la parte 2 lo
  mostri nella pagina.

## Prove

- **Template:** senza raccolte e aree i test di oggi passano invariati. Con una raccolta di prova
  dal nome neutro: salvataggio, foto, pubblicazione a più passi, interruzione e ripresa, scarto dopo
  un'interruzione, foto degli album mai toccate.
- **Sito:** regole del documento, operazioni, schermate, accessibilità da tastiera.
- **Integrazione:** `tests/integration/harness.js` parte da `src/worker.js` fisso; deve leggere `main`
  dalla configurazione, così prova il worker vero del sito.
- **A mano su staging:** Davide crea PackLog con una foto dal telefono, pubblica, modifica, scarta.
  Prima della PR riceve gli screenshot delle schermate vere su telefono e computer.

## Ordine

1. PR nel template: agganci e guida con un esempio completo in `docs/`.
2. Allineamento del sito e parte Software della dashboard, PR verso `staging`.
3. Prova su staging, poi `main`.
4. Documento della parte 2.

## Scelte mie, da correggere se non vanno

- I limiti di lunghezza della tabella.
- Massimo 3 progetti in evidenza, come i chip della scheda.
- Niente Anteprima nella parte Software fino alla parte 2.
- La riga sotto il nome vive nel documento dei progetti, anche se si modifica da Sito.
