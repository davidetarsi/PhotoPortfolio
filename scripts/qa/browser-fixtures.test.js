import { describe, expect, it } from 'vitest';
import { browserFixtures, makeAlbumFixtures, makeProjectFixtures } from './browser-fixtures.js';
import {
  validateAlbumsShape,
  validateManifestShape,
  validateSiteShape,
} from '../../src/shared/content-rules.js';
import { validateProjectMeta } from '../../custom/software/project-schema.js';

describe('browser QA fixtures', () => {
  it('conforms to the real gallery and metadata validators', () => {
    expect(validateSiteShape(browserFixtures.site).ok).toBe(true);
    expect(validateAlbumsShape(browserFixtures.albums).ok).toBe(true);
    expect(validateManifestShape(browserFixtures.manifest).ok).toBe(true);
    for (const project of browserFixtures.projects) {
      expect(() => validateProjectMeta(project, `${project.slug}.md`)).not.toThrow();
    }
  });

  it('builds image URLs on the ephemeral preview origin', () => {
    expect(browserFixtures.config('http://127.0.0.1:1234').r2PublicUrl).toBe(
      'http://127.0.0.1:1234/__qa-images',
    );
  });

  it('exposes the independent photography fixture factory to browser QA', () => {
    const fixtures = browserFixtures.makePhotographyFixtures(1);
    expect(fixtures.albums.albums[0].slug).toBe('qa-photo-1');
    expect(fixtures.manifests.get('qa-photo-1')).toHaveLength(2);
  });

  it('creates validated project and album fixtures for the supported matrix counts', () => {
    for (const count of [0, 1, 4, 8]) {
      const projects = makeProjectFixtures(count, { longTitles: true });
      projects.forEach(project =>
        expect(() => validateProjectMeta(project, `${project.slug}.md`)).not.toThrow(),
      );
      const detailFixtures = projects.map(project => ({
        ...project,
        title: `Dettaglio lungo: ${project.title}`,
      }));
      detailFixtures.forEach(project =>
        expect(() => validateProjectMeta(project, `${project.slug}.md`)).not.toThrow(),
      );
      const gallery = makeAlbumFixtures(count, { longTitles: true });
      expect(validateAlbumsShape(gallery.albums).ok).toBe(true);
      expect(validateManifestShape(gallery.manifest).ok).toBe(true);
      if (count > 0)
        expect(validateAlbumsShape(makeAlbumFixtures(count, { cover: 'missing' }).albums).ok).toBe(true);
    }
  });
});
