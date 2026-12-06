import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories = [];

async function makeFixtureRoot() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'build-projects-assets-'));
  temporaryDirectories.push(root);
  const projectDir = path.join(root, 'content', 'projects');
  const assetDir = path.join(root, 'public', 'projects', 'alpha');
  await mkdir(projectDir, { recursive: true });
  await mkdir(assetDir, { recursive: true });
  await writeFile(path.join(assetDir, 'cover.webp'), 'cover');
  await writeFile(path.join(assetDir, 'screen.webp'), 'screen');
  return { root, projectDir, assetDir };
}

function markdown(bodyImage = '/projects/alpha/screen.webp') {
  return `---\ntitle: Alpha\nslug: alpha\nsummary: A real project description.\nstatus: active\nfeatured: false\norder: 1\ncover: /projects/alpha/cover.webp\ntechnologies:\n  - JavaScript\n---\n\n![Project screen](${bodyImage})\n`;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })),
  );
});

describe('build-projects CLI asset guard', () => {
  it('does not replace existing generated artifacts when a referenced asset is missing', async () => {
    const { root, projectDir, assetDir } = await makeFixtureRoot();
    const scriptPath = path.resolve('scripts/build-projects.js');
    const sourcePath = path.join(projectDir, 'alpha.md');
    await writeFile(sourcePath, markdown(), 'utf8');

    execFileSync(process.execPath, [scriptPath], { cwd: root, encoding: 'utf8' });
    const indexPath = path.join(root, 'public', 'generated', 'software', 'projects-index.json');
    const priorIndex = await readFile(indexPath, 'utf8');

    await rm(path.join(assetDir, 'screen.webp'));
    let error;
    try {
      execFileSync(process.execPath, [scriptPath], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
    } catch (caught) {
      error = caught;
    }

    expect(error?.status).toBe(1);
    expect(String(error?.stderr)).toMatch(/alpha.*\/projects\/alpha\/screen\.webp/i);
    expect(await readFile(indexPath, 'utf8')).toBe(priorIndex);
  });
});
