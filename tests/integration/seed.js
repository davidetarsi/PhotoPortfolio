import { browserFixtures } from '../../scripts/qa/browser-fixtures.js';

export async function seedPublicData(env) {
  const entries = [
    ['_site/site.json', browserFixtures.site],
    ['_data/albums.json', browserFixtures.albums],
    ['qa-gallery/manifest.json', browserFixtures.manifest],
  ];

  for (const [key, value] of entries) {
    await env.BUCKET.put(key, JSON.stringify(value), {
      httpMetadata: { contentType: 'application/json' },
    });
  }

  for (const image of browserFixtures.manifest) {
    await env.BUCKET.put(`qa-gallery/${image.name}`, browserFixtures.imageSvg, {
      httpMetadata: { contentType: 'image/svg+xml' },
    });
  }
}

