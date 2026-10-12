import { expect, test } from 'vitest';
import { assertOutputDirectory, collectSuiteArtifacts, runPipeline, suiteAdapter } from './run.js';
import { createManifest, recordSuite } from './manifest.js';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('rejects output outside the authorized root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'qa-out-'));
  try { await expect(assertOutputDirectory(root, outside)).rejects.toThrow(/outside|within/i); }
  finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});

test('rejects symlink components in output path', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const target = await mkdtemp(path.join(os.tmpdir(), 'qa-target-'));
  try {
    const link = path.join(root, 'linked');
    await symlink(await realpath(target), link, 'dir');
    await expect(assertOutputDirectory(root, path.join(link, 'run'))).rejects.toThrow(/symlink/i);
  } finally { await rm(root, { recursive: true, force: true }); await rm(target, { recursive: true, force: true }); }
});

test('runPipeline does not spawn or write anywhere when output escapes root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'qa-parent-'));
  const target = path.join(outside, 'must-not-exist');
  let spawned = false;
  try {
    const result = await runPipeline({ request: { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' }, root, outDir: target, spawnImpl: () => { spawned = true; throw new Error('must not run'); } });
    expect(result.status).toBe('UNVERIFIED');
    expect(spawned).toBe(false);
    await expect(readFile(path.join(target, 'manifest.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});

test('runPipeline refuses an existing output containing stale PASS reports before spawn', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const outDir = path.join(root, 'old-run');
  await mkdir(outDir);
  const stale = path.join(outDir, 'manifest.json');
  await writeFile(stale, '{"status":"PASS"}');
  let spawned = false;
  try {
    const result = await runPipeline({ request: { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' }, root, outDir, spawnImpl: () => { spawned = true; throw new Error('must not run'); } });
    expect(result.status).toBe('UNVERIFIED');
    expect(spawned).toBe(false);
    expect(await readFile(stale, 'utf8')).toBe('{"status":"PASS"}');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('suite artifacts are actual relative paths inside the run directory', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-'));
  const reportDir = path.join(root, 'browser-webkit');
  await mkdir(path.join(reportDir, 'screenshots'), { recursive: true });
  await writeFile(path.join(reportDir, 'report.json'), '{}');
  await writeFile(path.join(reportDir, 'screenshots', 'page.png'), 'png');
  try {
    expect(await collectSuiteArtifacts({ reportPath: path.join(reportDir, 'report.json') }, root)).toEqual([
      'browser-webkit/report.json', 'browser-webkit/screenshots/page.png',
    ]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('suite artifact collection excludes Wrangler logs and TLS key material', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa-root-sensitive-artifacts-'));
  const reportDir = path.join(root, 'worker');
  await mkdir(path.join(reportDir, '.wrangler', 'logs'), { recursive: true });
  await writeFile(path.join(reportDir, 'report.json'), '{}');
  await writeFile(path.join(reportDir, '.wrangler', 'logs', 'wrangler.log'), 'synthetic path');
  await writeFile(path.join(reportDir, 'certificate.pem'), 'synthetic certificate');
  await writeFile(path.join(reportDir, 'private.key'), 'synthetic key');
  try {
    expect(await collectSuiteArtifacts({ reportPath: path.join(reportDir, 'report.json') }, root))
      .toEqual(['worker/report.json']);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('build suite adapter emits a strict SuiteOutcome accepted by the manifest', () => {
  const startedAt = '2026-10-11T00:00:00.000Z';
  const outcome = suiteAdapter({ id: 'build' }, { exitCode: 0, timedOut: false, stderr: '' }, { startedAt, finishedAt: startedAt }, null);
  const manifest = createManifest({ request: { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' }, versions: {}, startedAt });
  expect(recordSuite(manifest, outcome).suites).toHaveLength(1);
});

test('two pipelines competing for one output path have a single exclusive owner', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-race-')));
  const outDir = path.join(root, 'nested', 'runs', 'shared');
  const sentinel = path.join(root, 'sentinel.txt');
  await writeFile(sentinel, 'keep');
  let spawnCalls = 0;
  const spawnImpl = () => { spawnCalls += 1; throw new Error('synthetic spawn failure'); };
  const request = runId => ({ schemaVersion: 1, runId, sha: 'a'.repeat(40), profile: 'core' });
  try {
    const results = await Promise.all([
      runPipeline({ request: request('00000000-0000-4000-8000-000000000001'), root, outDir, spawnImpl }),
      runPipeline({ request: request('00000000-0000-4000-8000-000000000002'), root, outDir, spawnImpl }),
    ]);
    expect(spawnCalls).toBe(6);
    const manifest = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8'));
    expect(results.filter(result => result.runId === manifest.runId)).toHaveLength(1);
    expect(['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002']).toContain(manifest.runId);
    expect(await readFile(sentinel, 'utf8')).toBe('keep');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('report publication failure cannot leave a final PASS manifest', async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-root-report-fail-')));
  const outDir = path.join(root, 'run');
  let createdReportDirectory = false;
  const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000003', sha: 'a'.repeat(40), profile: 'core' };
  try {
    const result = await runPipeline({ request, root, outDir, spawnImpl: (...args) => {
      if (!createdReportDirectory) { createdReportDirectory = true; mkdirSync(path.join(outDir, 'report.md')); }
      throw new Error('synthetic child failure');
    } });
    expect(result.status).toBe('UNVERIFIED');
    await expect(readFile(path.join(outDir, 'manifest.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await rm(root, { recursive: true, force: true }); }
});
