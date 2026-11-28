import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { normalizeUnitReport } from './adapters.js';
import { childEnvironment, runChild } from './process.js';
import { suiteDescriptors } from './suites.js';

test('standard reporter exposes an unhandled error omitted by green JSON and adapter rejects nonzero exit', async () => {
  const fixtureDir = await mkdtemp(path.join(os.tmpdir(), 'qa-p1-unit-reporters-'));
  try {
    const unit = suiteDescriptors({ root: process.cwd(), outDir: fixtureDir }).find(
      suite => suite.id === 'unit',
    );
    const configPath = path.join(fixtureDir, 'vitest.config.mjs');
    await writeFile(
      path.join(fixtureDir, 'fixture.test.js'),
      `
      test('assertion passes while a rejected promise escapes', async () => {
        process.stdout.write('QA_P1_INTENTIONAL_UNHANDLED_MARKER\\n');
        Promise.reject(new Error('QA_P1_INTENTIONAL_UNHANDLED'));
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(true).toBe(true);
      });
    `,
    );
    await writeFile(
      configPath,
      `
      import { defineConfig } from ${JSON.stringify(path.join(process.cwd(), 'node_modules/vitest/dist/config.js'))};
      export default defineConfig({
        root: ${JSON.stringify(fixtureDir)},
        test: { globals: true, environment: 'node', include: ['fixture.test.js'] },
      });
    `,
    );

    let rawClose;
    const result = await runChild({
      argv: [...unit.argv, `--config=${configPath}`],
      cwd: process.cwd(),
      env: childEnvironment({ PATH: process.env.PATH, HOME: os.tmpdir(), CI: '1', TZ: 'UTC', LANG: 'C' }),
      timeoutMs: 30000,
      onChildClose: close => {
        rawClose = close;
      },
    });
    const output = `${result.stdout}\n${result.stderr}`;
    expect(output).toContain('QA_P1_INTENTIONAL_UNHANDLED_MARKER');
    expect(output).toContain('Vitest caught 1 unhandled error');
    const report = JSON.parse(await readFile(unit.reportPath, 'utf8'));

    expect(result.timedOut).toBe(false);
    expect(rawClose).toEqual({ code: 1, signal: null });
    expect(report.success).toBe(true);
    expect(report.numPassedTests).toBe(1);
    expect(report.numFailedTests).toBe(0);
    expect(output).toContain('QA_P1_INTENTIONAL_UNHANDLED');
    const outcome = normalizeUnitReport({
      id: 'unit',
      exitCode: result.exitCode,
      startedAt: '2026-10-18T00:00:00.000Z',
      finishedAt: '2026-10-18T00:00:01.000Z',
      artifacts: [],
      report,
    });
    expect(outcome.status).toBe('FAIL');
  } finally {
    await rm(fixtureDir, { recursive: true, force: true });
  }
}, 40000);
