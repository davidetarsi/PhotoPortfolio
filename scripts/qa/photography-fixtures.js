import {
  validateAlbumsShape,
  validateManifestShape,
  validateSiteShape,
} from '../../src/shared/content-rules.js';

const deepFreeze = value => {
  if (value && typeof value === 'object' && !Buffer.isBuffer(value) && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

function svgFor(index, width, height) {
  const hue = (188 + index * 31) % 360;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="hsl(${hue} 35% 78%)"/><path d="M0 ${height * 0.72} Q${width * 0.3} ${height * 0.35} ${width * 0.55} ${height * 0.68} T${width} ${height * 0.46} V${height} H0Z" fill="hsl(${(hue + 38) % 360} 32% 56%)"/><text x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="#18303b" font-size="${Math.max(12, Math.round(width / 14))}">DEMO ${index + 1}</text></svg>`,
  );
}

/** Creates deterministic synthetic photography data. No public files or real images are written. */
export function makePhotographyFixtures(
  count = 8,
  { longTitles = false, coverMode = 'mixed', manifestMode = 'ready' } = {},
) {
  if (!Number.isInteger(count) || count < 0 || count > 30)
    throw new RangeError('count must be an integer from 0 to 30');
  if (!['mixed', 'missing', 'broken'].includes(coverMode))
    throw new TypeError('coverMode must be mixed, missing, or broken');
  if (!['ready', 'empty', 'error', 'slow', 'slow-a-b', 'malformed'].includes(manifestMode))
    throw new TypeError('manifestMode is invalid');
  const albums = { albums: [] };
  const manifests = new Map();
  const images = new Map();
  const ratios = [
    [420, 640],
    [720, 480],
    [900, 360],
  ];
  for (let index = 0; index < count; index += 1) {
    const slug = `qa-photo-${index + 1}`;
    const coverName = coverMode === 'missing' ? null : `cover-${index + 1}.webp`;
    const album = {
      slug,
      title: longTitles
        ? `Serie fotografica demo con titolo deliberatamente molto lungo per verificare la composizione responsive ${index + 1}`
        : `Serie demo ${index + 1}`,
      description: 'Contenuti sintetici locali, senza luoghi o fotografie reali.',
      coverName,
    };
    albums.albums.push(album);
    const [width, height] = ratios[index % ratios.length];
    const entries =
      manifestMode === 'empty'
        ? []
        : [
            { name: `photo-${index + 1}-1.webp`, width, height },
            { name: `photo-${index + 1}-2.webp`, width: height, height: width },
          ];
    manifests.set(
      slug,
      manifestMode === 'error'
        ? null
        : manifestMode === 'malformed'
          ? [{ name: 'invalid.jpg', width: 1, height: 1 }]
          : entries,
    );
    if (coverName && coverMode !== 'broken')
      images.set(`/__demo-images/${slug}/${coverName}`, {
        bytes: svgFor(index, width, height),
        contentType: 'image/svg+xml',
      });
    entries.forEach((entry, imageIndex) =>
      images.set(`/__demo-images/${slug}/${entry.name}`, {
        bytes: svgFor(index + imageIndex + 1, entry.width, entry.height),
        contentType: 'image/svg+xml',
      }),
    );
  }
  const site = {
    name: 'Portfolio demo locale',
    bio: 'Demo locale: album e immagini sono fixture sintetiche, non contenuti pubblicati.',
    hero: null,
    social: {},
  };
  const config = { r2PublicUrl: '/__demo-images', turnstileSitekey: null };
  for (const [name, validation] of [
    ['site', validateSiteShape(site)],
    ['albums', validateAlbumsShape(albums)],
  ]) {
    if (!validation.ok) throw new Error(`Invalid photography ${name} fixture: ${validation.error}`);
  }
  for (const manifest of manifests.values())
    if (manifest && !validateManifestShape(manifest).ok && manifestMode === 'ready')
      throw new Error('Invalid generated manifest fixture');
  deepFreeze(site);
  deepFreeze(albums);
  deepFreeze(config);
  for (const manifest of manifests.values()) if (manifest) deepFreeze(manifest);
  return Object.freeze({ site, albums, config, manifests, images });
}
