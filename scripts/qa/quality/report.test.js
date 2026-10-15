import { expect, test } from 'vitest';
import { chmod, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { writeQualityReport } from './report.js';

const quality = overrides => ({ schemaVersion: 1, runId: 'run', sha: 'a'.repeat(40), environment: {}, coreStatus: 'PASS', coverageStatus: 'UNVERIFIED', cells: [{ checkId: 'check', area: 'functional', route: '/', flowId: 'home', state: 'normal', engine: 'chromium', required: true, manual: false, status: 'UNVERIFIED', reason: 'missing', evidencePaths: [], metrics: null }], findings: [], comparability: { status: 'UNVERIFIED', reason: 'No prior run', changes: [] }, ...overrides });

test('writes private JSON and escaped Markdown atomically', async () => {
  const outDir = await mkdtemp(path.join('/private/tmp', 'quality-report-'));
  try {
    const files = await writeQualityReport({ quality: quality({ findings: [{ checkId: 'check', severity: 'low', kind: 'signal', summary: '<script>| bad\nline', suggestion: '[x](javascript:1)', evidencePaths: [] }] }), outDir });
    expect(path.basename(files.qualityPath)).toBe('quality.json');
    expect(path.basename(files.qualityReportPath)).toBe('quality.md');
    expect(JSON.parse(await readFile(files.qualityPath, 'utf8')).coverageStatus).toBe('UNVERIFIED');
    const markdown = await readFile(files.qualityReportPath, 'utf8');
    expect(markdown).not.toContain('<script>');
    expect(markdown).not.toContain('[x](javascript:1)');
    expect(markdown).not.toContain('| bad\nline');
    expect((await stat(files.qualityPath)).mode & 0o777).toBe(0o600);
    expect((await stat(files.qualityReportPath)).mode & 0o777).toBe(0o600);
  } finally { await rm(outDir, { recursive: true, force: true }); }
});

test('rejects traversal and symlink or missing evidence before publishing', async () => {
  const outDir = await mkdtemp(path.join('/private/tmp', 'quality-evidence-'));
  const outside = await mkdtemp(path.join('/private/tmp', 'quality-outside-'));
  try {
    await writeFile(path.join(outside, 'private.txt'), 'private');
    await symlink(path.join(outside, 'private.txt'), path.join(outDir, 'linked.txt'));
    for (const evidencePath of ['../private.txt', 'linked.txt', 'missing.txt']) {
      await expect(writeQualityReport({ quality: quality({ cells: [{ ...quality().cells[0], evidencePaths: [evidencePath] }] }), outDir })).rejects.toThrow();
      await expect(readFile(path.join(outDir, 'quality.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
    }
  } finally { await rm(outDir, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});

test('rejects a symlinked output directory and symlinked ancestors before writing', async () => {
  const root = await mkdtemp(path.join('/private/tmp', 'quality-output-root-'));
  const actual = await mkdtemp(path.join('/private/tmp', 'quality-output-actual-'));
  try {
    const linkedDir = path.join(root, 'linked');
    await symlink(actual, linkedDir, 'dir');
    await expect(writeQualityReport({ quality: quality(), outDir: linkedDir })).rejects.toThrow(/symlink|canonical/i);
    const linkedAncestor = path.join(root, 'linked-parent');
    await symlink(actual, linkedAncestor, 'dir');
    await expect(writeQualityReport({ quality: quality(), outDir: path.join(linkedAncestor, 'child') })).rejects.toThrow(/symlink|canonical/i);
    await expect(readFile(path.join(actual, 'quality.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await rm(root, { recursive: true, force: true }); await rm(actual, { recursive: true, force: true }); }
});

test('rejects a non-private output directory before writing', async () => {
  const outDir = await mkdtemp(path.join('/private/tmp', 'quality-public-output-'));
  try {
    await chmod(outDir, 0o755);
    await expect(writeQualityReport({ quality: quality(), outDir })).rejects.toThrow(/private/i);
    await expect(readFile(path.join(outDir, 'quality.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await chmod(outDir, 0o700); await rm(outDir, { recursive: true, force: true }); }
});

test('rejects malformed cells and findings before publishing', async () => {
  const outDir = await mkdtemp(path.join('/private/tmp', 'quality-malformed-'));
  try {
    for (const malformed of [
      quality({ cells: [null] }),
      quality({ findings: [{ checkId: 'check', severity: 'urgent', kind: 'unknown', summary: null, suggestion: {}, evidencePaths: [] }] }),
    ]) {
      await expect(writeQualityReport({ quality: malformed, outDir })).rejects.toThrow(/malformed/i);
      await expect(readFile(path.join(outDir, 'quality.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
    }
  } finally { await rm(outDir, { recursive: true, force: true }); }
});
