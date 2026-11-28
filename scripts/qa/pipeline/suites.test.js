import { expect, test } from 'vitest';
import { launchOptions } from '../browser-launch.js';
import { childEnvironment } from './process.js';
import { suiteDescriptors } from './suites.js';

test('unit descriptor keeps JSON output and adds the standard reporter', () => {
  const unit = suiteDescriptors({ root: '/repo', outDir: '/repo/.superpowers/qa/run' }).find(
    suite => suite.id === 'unit',
  );
  expect(unit.argv).toEqual([
    process.execPath,
    'node_modules/vitest/vitest.mjs',
    'run',
    '--reporter=json',
    '--reporter=default',
    '--outputFile=/repo/.superpowers/qa/run/unit.json',
    '--maxWorkers=1',
  ]);
  expect(unit.timeoutMs).toBe(600000);
});

test('opt-in Chrome channel is preserved except for the WebKit browser descriptor', () => {
  const descriptors = suiteDescriptors({ root: '/repo', outDir: '/repo/.superpowers/qa/run' });
  const inherited = { PATH: '/usr/bin', QA_BROWSER_CHANNEL: 'chrome' };
  const envFor = id => {
    const descriptor = descriptors.find(suite => suite.id === id);
    return childEnvironment({ ...inherited, ...descriptor.env });
  };

  const webkitEnv = envFor('browser-webkit');
  expect(webkitEnv.QA_BROWSER_CHANNEL).toBe('');
  expect(() =>
    launchOptions({ engine: 'webkit', channel: webkitEnv.QA_BROWSER_CHANNEL || undefined }),
  ).not.toThrow();

  const chromiumEnv = envFor('browser-chromium');
  expect(chromiumEnv.QA_BROWSER_CHANNEL).toBe('chrome');
  expect(launchOptions({ engine: 'chromium', channel: chromiumEnv.QA_BROWSER_CHANNEL })).toMatchObject({
    channel: 'chrome',
  });

  for (const id of ['footer', 'readiness-contract']) {
    expect(envFor(id).QA_BROWSER_CHANNEL).toBe('chrome');
  }
});

test('visual suite is a fixed leaf command with an exclusive report path', () => {
  const descriptor = suiteDescriptors({ root: '/repo', outDir: '/repo/.superpowers/qa/run' }).find(
    suite => suite.id === 'visual',
  );
  expect(descriptor).toMatchObject({
    id: 'visual',
    argv: [
      process.execPath,
      'scripts/qa/visual/run.js',
      '--mode',
      'compare',
      '--out',
      '/repo/.superpowers/qa/run/visual',
    ],
    reportPath: '/repo/.superpowers/qa/run/visual/report.json',
    timeoutMs: 900000,
  });
});

test('visual owner paths pass through the reduced child environment without secrets', () => {
  const environment = childEnvironment({
    PATH: '/usr/bin',
    QA_VISUAL_APPROVAL_PATH: '/owner/approval.json',
    QA_VISUAL_BASELINE_ROOT: '/owner/baselines',
    CLOUDFLARE_API_TOKEN: 'never-forward',
  });
  expect(environment).toMatchObject({
    QA_VISUAL_APPROVAL_PATH: '/owner/approval.json',
    QA_VISUAL_BASELINE_ROOT: '/owner/baselines',
  });
  expect(environment).not.toHaveProperty('CLOUDFLARE_API_TOKEN');
});

test('worker suite is fixed and passes only scoped runtime variables without credentials', () => {
  const descriptors = suiteDescriptors({ root: '/repo', outDir: '/repo/.superpowers/qa/run' });
  const worker = descriptors.find(suite => suite.id === 'worker');
  expect(worker).toMatchObject({
    argv: [process.execPath, 'scripts/qa/worker/run.js', '--out', '/repo/.superpowers/qa/run/worker'],
    reportPath: '/repo/.superpowers/qa/run/worker/report.json',
    timeoutMs: 900000,
  });
  const environment = childEnvironment({
    PATH: '/usr/bin',
    HOME: '/tmp/isolated',
    QA_WORKER_BROWSER: 'chromium',
    QA_WORKER_OUT_DIR: '/tmp/run',
    QA_WORKER_REPORT_PATH: '/tmp/run/report.json',
    QA_WORKER_EVIDENCE_PATH: '/tmp/run/evidence.json',
    WRANGLER_SEND_METRICS: 'false',
    CLOUDFLARE_API_TOKEN: 'never-forward',
  });
  expect(environment).toMatchObject({
    HOME: '/tmp/isolated',
    QA_WORKER_BROWSER: 'chromium',
    QA_WORKER_OUT_DIR: '/tmp/run',
    WRANGLER_SEND_METRICS: 'false',
  });
  expect(environment).not.toHaveProperty('CLOUDFLARE_API_TOKEN');
});
