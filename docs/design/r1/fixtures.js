const photoTitles = [
  'Luce prima della pioggia', 'Strade verso il mare', 'Una domenica in curva',
  'Appunti dalla costa', 'Binari del mattino', 'Pietra e silenzio',
  'Notturno urbano', 'Vento sulle colline',
];

export const DEMO_PHOTOS = photoTitles.map((title, index) => ({
  title,
  longTitle: index === 0 ? 'Luce prima della pioggia — appunti di viaggio tra costa, strade secondarie e cieli in cambiamento' : title,
  description: `Illustrazione dimostrativa ${index + 1}, nessuna fotografia reale o località attribuita.`,
  cover: index === 2 ? null : index + 1,
}));

export const DEMO_PROJECTS = photoTitles.map((title, index) => ({
  title: ['Archivio tascabile', 'Atlante delle piccole cose', 'Strumenti di viaggio', 'Taccuino digitale', 'Diario dei percorsi', 'Luce di prova', 'Dati in movimento', 'Esperimento web'][index],
  longTitle: 'Archivio tascabile — una raccolta dimostrativa di strumenti, note e percorsi digitali',
  cover: null,
  summary: 'Progetto illustrativo per esaminare gerarchia, leggibilità e selezione; non è un prodotto pubblicato.',
  technology: index % 2 ? 'TypeScript · web' : 'Flutter · mobile',
}));

export const PALETTE_PAIRS = [
  { name: 'testo carta', foreground: '#253238', background: '#f4f0e5', foregroundToken: '--paper-ink', backgroundToken: '--paper', minimum: 4.5 },
  { name: 'focus carta', foreground: '#174e63', background: '#f4f0e5', foregroundToken: '--paper-focus', backgroundToken: '--paper', minimum: 4.5 },
  { name: 'testo circuito', foreground: '#f3f6f4', background: '#111c24', foregroundToken: '--night-ink', backgroundToken: '--night', minimum: 4.5 },
  { name: 'focus circuito', foreground: '#8bd9cb', background: '#111c24', foregroundToken: '--night-focus', backgroundToken: '--night', minimum: 4.5 },
  { name: 'testo pannello carta', foreground: '#46565d', background: '#f4f0e5', foregroundToken: '--muted-ink', backgroundToken: '--paper', minimum: 4.5 },
  { name: 'testo pannello scuro', foreground: '#d1dcdf', background: '#111c24', foregroundToken: '--muted-night', backgroundToken: '--night', minimum: 4.5 },
  { name: 'didascalia polaroid', foreground: '#46565d', background: '#fffdf6', foregroundToken: '--photo-caption', backgroundToken: '--photo-card', minimum: 4.5 },
  { name: 'focus polaroid', foreground: '#174e63', background: '#fffdf6', foregroundToken: '--paper-focus', backgroundToken: '--photo-card', minimum: 4.5 },
  { name: 'testo chip tecnico', foreground: '#f3f6f4', background: '#1a2b35', foregroundToken: '--chip-ink', backgroundToken: '--chip-surface', minimum: 4.5 },
  { name: 'didascalia chip tecnico', foreground: '#d1dcdf', background: '#1a2b35', foregroundToken: '--chip-muted', backgroundToken: '--chip-surface', minimum: 4.5 },
  { name: 'focus chip tecnico', foreground: '#8bd9cb', background: '#1a2b35', foregroundToken: '--night-focus', backgroundToken: '--chip-surface', minimum: 4.5 },
  { name: 'editoriale scuro', foreground: '#f3f6f4', background: '#111c24', foregroundToken: '--editorial-dark-ink', backgroundToken: '--editorial-dark-surface', minimum: 4.5 },
  { name: 'editoriale chiaro', foreground: '#253238', background: '#f4f0e5', foregroundToken: '--editorial-light-ink', backgroundToken: '--editorial-light-surface', minimum: 4.5 },
];
