import path from 'node:path';
import { defineConfig } from '@playwright/test';

const root = process.env.QA_VISUAL_SYNTHETIC_DIR;
if (!root || !path.isAbsolute(root))
  throw new Error('QA_VISUAL_SYNTHETIC_DIR must be an absolute temporary path');

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/visual-comparator.spec.js',
  workers: 1,
  retries: 0,
  timeout: 30000,
  updateSnapshots: 'none',
  outputDir: path.join(root, 'test-results'),
  snapshotPathTemplate: path.join(root, '{projectName}', '{arg}{ext}'),
  reporter: [
    ['json', { outputFile: path.join(root, 'playwright-report.json') }],
    ['html', { outputFolder: path.join(root, 'html-report'), open: 'never' }],
  ],
  use: {
    browserName: 'webkit',
    viewport: { width: 32, height: 32 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    reducedMotion: 'reduce',
    timezoneId: 'UTC',
    locale: 'it-IT',
  },
  projects: [{ name: 'webkit', use: { browserName: 'webkit' } }],
});
