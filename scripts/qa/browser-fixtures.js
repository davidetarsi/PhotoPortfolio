import {
  validateAlbumsShape,
  validateManifestShape,
  validateSiteShape,
} from '../../src/shared/content-rules.js';
import { makePhotographyFixtures } from './photography-fixtures.js';
import { makeSoftwareFixture } from './software-fixtures.js';

const site = { name: 'Davide Tarsi', bio: 'Portfolio locale di prova.', hero: null, social: {} };
const albums = {
  albums: [
    {
      slug: 'qa-gallery',
      title: 'Galleria di prova',
      description: 'Immagini sintetiche locali.',
      coverName: 'cover.webp',
    },
  ],
};
const manifest = [
  { name: 'cover.webp', width: 640, height: 480 },
  { name: 'street.webp', width: 480, height: 640 },
];
export function makeAlbumFixtures(count = 1, { longTitles = false, cover = 'valid' } = {}) {
  const items = Array.from({ length: count }, (_, index) => ({
    slug: index === 0 ? 'qa-gallery' : `qa-gallery-${index + 1}`,
    title: longTitles
      ? `Serie fotografica con titolo molto lungo per la verifica responsive ${index + 1}`
      : index === 0
        ? 'Galleria di prova'
        : `Galleria QA ${index + 1}`,
    description: 'Immagini sintetiche locali.',
    coverName: cover === 'missing' ? null : `cover-${index + 1}.webp`,
  }));
  const cleanAlbums = items.map(({ slug, title, description, coverName }) => ({
    slug,
    title,
    description,
    coverName,
  }));
  const images = items.flatMap(({ slug, coverName }, index) =>
    coverName
      ? [
          { name: coverName, width: 640, height: 480, albumSlug: slug },
          { name: `street-${index + 1}.webp`, width: 480, height: 640, albumSlug: slug },
        ]
      : [],
  );
  return {
    albums: { albums: cleanAlbums },
    manifest: images.map(({ name, width, height }) => ({ name, width, height })),
    images,
  };
}

for (const [label, result] of [
  ['site', validateSiteShape(site)],
  ['albums', validateAlbumsShape(albums)],
  ['manifest', validateManifestShape(manifest)],
]) {
  if (!result.ok) throw new Error(`Invalid browser ${label} fixture: ${result.error}`);
}

// One-pixel SVG used only by intercepted browser image requests.
const imageSvg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#376b74"/></svg>',
);

export const browserFixtures = Object.freeze({
  site,
  albums,
  manifest,
  software: makeSoftwareFixture().doc,
  imageSvg,
  config: baseUrl => ({ r2PublicUrl: `${baseUrl}/__qa-images` }),
  makeSoftwareFixture,
  makeAlbumFixtures,
  makePhotographyFixtures,
});
