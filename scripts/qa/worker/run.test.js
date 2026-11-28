import { expect, test } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runWorker } from './run.js';

const evidence = {
  contactPost: true,
  contactPostHasQaToken: true,
  publicApi: true,
  siteverifyMockHits: 1,
  notificationMockHits: 1,
  privateMessageStored: true,
  publicBucketClean: true,
  harnessClosed: true,
  portClosed: true,
  nativeHttpsOrigin: true,
  browserWorkerRequestsHttps: true,
  browserWorkerOriginMatches: true,
  cspUpgradedWorkerRequests: [],
};
const playwrightReport = {
  suites: [
    { title: 'Worker', specs: [{ title: 'worker contact', tests: [{ results: [{ status: 'passed' }] }] }] },
  ],
};

test('runs Chromium and WebKit sequentially and preserves evidence in the report', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa03-worker-'));
  const outDir = path.join(root, 'run');
  const engines = [];
  try {
    const result = await runWorker({
      outDir,
      runChildImpl: async ({ env }) => {
        engines.push(env.QA_WORKER_BROWSER);
        await import('node:fs/promises').then(({ mkdir, writeFile }) =>
          mkdir(path.dirname(env.QA_WORKER_REPORT_PATH), { recursive: true }).then(() =>
            Promise.all([
              writeFile(env.QA_WORKER_REPORT_PATH, JSON.stringify(playwrightReport)),
              writeFile(env.QA_WORKER_EVIDENCE_PATH, JSON.stringify(evidence)),
            ]),
          ),
        );
        return { exitCode: 0, stdout: '', stderr: '', timedOut: false };
      },
    });

    expect(engines).toEqual(['chromium', 'webkit']);
    expect(result.report.result).toBe('PASS');
    expect(result.report.engines).toHaveLength(2);
    expect(JSON.parse(await readFile(path.join(outDir, 'report.json'), 'utf8')).result).toBe('PASS');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('does not pass when browser Worker origin evidence mismatches', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa03-worker-http-only-'));
  const outDir = path.join(root, 'run');
  try {
    const result = await runWorker({
      outDir,
      runChildImpl: async ({ env }) => {
        const { mkdir, writeFile } = await import('node:fs/promises');
        await mkdir(path.dirname(env.QA_WORKER_REPORT_PATH), { recursive: true });
        await writeFile(env.QA_WORKER_REPORT_PATH, JSON.stringify(playwrightReport));
        await writeFile(
          env.QA_WORKER_EVIDENCE_PATH,
          JSON.stringify({ ...evidence, browserWorkerOriginMatches: false }),
        );
        return { exitCode: 0, stdout: '', stderr: '', timedOut: false };
      },
    });
    expect(result.report.result).toBe('UNVERIFIED');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test.each([
  ['siteverifyMockHits', undefined],
  ['notificationMockHits', undefined],
  ['siteverifyMockHits', 1.5],
  ['notificationMockHits', 1.5],
])('does not pass without integer outbound hit count for %s', async (field, value) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa03-worker-missing-mock-count-'));
  const outDir = path.join(root, 'run');
  const incomplete = { ...evidence };
  if (value === undefined) delete incomplete[field];
  else incomplete[field] = value;
  try {
    const result = await runWorker({
      outDir,
      runChildImpl: async ({ env }) => {
        const { mkdir, writeFile } = await import('node:fs/promises');
        await mkdir(path.dirname(env.QA_WORKER_REPORT_PATH), { recursive: true });
        await writeFile(env.QA_WORKER_REPORT_PATH, JSON.stringify(playwrightReport));
        await writeFile(env.QA_WORKER_EVIDENCE_PATH, JSON.stringify(incomplete));
        return { exitCode: 0, stdout: '', stderr: '', timedOut: false };
      },
    });
    expect(result.report.result).toBe('UNVERIFIED');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rejects a symlink ancestor before resolving a worker output directory', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa03-worker-output-link-'));
  const actual = path.join(root, 'actual');
  const alias = path.join(root, 'alias');
  await import('node:fs/promises').then(({ mkdir, symlink }) =>
    mkdir(actual).then(() => symlink(actual, alias, 'dir')),
  );
  let childStarted = false;
  try {
    const result = await runWorker({
      outDir: path.join(alias, 'run'),
      runChildImpl: async () => {
        childStarted = true;
        return { exitCode: 0, stdout: '', stderr: '', timedOut: false };
      },
    });
    expect(result.report.result).toBe('UNVERIFIED');
    expect(result.report.errors.join('\n')).toMatch(/symlink/i);
    expect(childStarted).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('keeps a failed browser run as FAIL and writes its report', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'qa03-worker-fail-'));
  const outDir = path.join(root, 'run');
  try {
    const result = await runWorker({
      outDir,
      runChildImpl: async ({ env }) => {
        const { mkdir, writeFile } = await import('node:fs/promises');
        await mkdir(path.dirname(env.QA_WORKER_REPORT_PATH), { recursive: true });
        await writeFile(
          env.QA_WORKER_REPORT_PATH,
          JSON.stringify({ suites: [{ specs: [{ tests: [{ results: [{ status: 'failed' }] }] }] }] }),
        );
        await writeFile(env.QA_WORKER_EVIDENCE_PATH, JSON.stringify(evidence));
        return { exitCode: 1, stdout: '', stderr: '', timedOut: false };
      },
    });
    expect(result.report.result).toBe('FAIL');
    expect(result.exitCode).toBe(1);
    expect(await readFile(path.join(outDir, 'report.json'), 'utf8')).toContain('FAIL');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
