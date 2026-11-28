import { expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { writeReport } from './report.js';

async function createTempDir(prefix) {
  return mkdtemp(path.join(await realpath(os.tmpdir()), prefix));
}

test('writes escaped Markdown, manifest and SHA even when suites are missing', async () => {
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'qa-report-'));
  const manifest = {
    runId: 'run',
    sha: 'a'.repeat(40),
    profile: 'core',
    startedAt: 'start',
    finishedAt: null,
    status: 'UNVERIFIED',
    requiredSuites: ['unit', 'build'],
    suites: [
      {
        id: 'unit',
        status: 'PASS',
        artifacts: ['unit.json'],
        reason: '![x](https://evil) [click](javascript:alert(1))',
      },
    ],
    gates: ['<script>alert(1)</script>'],
    versions: {},
    interrupted: false,
  };
  try {
    await writeFile(path.join(outDir, 'unit.json'), '{}');
    const files = await writeReport({ manifest, outDir });
    const text = await readFile(files.reportPath, 'utf8');
    expect(text).toContain('UNVERIFIED');
    expect(text).toContain('Suite mancante');
    expect(text).not.toContain('<script>');
    expect(text).not.toContain('![x](');
    expect(text).toContain('unit.json');
    expect(text).toContain('SHA-256 manifest:');
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

test('report write replaces a symlink atomically without changing its target', async () => {
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'qa-report-link-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'qa-sentinel-'));
  const sentinel = path.join(outside, 'private.txt');
  const manifest = {
    runId: 'run',
    sha: 'a'.repeat(40),
    profile: 'core',
    startedAt: 'start',
    finishedAt: 'end',
    status: 'PASS',
    requiredSuites: [],
    suites: [],
    gates: [],
    versions: {},
    interrupted: false,
  };
  try {
    await writeFile(sentinel, 'keep');
    await symlink(sentinel, path.join(outDir, 'report.md'));
    await writeReport({ manifest, outDir });
    expect(await readFile(sentinel, 'utf8')).toBe('keep');
    expect((await lstat(path.join(outDir, 'report.md'))).isSymbolicLink()).toBe(false);
  } finally {
    await rm(outDir, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('manifest refuses artifacts that are symlinks outside the run', async () => {
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'qa-report-artifact-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'qa-report-artifact-outside-'));
  const sentinel = path.join(outside, 'private.json');
  const manifest = {
    runId: 'run',
    sha: 'a'.repeat(40),
    profile: 'core',
    startedAt: 'start',
    finishedAt: 'end',
    status: 'PASS',
    requiredSuites: [],
    suites: [{ id: 'unit', status: 'PASS', artifacts: ['unit.json'] }],
    gates: [],
    versions: {},
    interrupted: false,
  };
  try {
    await writeFile(sentinel, 'keep');
    await symlink(sentinel, path.join(outDir, 'unit.json'));
    await expect(writeReport({ manifest, outDir })).rejects.toThrow(/regular in-run file/i);
    expect(await readFile(sentinel, 'utf8')).toBe('keep');
  } finally {
    await rm(outDir, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('report publication failure does not publish a PASS manifest', async () => {
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'qa-report-write-fail-'));
  const manifest = {
    runId: 'run',
    sha: 'a'.repeat(40),
    profile: 'core',
    startedAt: 'start',
    finishedAt: 'end',
    status: 'PASS',
    requiredSuites: [],
    suites: [],
    gates: [],
    versions: {},
    interrupted: false,
  };
  try {
    await mkdir(path.join(outDir, 'report.md'));
    await expect(writeReport({ manifest, outDir })).rejects.toThrow();
    await expect(readFile(path.join(outDir, 'manifest.json'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

test('optional quality report links its supplement without changing QA01 manifest or core hash', async () => {
  const outDir = await createTempDir('qa-report-quality-');
  const manifest = {
    runId: 'run',
    sha: 'a'.repeat(40),
    profile: 'core',
    startedAt: 'start',
    finishedAt: 'end',
    status: 'PASS',
    requiredSuites: [],
    suites: [],
    gates: [],
    versions: {},
    interrupted: false,
  };
  const qualityInput = {
    catalog: {
      schemaVersion: 1,
      checks: [
        {
          id: 'home',
          area: 'functional',
          route: '/',
          flowId: 'home',
          state: 'normal',
          engines: ['chromium'],
          sourceSuite: 'browser-chromium',
          sourceCase: 'baseline@390x844',
          required: true,
          manual: false,
        },
      ],
    },
    observations: [],
    environment: {
      os: 'linux',
      arch: 'x64',
      node: 'v22',
      engineVersions: { chromium: '1' },
      viewportPolicy: 'fixed',
      fontPolicy: 'local',
      fixtureDigest: 'fixture',
      buildMode: 'preview',
      cachePolicy: 'cold',
      toolVersions: { vitest: '1' },
      catalogDigest: 'catalog',
    },
  };
  try {
    const files = await writeReport({ manifest, outDir, qualityInput });
    expect(JSON.parse(await readFile(files.manifestPath, 'utf8'))).toEqual(manifest);
    const core = await readFile(files.reportPath, 'utf8');
    expect(core).toContain('coreStatus): **PASS**');
    expect(core).toContain('[Report qualità](./quality.md)');
    const quality = JSON.parse(await readFile(files.qualityPath, 'utf8'));
    expect(quality.coreStatus).toBe('PASS');
    expect(quality.coverageStatus).toBe('UNVERIFIED');
    expect(quality.cells[0].checkId).toBe('home');
    expect(core).toContain(
      createHash('sha256')
        .update(`${JSON.stringify(manifest, null, 2)}\n`)
        .digest('hex'),
    );
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

test('quality supplement failure leaves core manifest and report recoverable with incomplete diagnostic', async () => {
  const outDir = await createTempDir('qa-report-quality-fail-');
  const manifest = {
    runId: 'run',
    sha: 'a'.repeat(40),
    profile: 'core',
    startedAt: 'start',
    finishedAt: 'end',
    status: 'PASS',
    requiredSuites: [],
    suites: [],
    gates: [],
    versions: {},
    interrupted: false,
  };
  const qualityInput = {
    catalog: {
      schemaVersion: 1,
      checks: [
        {
          id: 'home',
          area: 'functional',
          route: '/',
          flowId: 'home',
          state: 'normal',
          engines: ['chromium'],
          sourceSuite: 'browser-chromium',
          sourceCase: 'baseline@390x844',
          required: true,
          manual: false,
        },
      ],
    },
    observations: [],
    environment: {
      os: 'linux',
      arch: 'x64',
      node: 'v22',
      engineVersions: { chromium: '1' },
      viewportPolicy: 'fixed',
      fontPolicy: 'local',
      fixtureDigest: 'fixture',
      buildMode: 'preview',
      cachePolicy: 'cold',
      toolVersions: { vitest: '1' },
      catalogDigest: 'catalog',
    },
  };
  try {
    await mkdir(path.join(outDir, 'quality.json'));
    const result = await writeReport({ manifest, outDir, qualityInput });
    expect(JSON.parse(await readFile(result.manifestPath, 'utf8'))).toEqual(manifest);
    const core = await readFile(result.reportPath, 'utf8');
    expect(core).toContain('coreStatus): **PASS**');
    expect(core).toContain('Copertura supplementare: incompleta');
    expect(result.qualityError).toMatch(/EISDIR|directory/i);
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

test('invalid raw catalog produces an incomplete diagnostic and no fabricated matrix', async () => {
  const outDir = await createTempDir('qa-report-quality-invalid-');
  const manifest = {
    runId: 'run',
    sha: 'a'.repeat(40),
    profile: 'core',
    startedAt: 'start',
    finishedAt: 'end',
    status: 'PASS',
    requiredSuites: [],
    suites: [],
    gates: [],
    versions: {},
    interrupted: false,
  };
  try {
    const result = await writeReport({
      manifest,
      outDir,
      qualityInput: { catalog: null, observations: [], environment: {} },
    });
    expect(JSON.parse(await readFile(result.manifestPath, 'utf8'))).toEqual(manifest);
    expect(await readFile(result.reportPath, 'utf8')).toContain('Copertura supplementare: incompleta');
    expect(result.qualityError).toBe('VALIDATION');
    await expect(readFile(path.join(outDir, 'quality.json'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});
