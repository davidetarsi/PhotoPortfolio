import { LIMITS, software } from '../../custom/software/data/collection.js';

// Synthetic projects for the tests and the local previews: names and texts are made up, except
// the shapes, which are the ones of the dashboard.
const PROJECTS = [
  ['valigia', 'Valigia', 'Le tue cose tra case e viaggi, senza dimenticare niente.', 'app', null, 'Dart'],
  ['onda', 'Onda corta', 'Web radio da tutto il mondo.', 'app', 'upcoming', 'Dart'],
  ['modello', 'Il modello', 'Il sito che stai guardando.', 'web', null, 'JavaScript'],
  ['quaderno', 'Quaderno', 'Salva dal telefono quello che vuoi rileggere.', 'bot', 'personal', 'Python'],
  ['promemoria', 'Promemoria', 'Un messaggio al giorno, quando serve.', 'bot', 'personal', 'Python'],
  ['semi', 'Semi', 'Generatore di sfondi per la scheda.', null, null, 'Elm'],
  ['misure', 'Misure', 'Quanto pesa una pagina, a ogni modifica.', 'web', null, 'TypeScript'],
  ['fari', 'Fari', 'I fari italiani su una carta sola.', 'web', 'upcoming', ''],
];
const LONG_TITLES = [
  'Gestione degli inventari di casa e viaggi', // cut to the limit
  'Precipitevolissimevolmenteprecipitevoliss',
  'Il portfolio fotografico aperto a tutti',
].map(title => title.slice(0, LIMITS.title));

function svg(index, width, height) {
  const hue = (28 + index * 47) % 360;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="hsl(${hue} 24% 26%)"/><rect x="${width * 0.1}" y="${height * 0.12}" width="${width * 0.8}" height="${height * 0.2}" rx="8" fill="hsl(${hue} 30% 44%)"/><rect x="${width * 0.1}" y="${height * 0.4}" width="${width * 0.55}" height="${height * 0.46}" rx="8" fill="hsl(${hue} 28% 36%)"/></svg>`,
  );
}

/**
 * A published document of the software projects, with its photos.
 * @param {object} [options]
 * @param {number} [options.count] - How many projects, from 0 to 8.
 * @param {number} [options.featured] - How many of them, from the first, are on the board.
 * @param {boolean} [options.longTitles] - Titles at the limit on the board, one of them a single word.
 * @returns {{doc: object, images: Map<string, {bytes: Buffer, contentType: string}>}}
 */
export function makeSoftwareFixture({
  count = PROJECTS.length,
  featured = Math.min(3, count),
  longTitles = false,
} = {}) {
  if (!Number.isInteger(count) || count < 0 || count > PROJECTS.length)
    throw new RangeError(`count must be an integer from 0 to ${PROJECTS.length}`);
  const images = new Map();
  const photo = (slug, index, name, width, height, caption) => {
    images.set(`/__demo-images/_collections/software/${slug}/${name}`, {
      bytes: svg(index, width, height),
      contentType: 'image/svg+xml',
    });
    return { id: `foto-${name}`, type: 'photo', name, width, height, caption };
  };
  const projects = PROJECTS.slice(0, count).map(
    ([slug, title, summary, category, status, language], index) => ({
      slug,
      title: longTitles && index < LONG_TITLES.length ? LONG_TITLES[index] : title,
      summary: longTitles ? summary.padEnd(LIMITS.summary, ' lungo').slice(0, LIMITS.summary) : summary,
      category,
      status,
      featured: index < featured,
      language,
      technologies: index % 3 === 2 ? [] : ['Alfa', 'Beta', 'Gamma'],
      links: {
        repository: index % 2 === 0 ? `https://github.com/example/${slug}` : null,
        store: index === 0 ? 'https://store.example/valigia' : null,
        product: index === 2 ? 'https://example.com' : null,
      },
      blocks:
        index === 5
          ? []
          : [
              photo(slug, index, 'insieme.webp', 1600, 900, 'La schermata principale.'),
              {
                id: 'problema',
                type: 'text',
                heading: 'Il problema',
                text: 'Un testo dimostrativo, su due righe.\nLa seconda riga comincia qui.',
              },
              photo(slug, index + 3, 'telefono.webp', 780, 1500, ''),
              { id: 'altro', type: 'text', heading: '', text: 'Un paragrafo senza titolo.' },
            ],
    }),
  );
  const doc = {
    tagline: 'Sviluppatore · app e strumenti web.',
    categories: [
      { slug: 'app', title: 'App' },
      { slug: 'web', title: 'Web' },
      { slug: 'bot', title: 'Bot' },
      { slug: 'giochi', title: 'Giochi' },
    ],
    projects,
  };
  const validation = software.validate(doc);
  if (!validation.ok) throw new Error(`Invalid software fixture: ${validation.error}`);
  return { doc, images };
}
