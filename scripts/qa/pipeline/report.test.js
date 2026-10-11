import { expect, test } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { writeReport } from './report.js';

test('writes escaped Markdown, manifest and SHA even when suites are missing', async () => {
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'qa-report-'));
  const manifest = { runId: 'run', sha: 'a'.repeat(40), profile: 'core', startedAt: 'start', finishedAt: null, status: 'UNVERIFIED', requiredSuites: ['unit'], suites: [], gates: ['<script>alert(1)</script>'], versions: {}, interrupted: false };
  try {
    const files = await writeReport({ manifest, outDir });
    const text = await readFile(files.reportPath, 'utf8');
    expect(text).toContain('UNVERIFIED');
    expect(text).toContain('Suite mancante');
    expect(text).not.toContain('<script>');
    expect(text).toContain('SHA-256 manifest:');
  } finally { await rm(outDir, { recursive: true, force: true }); }
});
