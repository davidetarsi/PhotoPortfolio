import { describe, expect, it } from 'vitest';
import {
  validateAlbumsShape,
  validateManifestShape,
  validateSiteShape,
} from '../../src/shared/content-rules.js';
import { makePhotographyFixtures } from './photography-fixtures.js';

describe('photography local demo fixtures', () => {
  it('builds validated, independent manifests for every supported album count', () => {
    for (const count of [0, 1, 3, 8, 30]) {
      const fixtures = makePhotographyFixtures(count, { longTitles: true });
      expect(validateSiteShape(fixtures.site).ok).toBe(true);
      expect(validateAlbumsShape(fixtures.albums).ok).toBe(true);
      expect(fixtures.albums.albums).toHaveLength(count);
      expect(fixtures.manifests.size).toBe(count);
      expect(new Set(fixtures.albums.albums.map(album => album.slug)).size).toBe(count);
      for (const album of fixtures.albums.albums) {
        const manifest = fixtures.manifests.get(album.slug);
        expect(validateManifestShape(manifest).ok).toBe(true);
        expect(manifest.length).toBeGreaterThan(0);
      }
    }
  });

  it('returns isolated immutable data and mixed-ratio local SVG image resources', () => {
    const first = makePhotographyFixtures(3);
    const second = makePhotographyFixtures(3);
    expect(first.albums).not.toBe(second.albums);
    expect(Object.isFrozen(first.albums.albums[0])).toBe(true);
    expect([...first.images.values()].every(image => image.contentType === 'image/svg+xml')).toBe(true);
    expect(new Set([...first.images.values()].map(image => image.bytes.toString())).size).toBe(9);
  });

  it('labels demo data and supports explicit cover and manifest failure fixtures', () => {
    expect(makePhotographyFixtures(8).site.bio).toMatch(/demo/i);
    expect(makePhotographyFixtures(1, { coverMode: 'missing' }).albums.albums[0].coverName).toBeNull();
    expect(makePhotographyFixtures(1, { manifestMode: 'empty' }).manifests.get('qa-photo-1')).toEqual([]);
    expect(makePhotographyFixtures(1, { manifestMode: 'error' }).manifests.get('qa-photo-1')).toBeNull();
  });
});
