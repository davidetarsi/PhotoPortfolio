// Interface copy of the personal pages (custom/), in Italian, in one place.
// The template's own pages read config/texts.config.js; these are the texts of the
// photography atlas, the software pages and the navigation. Phrases with a variable part
// are functions. A second language is a second file with the same keys.
export const personalTexts = {
  locale: 'it-IT',

  common: {
    retry: 'Riprova',
    close: 'Chiudi',
    backHome: 'Torna alla home',
    aboutAndContacts: 'About e contatti',
    technologies: 'Tecnologie',
    mainNavigation: 'Navigazione principale',
    otherSections: 'Altre sezioni del sito',
  },

  nav: {
    brandFallback: 'Portfolio',
    software: 'Software',
    photography: 'Fotografia',
    contact: 'Contatti',
  },

  contact: {
    sheet: 'Carta n. 02',
    scale: 'Scala 1:1',
    back: 'Torna alla carta',
    author: (year, name) => `© ${year} ${name}`,
  },

  photography: {
    atlas: {
      eyebrow: 'Foglio di rotta · Carta n. 01',
      allSeries: 'Tutte le serie ↓',
      allSeriesLabel: 'Tutte le serie, vai al catalogo',
      menu: 'Menu',
      /** Under the scale bar, on the chart: its length in nautical miles. */
      scaleMiles: miles => `${miles} miglia`,
      /** The north of the compass rose. */
      north: 'N',
      printsLabel: 'Album fotografici sulla carta',
    },
    attribution: {
      summary: 'Fonti',
      stride: samples => `Stride raster: ${samples} campioni.`,
      note: 'Carta inventata: le isole e le posizioni degli album non sono luoghi reali. Non per navigazione.',
      unavailable: 'La carta non è disponibile temporaneamente.',
      loading: 'Caricamento delle fonti geografiche locali.',
    },
    print: {
      openLabel: (title, category) => `Apri album ${title}${category ? `, ${category}` : ''}`,
      coverAlt: (title, description) =>
        `Copertina della serie ${title}${description ? `: ${description}` : ''}`,
      coverMissing: 'Copertina non disponibile',
    },
    catalog: {
      eyebrow: 'Archivio fotografico',
      title: 'Tutte le serie',
      loadingTitle: 'Caricamento delle serie fotografiche',
      loadingBody: 'Sto caricando il portfolio fotografico.',
      errorTitle: 'Serie temporaneamente non disponibili',
      errorBody: 'Impossibile caricare le serie fotografiche.',
      errorNetwork: 'Controlla la connessione e riprova.',
      errorLater: 'Riprova tra qualche minuto.',
      emptyTitle: 'Nessuna serie disponibile',
      emptyBody: 'Le serie fotografiche non sono ancora disponibili.',
      filtersLabel: 'Filtra le serie per categoria',
      allCategories: 'Tutte',
      filterStatus: (category, count) => `${category}: ${count} serie`,
    },
    album: {
      titleFallback: 'Album fotografico',
      notFoundTitle: 'Album non trovato',
      close: 'Chiudi album',
      galleryError: 'Non è stato possibile caricare le fotografie.',
      status: {
        loading: 'Caricamento delle fotografie…',
        empty: 'Nessuna foto trovata in questo album.',
        not_found: 'Album non trovato.',
        error: 'Non è stato possibile caricare l’album. Controlla la connessione e riprova.',
        no_image_url: 'Le immagini non sono disponibili senza un URL pubblico R2.',
      },
    },
  },

  software: {
    board: {
      eyebrow: 'Scheda · Carta n. 03',
      scale: '10 mm',
      allProjects: 'Tutti i progetti ↓',
      allProjectsLabel: "Tutti i progetti, vai all'elenco",
      menu: 'Menu',
      projectsLabel: 'Progetti in evidenza',
    },
    list: {
      title: 'Tutti i progetti',
      loading: 'Sto caricando i progetti.',
      empty: 'Nessun progetto per ora.',
      error: 'I progetti non sono disponibili ora.',
      filtersLabel: 'Filtra i progetti per categoria',
      allCategories: 'Tutti',
      filterStatus: (category, count) => `${category}: ${count} ${count === 1 ? 'progetto' : 'progetti'}`,
      github: 'GitHub ↗',
      githubLabel: 'GitHub, si apre in una nuova scheda',
    },
    status: { upcoming: 'in arrivo', personal: 'uso personale' },
    page: {
      loadingTitle: 'Progetto',
      loading: 'Sto caricando il progetto.',
      close: 'Chiudi il progetto',
      photoAlt: title => `Immagine di ${title}`,
      links: { product: 'Apri il sito ↗', store: "Scarica l'app ↗", repository: 'Codice su GitHub ↗' },
      code: 'Codice ↗',
      newTab: label => `${label.replace(' ↗', '')}, si apre in una nuova scheda`,
      notFoundTitle: 'Progetto non trovato',
      notFound: 'Questo progetto non esiste, o non è più pubblicato.',
      errorTitle: 'Progetto non disponibile',
      error: 'Non riesco a caricare il progetto ora.',
      backToList: 'Vai a tutti i progetti',
    },
    projectEyebrow: 'Progetto software',
    allProjects: 'Tutti i progetti',
    actions: {
      product: 'Apri il progetto',
      store: 'Vai allo store',
      caseStudy: 'Leggi il case study',
      repository: 'Vedi il repository pubblico',
      details: 'Dettagli del progetto',
      next: 'Prossimo progetto',
      discover: 'Scopri il progetto',
    },
    home: {
      terminalTitle: 'DT // PORTFOLIO',
      terminalState: 'SESSIONE PERSONALE',
      eyebrow: 'Software · prodotti e progetti',
      greeting: name => (name ? `Ciao, sono ${name}.` : 'Ciao.'),
      lede: 'Sono uno sviluppatore software e fotografo. Progetto strumenti digitali chiari, utili e fatti per essere usati.',
      featuredLabel: 'Progetti software in evidenza',
      featuredEyebrow: 'Selezione in evidenza',
      sceneLabel: 'CIRCUITO // A',
      selectProject: 'Seleziona un progetto',
      moreProjects: 'Altri progetti',
      selectedEyebrow: 'Progetto selezionato',
      loadingTitle: 'Caricamento dei progetti',
      loadingBody: 'Attendi qualche istante mentre preparo la selezione Software.',
      errorTitle: 'Progetti software non disponibili',
      errorBody: 'Non è stato possibile caricare la selezione. Puoi consultare l’indice completo.',
      emptyTitle: 'Nessun progetto in evidenza',
      emptyBody: 'Al momento non ci sono progetti software pubblicati in questa selezione.',
      photography: {
        eyebrow: 'Un altro sguardo',
        title: 'Fotografia',
        body: 'Sport, viaggi e luoghi da ricordare.',
        link: 'Esplora le fotografie',
        unavailable: 'Fotografia non disponibile',
        alt: name =>
          name
            ? `Fotografia di ${name}: una selezione dal portfolio`
            : 'Una selezione dal portfolio fotografico',
      },
    },
    index: {
      eyebrow: 'Lavori e prodotti',
      title: 'Progetti software',
      intro:
        'Prodotti e strumenti che ho progettato e sviluppato. Ogni scheda racconta il progetto e come provarlo.',
      loadingTitle: 'Caricamento dei progetti',
      loadingBody: 'Sto caricando i progetti software.',
      errorTitle: 'Progetti temporaneamente non disponibili',
      errorBody: 'Non è stato possibile caricare i progetti. Riprova tra qualche minuto.',
      emptyTitle: 'Nessun progetto pubblicato',
      emptyBody: 'I progetti saranno raccolti qui quando saranno pronti per essere condivisi.',
    },
    project: {
      role: 'Il mio ruolo',
      period: 'Periodo',
      caseStudy: 'Case study',
      loadingTitle: 'Caricamento del progetto',
      loadingBody: 'Sto caricando i dettagli del progetto.',
      errorTitle: 'Progetto temporaneamente non disponibile',
      errorBody: 'Non è stato possibile caricare il progetto. Riprova tra qualche minuto.',
      notFoundTitle: 'Progetto non trovato',
      notFoundBody: 'Questo progetto non è disponibile o non esiste.',
    },
  },
};
