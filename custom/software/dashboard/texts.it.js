// Interface copy of the Software part of the dashboard. Apart from custom/texts.it.js, which
// the public pages load: visitors do not download the dashboard's words.
import { LIMITS } from '../data/collection.js';

const count = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

export const t = {
  photography: 'Fotografia',
  area: 'Software',
  projects: 'Progetti',
  categories: 'Categorie',
  loadError: 'Non riesco a leggere i progetti. Controlla la connessione e ricarica la pagina.',
  cancel: 'Annulla',
  save: 'Salva',
  moveUp: name => `Sposta su: ${name}`,
  moveDown: name => `Sposta giù: ${name}`,
  tooLong: max => `Al massimo ${max} caratteri: questa modifica non è salvata.`,
  required: 'Serve un titolo: resta salvato quello di prima.',

  status: { none: 'Nessuno', upcoming: 'In arrivo', personal: 'Uso personale' },

  list: {
    hint: n =>
      `L'ordine è quello dell'elenco sul sito. I progetti con la stella sono i chip grandi della scheda: ${n} di ${LIMITS.featured}.`,
    empty: 'Non c’è ancora nessun progetto.',
    create: 'Nuovo progetto',
    createConfirm: 'Crea',
    title: 'Titolo',
    featured: 'In evidenza',
    noCategory: 'senza categoria',
    problems: {
      invalid: 'Scrivi un titolo con almeno una lettera o un numero.',
      tooLong: `Al massimo ${LIMITS.title} caratteri.`,
      taken: 'Esiste già un progetto con questo nome.',
    },
  },

  project: {
    back: '← Tutti i progetti',
    notFound: 'Questo progetto non c’è più.',
    title: 'Titolo',
    summary: 'Riga breve',
    category: 'Categoria',
    noCategory: 'Nessuna',
    status: 'Stato',
    featured: 'In evidenza sulla scheda',
    featuredCount: n => `${n} di ${LIMITS.featured}`,
    featuredFull: `Ce ne sono già ${LIMITS.featured}: togline uno per scegliere questo.`,
    language: 'Linguaggio',
    technologies: 'Tecnologie',
    technologiesHint: 'Separate da virgole.',
    technologiesProblem: `Al massimo ${LIMITS.technologies}, di ${LIMITS.technology} caratteri l'una: questa modifica non è salvata.`,
    links: { repository: 'Link a GitHub', store: 'Link allo store', product: 'Link al sito' },
    linkProblem: 'Il link deve iniziare con https://: questa modifica non è salvata.',
    page: 'Pagina del progetto',
    pageEmpty: 'La pagina è vuota: aggiungi un testo o una foto.',
    text: 'Testo',
    photo: 'Foto',
    addText: '+ Testo',
    addPhoto: '+ Foto',
    heading: 'Titolo (facoltativo)',
    headingLabel: n => `Titolo del blocco ${n}`,
    textLabel: n => `Testo del blocco ${n}`,
    caption: 'Didascalia',
    replace: 'Sostituisci foto',
    replaceLabel: n => `Sostituisci la foto del blocco ${n}`,
    uploading: 'Caricamento in corso…',
    blocksFull: `Al massimo ${LIMITS.blocks} blocchi.`,
    blockName: n => `blocco ${n}`,
    deleteBlock: n => `Elimina il blocco ${n}`,
    deleteBlockTitle: 'Eliminare questo blocco?',
    deleteBlockBody: 'Il suo contenuto si perde. Il sito cambia solo quando pubblichi.',
    delete: 'Elimina',
    deleteProject: 'Elimina progetto',
    deleteTitle: title => `Eliminare ${title}?`,
    deleteBody: 'Si perdono i suoi testi e le sue foto. Sul sito il progetto resta finché non pubblichi.',
  },

  category: {
    hint: "Sono i filtri dell'elenco dei progetti, in questo ordine.",
    full: `Al massimo ${LIMITS.categories} categorie.`,
    empty: 'Non c’è ancora nessuna categoria.',
    create: 'Nuova categoria',
    edit: 'Modifica categoria',
    title: 'Nome',
    count: n => (n === 0 ? 'nessun progetto' : count(n, 'progetto', 'progetti')),
    delete: 'Elimina',
    deleteTitle: title => `Eliminare ${title}?`,
    deleteBody: n =>
      n === 0
        ? 'Nessun progetto la usa.'
        : `${count(n, 'progetto resta', 'progetti restano')} senza categoria.`,
    problems: {
      invalid: 'Scrivi un nome con almeno una lettera o un numero.',
      tooLong: `Al massimo ${LIMITS.categoryTitle} caratteri.`,
      taken: 'Esiste già una categoria con questo nome.',
    },
  },

  site: { group: 'Software', tagline: 'Riga sotto il nome' },

  changes: {
    tagline: () => 'Riga sotto il nome nella parte Software',
    'project-added': title => `Progetto nuovo: ${title}`,
    'project-changed': title => `Progetto modificato: ${title}`,
    'project-removed': title => `Progetto eliminato: ${title}`,
    'projects-reordered': () => 'Nuovo ordine dei progetti',
    'category-added': title => `Categoria software nuova: ${title}`,
    'category-renamed': title => `Categoria software rinominata: ${title}`,
    'category-removed': title => `Categoria software eliminata: ${title}`,
    'categories-reordered': () => 'Nuovo ordine delle categorie software',
  },
};
