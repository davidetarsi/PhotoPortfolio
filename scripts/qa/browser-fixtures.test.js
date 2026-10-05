import { describe, expect, it } from 'vitest';
import { browserFixtures } from './browser-fixtures.js';
import { validateAlbumsShape, validateManifestShape, validateSiteShape } from '../../src/shared/content-rules.js';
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
    expect(browserFixtures.config('http://127.0.0.1:1234').r2PublicUrl).toBe('http://127.0.0.1:1234/__qa-images');
  });
});
