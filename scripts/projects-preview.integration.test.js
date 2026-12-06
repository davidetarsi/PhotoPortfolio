import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { loadDraftPreview } from '../custom/software/project-draft-preview.js';
import { createProjectsPreviewServer } from './projects-preview-server.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporaryDirectories = [];

async function makeFixtureRoot() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'projects-preview-isolation-'));
  temporaryDirectories.push(root);
  await mkdir(path.join(root, 'content', 'projects'), { recursive: true });
  await mkdir(path.join(root, 'public'), { recursive: true });
  await mkdir(path.join(root, 'docs', 'drafts'), { recursive: true });
  await cp(
    path.join(repoRoot, 'docs', 'drafts', 'software-projects'),
    path.join(root, 'docs', 'drafts', 'software-projects'),
    { recursive: true },
  );
  await writeFile(path.join(root, 'public', 'preview-sentinel.txt'), 'normal public file');
  return root;
}

async function listFiles(directory) {
  const result = [];
  for (const entry of await readdir(directory)) {
    const fullPath = path.join(directory, entry);
    if ((await stat(fullPath)).isDirectory()) result.push(...(await listFiles(fullPath)));
    else result.push(fullPath);
  }
  return result;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })),
  );
});

describe('projects draft preview isolation', () => {
  // Runs the real project build in a child process: seconds on a busy machine.
  it('keeps draft JSON and covers out of M5 output even while the preview catalog is loaded', async () => {
    const root = await makeFixtureRoot();
    const draftDir = path.join(root, 'docs', 'drafts', 'software-projects');
    const catalog = await loadDraftPreview({ draftDir });
    expect(catalog.projects.map(({ slug }) => slug)).toEqual(['packlog', 'photo-portfolio-template']);

    execFileSync(process.execPath, [path.join(repoRoot, 'scripts', 'build-projects.js')], {
      cwd: root,
      encoding: 'utf8',
    });

    const outputDir = path.join(root, 'public', 'generated', 'software');
    expect(JSON.parse(await readFile(path.join(outputDir, 'projects-index.json'), 'utf8'))).toEqual([]);
    await expect(readFile(path.join(outputDir, 'projects', 'packlog.json'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    await expect(
      readFile(path.join(outputDir, 'projects', 'photo-portfolio-template.json')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(path.join(root, 'public', 'preview-sentinel.txt'), 'utf8')).toBe(
      'normal public file',
    );
    expect(await readFile(path.join(draftDir, 'preview.json'), 'utf8')).toContain('photo-portfolio-template');
    expect([...catalog.resources.keys()]).toContain('/generated/software/projects/packlog.json');
  }, 60_000);

  // A real production Vite build: well past the default 5 s on a busy machine.
  it('does not include draft data, routes, or covers in a real production Vite build', async () => {
    const outputRoot = await makeFixtureRoot();
    const outputDir = path.join(outputRoot, 'build-output');
    const builderScript = path.join(repoRoot, 'scripts', 'build-projects.js');
    const viteCli = path.join(repoRoot, 'node_modules', 'vite', 'bin', 'vite.js');

    execFileSync(process.execPath, [builderScript], { cwd: repoRoot, encoding: 'utf8' });
    execFileSync(process.execPath, [viteCli, 'build', '--outDir', outputDir, '--emptyOutDir'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: 'pipe',
    });

    const outputFiles = await listFiles(outputDir);
    const outputPaths = outputFiles.map(file => path.relative(outputDir, file));
    const textOutputs = await Promise.all(outputFiles.map(file => readFile(file, 'utf8').catch(() => '')));
    const fullOutput = textOutputs.join('\n');
    const index = JSON.parse(
      await readFile(path.join(outputDir, 'generated', 'software', 'projects-index.json'), 'utf8'),
    );

    expect(index).toEqual([]);
    expect(outputPaths).not.toContain('software/packlog.html');
    expect(outputPaths).not.toContain('software/photo-portfolio-template.html');
    expect(outputPaths.some(file => file.includes('draft-cover.svg'))).toBe(false);
    for (const draftMarker of [
      'bozza non pubblicabile',
      'BOZZA LOCALE',
      'COVER DA SOSTITUIRE',
      'https://github.com/davidetarsi/PackLog',
      'https://github.com/davidetarsi/PhotoPortfolioTemplate',
    ]) {
      expect(fullOutput).not.toContain(draftMarker);
    }
  }, 60_000);

  it('exposes projects:preview through npm without invoking the normal prebuild pipeline', () => {
    let error;
    try {
      execFileSync('npm', ['run', 'projects:preview', '--', '--unexpected'], {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (caught) {
      error = caught;
    }

    const output = `${error?.stdout ?? ''}\n${error?.stderr ?? ''}`;
    expect(error?.status).toBe(1);
    expect(output).toContain('non accetta argomenti');
    expect(output).not.toMatch(/Built \d+ projects? in public\/generated\/software/i);
    expect(output).not.toMatch(/EPERM|EACCES|EADDRINUSE/);
  });

  const httpEnabled = process.env.RUN_PROJECTS_PREVIEW_HTTP === '1';
  describe.runIf(httpEnabled)('HTTP preview (explicit opt-in; not a browser visual check)', () => {
    it('binds port 0 to an ephemeral loopback port and closes it', async () => {
      const server = await createProjectsPreviewServer({ root: repoRoot, port: 0 });
      try {
        await server.listen();
        const resolved = server.resolvedUrls.local;
        const base = new URL(Array.isArray(resolved) ? resolved[0] : resolved);
        expect(base.hostname).toBe('127.0.0.1');
        expect(Number(base.port)).toBeGreaterThan(0);
        expect(Number(base.port)).not.toBe(4175);
        expect(Number(base.port)).not.toBe(5173);
        const response = await fetch(new URL('/software', base));
        expect(response.status).toBe(200);
        expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      } finally {
        await server.close();
      }
      expect(server.httpServer.listening).toBe(false);
    });

    it('serves both projects, their covers, noindex headers and unknown-resource 404s', async () => {
      const server = await createProjectsPreviewServer({ root: repoRoot, port: 0 });
      try {
        await server.listen();
        const local = server.resolvedUrls.local;
        const base = new URL(Array.isArray(local) ? local[0] : local).origin;
        const indexResponse = await fetch(`${base}/generated/software/projects-index.json`);
        expect(indexResponse.status).toBe(200);
        expect(indexResponse.headers.get('x-robots-tag')).toBe('noindex, nofollow');
        expect(indexResponse.headers.get('cache-control')).toBe('no-store');
        expect((await indexResponse.json()).map(({ slug }) => slug)).toEqual([
          'packlog',
          'photo-portfolio-template',
        ]);

        const listingPage = await fetch(`${base}/software`);
        expect(listingPage.status).toBe(200);
        expect(listingPage.headers.get('x-robots-tag')).toBe('noindex, nofollow');
        expect(listingPage.headers.get('cache-control')).toBe('no-store');

        for (const slug of ['packlog', 'photo-portfolio-template']) {
          const detail = await fetch(`${base}/generated/software/projects/${slug}.json`);
          expect(detail.status).toBe(200);
          expect((await detail.json()).slug).toBe(slug);
          const page = await fetch(`${base}/software/${slug}`);
          expect(page.status).toBe(200);
          expect(page.headers.get('x-robots-tag')).toBe('noindex, nofollow');
          expect(page.headers.get('cache-control')).toBe('no-store');
          const pageHtml = await page.text();
          expect(pageHtml).toContain(`data-project-slug="${slug}"`);
          expect(pageHtml).toContain('Bozza locale — contenuti e cover da approvare.');
        }

        const cover = await fetch(`${base}/projects/packlog/packlog-draft-cover.svg`);
        expect(cover.status).toBe(200);
        expect(cover.headers.get('content-type')).toContain('image/svg+xml');
        expect(await cover.text()).toContain('BOZZA LOCALE');
        const missing = await fetch(`${base}/generated/software/projects/unknown.json`);
        expect(missing.status).toBe(404);
        expect(missing.headers.get('content-type')).toContain('application/json');
      } finally {
        await server.close();
      }
    });
  });
});
