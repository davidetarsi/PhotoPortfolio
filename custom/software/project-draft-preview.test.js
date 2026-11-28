import { lstat, mkdtemp, mkdir, readFile, readlink, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadDraftPreview } from './project-draft-preview.js';

const temporaryDirectories = [];

function entry(slug, overrides = {}) {
  return {
    title: slug,
    slug,
    summary: `Descrizione provvisoria di ${slug}.`,
    technologies: ['JavaScript'],
    repositoryUrl: `https://github.com/davidetarsi/${slug}`,
    coverFile: `${slug}-draft-cover.svg`,
    ...overrides,
  };
}

async function makeDraftDirectory(
  entries = [entry('alpha')],
  { markdown = '## Risultato\n\nDa scrivere.' } = {},
) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'projects-draft-preview-'));
  temporaryDirectories.push(root);
  await writeFile(path.join(root, 'preview.json'), JSON.stringify(entries), 'utf8');
  for (const item of entries) {
    if (typeof item?.slug !== 'string' || !/^[a-z0-9-]+$/.test(item.slug)) continue;
    if (markdown !== null) await writeFile(path.join(root, `${item.slug}.md`), markdown, 'utf8');
    if (typeof item.coverFile === 'string' && !item.coverFile.includes('/')) {
      await writeFile(path.join(root, item.coverFile), `<svg><text>${item.slug}</text></svg>`, 'utf8');
    }
  }
  return root;
}

async function snapshot(directory) {
  const result = [];
  for (const name of (await readdir(directory)).sort()) {
    const fullPath = path.join(directory, name);
    const info = await lstat(fullPath);
    if (info.isDirectory()) result.push([name, await snapshot(fullPath)]);
    else if (info.isSymbolicLink()) result.push([name, `symlink:${await readlink(fullPath)}`]);
    else result.push([name, await readFile(fullPath)]);
  }
  return result;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })),
  );
});

