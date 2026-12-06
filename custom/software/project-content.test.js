import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compileMarkdown, loadProjects, toProjectIndex, writeProjectArtifacts } from './project-content.js';

const tempDirs = [];
const globalFlags = [];

async function makeContentDir() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'software-content-'));
  tempDirs.push(root);
  return root;
}

function markdown(slug, overrides = {}, body = '## Risultato\n\nIl progetto funziona.') {
  const meta = {
    title: slug,
    slug,
    summary: `Descrizione di ${slug}.`,
    status: 'active',
    featured: false,
    order: 1,
    cover: `/projects/${slug}/cover.webp`,
    technologies: ['Flutter'],
    ...overrides,
  };
  return `---\n${Object.entries(meta)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n')}\n---\n\n${body}\n`;
}

async function putProject(directory, slug, content = markdown(slug), filename = `${slug}.md`) {
  await writeFile(path.join(directory, filename), content, 'utf8');
}

afterEach(async () => {
  for (const flag of globalFlags.splice(0)) delete globalThis[flag];
  await Promise.all(tempDirs.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
});

describe('loadProjects', () => {
  it('returns an empty collection when no Markdown files exist', async () => {
    expect(await loadProjects(await makeContentDir())).toEqual([]);
  });

  it('sorts by order and then ASCII slug and omits body HTML from the index', async () => {
    const directory = await makeContentDir();
    await putProject(directory, 'zeta', markdown('zeta', { order: 1 }));
    await putProject(directory, 'alpha', markdown('alpha', { order: 1 }));
    await putProject(directory, 'first', markdown('first', { order: 0 }));

    const projects = await loadProjects(directory);
    expect(projects.map(({ slug }) => slug)).toEqual(['first', 'alpha', 'zeta']);
    expect(projects[0].bodyHtml).toContain('<h2>Risultato</h2>');
    expect(toProjectIndex(projects)).toEqual(projects.map(({ bodyHtml, ...meta }) => meta));
  });

  it('preserves YAML types, quoted dates, multiline summaries, and the Markdown body', async () => {
    const directory = await makeContentDir();
    await putProject(
      directory,
      'yaml-contract',
      [
        '---',
        'title: YAML contract',
        'slug: yaml-contract',
        'summary: |',
        '  Descrizione multilinea',
        '  ancora valida.',
        'status: active',
        'featured: false',
        'order: 3',
        'cover: /projects/yaml-contract/cover.webp',
        'technologies:',
        '  - Flutter',
        '  - YAML',
        "startedAt: '2026-10-10'",
        '---',
        '',
        '## Corpo invariato',
        '',
        'Testo del progetto.',
      ].join('\n'),
    );

    const [project] = await loadProjects(directory);
    expect(project).toMatchObject({
      title: 'YAML contract',
      summary: 'Descrizione multilinea\nancora valida.',
      featured: false,
      order: 3,
      technologies: ['Flutter', 'YAML'],
      startedAt: '2026-10-10',
    });
    expect(project.bodyHtml).toBe('<h2>Corpo invariato</h2>\n<p>Testo del progetto.</p>\n');
  });

  it('rejects duplicate front matter slugs with source file diagnostics', async () => {
    const directory = await makeContentDir();
    await putProject(directory, 'packlog');
    await putProject(directory, 'other', markdown('packlog'), 'other.md');
    await expect(loadProjects(directory)).rejects.toThrow(/(?:other|packlog)\.md: slug duplicates/i);
  });

  it('reports malformed YAML with the source filename', async () => {
    const directory = await makeContentDir();
    await putProject(directory, 'packlog', '---\ntitle: [broken\n---\nbody');
    await expect(loadProjects(directory)).rejects.toThrow(/packlog\.md.*front matter/i);
  });

  it.each(['js', 'javascript'])('rejects %s front matter without evaluating it', async language => {
    const directory = await makeContentDir();
    const flag = `__projectMatterExecuted_${language}`;
    globalFlags.push(flag);
    delete globalThis[flag];

    try {
      await putProject(directory, 'packlog', `---${language}\n(globalThis.${flag} = true, {})\n---\nbody`);
      await expect(loadProjects(directory)).rejects.toThrow(
        /packlog\.md.*JavaScript front matter is not supported/i,
      );
      expect(globalThis[flag]).toBeUndefined();
    } finally {
      delete globalThis[flag];
    }
  });

  it('preserves JSON front matter metadata and Markdown body', async () => {
    const directory = await makeContentDir();
    await putProject(
      directory,
      'json-contract',
      [
        '---json',
        JSON.stringify({
          title: 'JSON contract',
          slug: 'json-contract',
          summary: 'Descrizione JSON.',
          status: 'active',
          featured: true,
          order: 2,
          cover: '/projects/json-contract/cover.webp',
          technologies: ['Flutter', 'JSON'],
          startedAt: '2026-10-10',
        }),
        '---',
        '',
        '## Corpo JSON',
        '',
        'Contenuto invariato.',
      ].join('\n'),
    );

    const [project] = await loadProjects(directory);
    expect(project).toMatchObject({
      title: 'JSON contract',
      featured: true,
      technologies: ['Flutter', 'JSON'],
      startedAt: '2026-10-10',
    });
    expect(project.bodyHtml).toBe('<h2>Corpo JSON</h2>\n<p>Contenuto invariato.</p>\n');
  });

  it('rejects executable YAML tags with the source filename', async () => {
    const directory = await makeContentDir();
    await putProject(
      directory,
      'packlog',
      [
        '---',
        'title: !!js/function >',
        '  function () { return 1 }',
        'slug: packlog',
        'summary: Descrizione.',
        'status: active',
        'featured: false',
        'order: 1',
        'cover: /projects/packlog/cover.webp',
        'technologies: [Flutter]',
        '---',
        'body',
      ].join('\n'),
    );

    await expect(loadProjects(directory)).rejects.toThrow(/packlog\.md.*front matter/i);
  });

  it('rejects an empty Markdown body with a body diagnostic', async () => {
    const directory = await makeContentDir();
    await putProject(directory, 'packlog', markdown('packlog', {}, '  \n\n'));
    await expect(loadProjects(directory)).rejects.toThrow(/packlog\.md.*body/i);
  });

  it('loads only regular Markdown files directly inside the content directory', async () => {
    const directory = await makeContentDir();
    await putProject(directory, 'packlog');
    await mkdir(path.join(directory, 'nested'));
    await putProject(path.join(directory, 'nested'), 'nested');
    await writeFile(path.join(directory, 'notes.txt'), 'ignored');
    expect((await loadProjects(directory)).map(({ slug }) => slug)).toEqual(['packlog']);
  });
});

describe('compileMarkdown', () => {
  it('renders headings while removing script and event-handler markup', () => {
    const html = compileMarkdown(
      '## Risultato\n\n<img src="/ok.png" alt="ok" onerror="alert(1)">\n\n<script>alert(1)</script>',
    );
    expect(html).toContain('<h2>Risultato</h2>');
    expect(html).not.toMatch(/<script|onerror/i);
  });

  it('removes javascript links', () => {
    expect(compileMarkdown('[click](javascript:alert(1))')).not.toContain('javascript:');
  });

  it('removes remote and alt-less body images', () => {
    const html = compileMarkdown('![remote](https://example.com/image.png)\n\n![](/local/image.png)');
    expect(html).not.toContain('example.com');
    expect(html).not.toContain('<img');
  });

  it('escapes Unicode and quotes safely for later JSON serialization', async () => {
    const directory = await makeContentDir();
    await putProject(
      directory,
      'packlog',
      markdown(
        'packlog',
        {
          title: 'È pronto — “PackLog”',
          summary: 'L’utente dice: «va bene» e usa emoji 📦.',
        },
        'Descrizione con “virgolette”, apostrofo e accento è.',
      ),
    );
    const [project] = await loadProjects(directory);
    const serialized = JSON.parse(JSON.stringify(project));
    expect(serialized.title).toBe('È pronto — “PackLog”');
    expect(serialized.summary).toBe('L’utente dice: «va bene» e usa emoji 📦.');
    expect(serialized.bodyHtml).toContain('virgolette');
  });
});

describe('writeProjectArtifacts', () => {
  it('writes an empty index for an empty project collection', async () => {
    const parent = await makeContentDir();
    const outputDir = path.join(parent, 'public', 'generated', 'software');
    await writeProjectArtifacts([], outputDir);
    expect(await readFile(path.join(outputDir, 'projects-index.json'), 'utf8')).toBe('[]\n');
  });

  it('writes an index and a sanitized detail for each project', async () => {
    const parent = await makeContentDir();
    const contentDir = path.join(parent, 'content');
    const outputDir = path.join(parent, 'public', 'generated', 'software');
    await mkdir(contentDir);
    await putProject(
      contentDir,
      'packlog',
      markdown('packlog', {}, '<script>alert(1)</script>\n\n## Sicuro'),
    );
    const projects = await loadProjects(contentDir);
    await writeProjectArtifacts(projects, outputDir);

    const index = JSON.parse(await readFile(path.join(outputDir, 'projects-index.json'), 'utf8'));
    const detail = JSON.parse(await readFile(path.join(outputDir, 'projects', 'packlog.json'), 'utf8'));
    expect(index).toHaveLength(1);
    expect(index[0]).not.toHaveProperty('bodyHtml');
    expect(detail.slug).toBe('packlog');
    expect(detail.bodyHtml).toContain('<h2>Sicuro</h2>');
    expect(detail.bodyHtml).not.toMatch(/<script|alert\(1\)/i);
  });

  it('removes detail files for projects removed from the next valid build', async () => {
    const parent = await makeContentDir();
    const contentDir = path.join(parent, 'content');
    const outputDir = path.join(parent, 'public', 'generated', 'software');
    await mkdir(contentDir);
    await putProject(contentDir, 'packlog');
    await writeProjectArtifacts(await loadProjects(contentDir), outputDir);
    await rm(path.join(contentDir, 'packlog.md'));
    await writeProjectArtifacts(await loadProjects(contentDir), outputDir);

    await expect(stat(path.join(outputDir, 'projects', 'packlog.json'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    expect(await readFile(path.join(outputDir, 'projects-index.json'), 'utf8')).toBe('[]\n');
  });

  it('preserves the last valid output when a source project fails validation', async () => {
    const parent = await makeContentDir();
    const contentDir = path.join(parent, 'content');
    const outputDir = path.join(parent, 'public', 'generated', 'software');
    await mkdir(contentDir);
    await putProject(contentDir, 'packlog');
    await writeProjectArtifacts(await loadProjects(contentDir), outputDir);
    const previousIndex = await readFile(path.join(outputDir, 'projects-index.json'), 'utf8');
    const previousDetail = await readFile(path.join(outputDir, 'projects', 'packlog.json'), 'utf8');
    await putProject(contentDir, 'packlog', markdown('packlog', { productUrl: 'javascript:alert(1)' }));

    await expect(loadProjects(contentDir)).rejects.toThrow(/packlog\.md.*productUrl/);
    expect(await readFile(path.join(outputDir, 'projects-index.json'), 'utf8')).toBe(previousIndex);
    expect(await readFile(path.join(outputDir, 'projects', 'packlog.json'), 'utf8')).toBe(previousDetail);
  });
});

describe('project content build CLI', () => {
  // Runs the real build script twice in a child process: seconds on a busy machine.
  it('builds a valid fixture and fails an invalid fixture without replacing prior output', async () => {
    const fixtureRoot = await makeContentDir();
    const contentDir = path.join(fixtureRoot, 'content', 'projects');
    const outputDir = path.join(fixtureRoot, 'public', 'generated', 'software');
    const scriptPath = path.resolve('scripts/build-projects.js');
    await mkdir(contentDir, { recursive: true });
    await mkdir(path.join(fixtureRoot, 'public', 'projects', 'packlog'), { recursive: true });
    await writeFile(path.join(fixtureRoot, 'public', 'projects', 'packlog', 'cover.webp'), 'cover');
    await putProject(contentDir, 'packlog');

    expect(execFileSync(process.execPath, [scriptPath], { cwd: fixtureRoot, encoding: 'utf8' })).toMatch(
      /1 project/i,
    );
    const previousIndex = await readFile(path.join(outputDir, 'projects-index.json'), 'utf8');
    await putProject(contentDir, 'packlog', markdown('packlog', { repositoryUrl: 'javascript:alert(1)' }));
    let error;
    try {
      execFileSync(process.execPath, [scriptPath], { cwd: fixtureRoot, encoding: 'utf8', stdio: 'pipe' });
    } catch (caught) {
      error = caught;
    }

    expect(error?.status).toBe(1);
    expect(String(error?.stderr)).toMatch(/packlog\.md.*repositoryUrl/);
    expect(await readFile(path.join(outputDir, 'projects-index.json'), 'utf8')).toBe(previousIndex);
  }, 60_000);
});
