import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { assertProjectAssets } from './project-assets.js';

const temporaryDirectories = [];

async function makePublicDirectory() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'software-project-assets-'));
  temporaryDirectories.push(root);
  const publicDir = path.join(root, 'public');
  const projectDir = path.join(publicDir, 'projects', 'alpha');
  await mkdir(projectDir, { recursive: true });
  await writeFile(path.join(projectDir, 'cover.webp'), 'cover');
  await writeFile(path.join(projectDir, 'screen.webp'), 'screen');
  return { root, publicDir, projectDir };
}

function project(overrides = {}) {
  return {
    slug: 'alpha',
    cover: '/projects/alpha/cover.webp',
    bodyHtml: '<p>Case study</p><img src="/projects/alpha/screen.webp" alt="Schermata del progetto">',
    ...overrides,
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })),
  );
});

describe('assertProjectAssets', () => {
  it('accepts an existing cover and body image under public', async () => {
    const { publicDir } = await makePublicDirectory();

    await expect(assertProjectAssets([project()], publicDir)).resolves.toBeUndefined();
  });

  it('reports a missing cover with the project slug and path', async () => {
    const { publicDir } = await makePublicDirectory();

    await expect(
      assertProjectAssets([project({ cover: '/projects/alpha/missing.webp' })], publicDir),
    ).rejects.toThrow(/alpha.*\/projects\/alpha\/missing\.webp/i);
  });

  it('reports a missing body image with the project slug and path', async () => {
    const { publicDir } = await makePublicDirectory();

    await expect(
      assertProjectAssets(
        [project({ bodyHtml: '<img src="/projects/alpha/missing.webp" alt="Schermata">' })],
        publicDir,
      ),
    ).rejects.toThrow(/alpha.*\/projects\/alpha\/missing\.webp/i);
  });

  it.each([
    '/projects/alpha/../outside.webp',
    '/projects/alpha/%2e%2e/outside.webp',
    '/projects/alpha%5c..%5coutside.webp',
    '/projects/alpha/cover.webp?download=1',
  ])('rejects an unsafe local path: %s', async assetPath => {
    const { publicDir } = await makePublicDirectory();

    await expect(assertProjectAssets([project({ cover: assetPath })], publicDir)).rejects.toThrow(
      /alpha.*unsafe.*path/i,
    );
  });

  it('rejects symlinks whose real target escapes public', async () => {
    const { root, publicDir, projectDir } = await makePublicDirectory();
    const externalFile = path.join(root, 'outside.webp');
    await writeFile(externalFile, 'outside');
    await symlink(externalFile, path.join(projectDir, 'external.webp'));

    await expect(
      assertProjectAssets([project({ cover: '/projects/alpha/external.webp' })], publicDir),
    ).rejects.toThrow(/alpha.*outside public/i);
  });
});
