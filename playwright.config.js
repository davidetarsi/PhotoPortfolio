import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { visualProjects } from './scripts/qa/visual/projects.js';
import { launchOptions } from './scripts/qa/browser-launch.js';

const workerBrowser = process.env.QA_WORKER_BROWSER;
const workerRun = Boolean(workerBrowser);
const outputDir = workerRun ? process.env.QA_WORKER_OUT_DIR : process.env.QA_VISUAL_OUT_DIR;
const origin = process.env.QA_VISUAL_ORIGIN;
if (workerRun && !['chromium', 'webkit'].includes(workerBrowser))
  throw new Error('QA_WORKER_BROWSER must be chromium or webkit');
if (!outputDir || !path.isAbsolute(outputDir))
  throw new Error(`${workerRun ? 'QA_WORKER_OUT_DIR' : 'QA_VISUAL_OUT_DIR'} must be an absolute path`);
if (!workerRun && (!origin || new URL(origin).hostname !== '127.0.0.1'))
  throw new Error('QA_VISUAL_ORIGIN must use loopback');
const baselineRoot = process.env.QA_VISUAL_BASELINE_ROOT ?? path.join(outputDir, 'baseline-not-configured');
const workerProject = workerRun
  ? [
      {
        name: 'worker',
        testMatch: '**/worker.spec.js',
        use: {
          browserName: workerBrowser,
          ignoreHTTPSErrors: true,
          launchOptions: launchOptions({
            engine: workerBrowser,
            channel: workerBrowser === 'chromium' ? process.env.QA_BROWSER_CHANNEL : undefined,
          }),
        },
      },
    ]
  : visualProjects({ channel: process.env.QA_BROWSER_CHANNEL });

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: workerRun ? '**/worker.spec.js' : '**/visual.spec.js',
  workers: 1,
  retries: 0,
  timeout: 30000,
  updateSnapshots: 'none',
  outputDir: path.join(outputDir, 'test-results'),
  snapshotPathTemplate: path.join(baselineRoot, '{projectName}', '{arg}{ext}'),
  reporter: workerRun
    ? [['json', { outputFile: process.env.QA_WORKER_REPORT_PATH }]]
    : [
        ['json', { outputFile: path.join(outputDir, 'playwright-report.json') }],
        ['html', { outputFolder: path.join(outputDir, 'html-report'), open: 'never' }],
      ],
  use: {
    ...(workerRun ? {} : { baseURL: origin }),
    locale: 'it-IT',
    timezoneId: 'UTC',
    reducedMotion: 'reduce',
    colorScheme: 'light',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: workerProject,
});