describe('loadDraftPreview', () => {
  it('builds safe Software-compatible records and allowlisted memory resources without changing draft files', async () => {
    const entries = [
      entry('packlog', {
        title: 'PackLog',
        technologies: ['Flutter', 'Dart'],
        repositoryUrl: 'https://github.com/davidetarsi/PackLog',
      }),
      entry('photo-portfolio-template', {
        title: 'Photo Portfolio Template',
        technologies: ['JavaScript', 'Vite'],
        repositoryUrl: 'https://github.com/davidetarsi/PhotoPortfolioTemplate',
      }),
    ];
    const draftDir = await makeDraftDirectory(entries, {
      markdown: '## Risultato\n\nDa scrivere.\n\n<script>alert(1)</script>',
    });
    const before = await snapshot(draftDir);

    const catalog = await loadDraftPreview({ draftDir });

    expect(catalog.projects.map(project => project.slug)).toEqual(['packlog', 'photo-portfolio-template']);
    expect(catalog.projects[0].bodyHtml).toContain('Da scrivere.');
    expect(catalog.projects[0].bodyHtml).not.toMatch(/<script|onerror=|javascript:/i);
    expect(catalog.projects[0]).not.toHaveProperty('productUrl');
    expect(catalog.projects[0]).not.toHaveProperty('role');
    expect(catalog.projects[0].featured).toBe(false);

    const cover = catalog.resources.get('/projects/packlog/packlog-draft-cover.svg');
    expect(cover.contentType).toBe('image/svg+xml');
    expect(String(cover.body)).toContain('<svg>');
    expect(JSON.parse(catalog.resources.get('/generated/software/projects-index.json').body)).toHaveLength(2);
    expect(JSON.parse(catalog.resources.get('/generated/software/projects/packlog.json').body).slug).toBe(
      'packlog',
    );
    expect([...catalog.resources.keys()].sort()).toEqual([
      '/generated/software/projects-index.json',
      '/generated/software/projects/packlog.json',
      '/generated/software/projects/photo-portfolio-template.json',
      '/projects/packlog/packlog-draft-cover.svg',
      '/projects/photo-portfolio-template/photo-portfolio-template-draft-cover.svg',
    ]);
    expect(await snapshot(draftDir)).toEqual(before);
  });

  it('rejects a manifest that is not an array', async () => {
    const draftDir = await makeDraftDirectory();
    await writeFile(path.join(draftDir, 'preview.json'), JSON.stringify({ slug: 'alpha' }));

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/preview\.json.*array/i);
  });

  it('rejects a missing manifest with a clear path diagnostic', async () => {
    const draftDir = await makeDraftDirectory();
    await rm(path.join(draftDir, 'preview.json'));

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(
      /preview: manifest preview\.json could not be resolved/i,
    );
  });

  it('rejects malformed JSON in the manifest', async () => {
    const draftDir = await makeDraftDirectory();
    await writeFile(path.join(draftDir, 'preview.json'), '[broken', 'utf8');

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/preview\.json.*valid JSON/i);
  });

  it('rejects a manifest symlink whose target escapes the draft directory', async () => {
    const draftDir = await makeDraftDirectory();
    const externalDir = await mkdtemp(path.join(os.tmpdir(), 'projects-draft-preview-external-'));
    temporaryDirectories.push(externalDir);
    const externalManifest = path.join(externalDir, 'preview.json');
    await writeFile(externalManifest, JSON.stringify([entry('alpha')]));
    await rm(path.join(draftDir, 'preview.json'));
    await symlink(externalManifest, path.join(draftDir, 'preview.json'));

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(
      /preview: manifest preview\.json must resolve inside/i,
    );
  });

  it('rejects duplicate slugs before loading either project', async () => {
    const draftDir = await makeDraftDirectory([entry('alpha'), entry('alpha')]);

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/alpha.*preview\.json.*duplicate/i);
  });

  it.each(['software', '../outside'])(
    'rejects reserved or unsafe slug %s before reading files',
    async slug => {
      const draftDir = await makeDraftDirectory([entry(slug)]);

      await expect(loadDraftPreview({ draftDir })).rejects.toThrow(
        /(?:preview\.json.*slug|software\.md.*slug)/i,
      );
    },
  );

  it('rejects unexpected manifest fields', async () => {
    const draftDir = await makeDraftDirectory([entry('alpha', { status: 'active' })]);

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/preview\.json.*status.*not.*recognized/i);
  });

  it('rejects empty Markdown with the project slug and source filename', async () => {
    const draftDir = await makeDraftDirectory([entry('alpha')], { markdown: ' \n ' });

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/alpha.*alpha\.md.*non-empty/i);
  });

  it('rejects a missing Markdown file before returning a partial catalog', async () => {
    const draftDir = await makeDraftDirectory([entry('alpha')], { markdown: null });

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/alpha.*alpha\.md/i);
  });

  it('rejects a missing cover file before returning a partial catalog', async () => {
    const draftDir = await makeDraftDirectory([entry('alpha')]);
    await rm(path.join(draftDir, 'alpha-draft-cover.svg'));

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/alpha.*alpha-draft-cover\.svg/i);
  });

  it('rejects a cover directory instead of treating it as an asset', async () => {
    const draftDir = await makeDraftDirectory([entry('alpha')]);
    await rm(path.join(draftDir, 'alpha-draft-cover.svg'));
    await mkdir(path.join(draftDir, 'alpha-draft-cover.svg'));

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/alpha.*alpha-draft-cover\.svg/i);
  });

  it.each(['../outside.svg', '%2e%2e.svg', 'nested/cover.svg', 'nested\\cover.svg', 'cover.svg?x=1'])(
    'rejects unsafe cover filename %s',
    async coverFile => {
      const draftDir = await makeDraftDirectory([entry('alpha', { coverFile })]);

      await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/alpha.*coverFile/i);
    },
  );

  it('rejects a Markdown symlink whose target escapes the draft directory', async () => {
    const draftDir = await makeDraftDirectory([entry('alpha')]);
    const externalDir = await mkdtemp(path.join(os.tmpdir(), 'projects-draft-preview-external-'));
    temporaryDirectories.push(externalDir);
    const externalMarkdown = path.join(externalDir, 'alpha.md');
    await writeFile(externalMarkdown, '## Outside\n\nNot local.');
    await rm(path.join(draftDir, 'alpha.md'));
    await symlink(externalMarkdown, path.join(draftDir, 'alpha.md'));

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/alpha.*alpha\.md.*inside/i);
  });

  it('rejects a cover symlink whose target escapes the draft directory', async () => {
    const draftDir = await makeDraftDirectory([entry('alpha')]);
    const externalDir = await mkdtemp(path.join(os.tmpdir(), 'projects-draft-preview-external-'));
    temporaryDirectories.push(externalDir);
    const externalCover = path.join(externalDir, 'cover.svg');
    await writeFile(externalCover, '<svg/>');
    await rm(path.join(draftDir, 'alpha-draft-cover.svg'));
    await symlink(externalCover, path.join(draftDir, 'alpha-draft-cover.svg'));

    await expect(loadDraftPreview({ draftDir })).rejects.toThrow(/alpha.*alpha-draft-cover\.svg.*inside/i);
  });
});
