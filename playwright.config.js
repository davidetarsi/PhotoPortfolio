import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { visualProjects } from './scripts/qa/visual/projects.js';

const outputDir = process.env.QA_VISUAL_OUT_DIR;
const origin = process.env.QA_VISUAL_ORIGIN;
if (!outputDir || !path.isAbsolute(outputDir)) throw new Error('QA_VISUAL_OUT_DIR must be an absolute path');
if (!origin || new URL(origin).hostname !== '127.0.0.1') throw new Error('QA_VISUAL_ORIGIN must use loopback');
const baselineRoot = process.env.QA_VISUAL_BASELINE_ROOT ?? path.join(outputDir, 'baseline-not-configured');

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/visual.spec.js',
  workers: 1,
  retries: 0,
  timeout: 30000,
  updateSnapshots: 'none',
  outputDir: path.join(outputDir, 'test-results'),
  snapshotPathTemplate: path.join(baselineRoot, '{projectName}', '{arg}{ext}'),
  reporter: [
    ['json', { outputFile: path.join(outputDir, 'playwright-report.json') }],
    ['html', { outputFolder: path.join(outputDir, 'html-report'), open: 'never' }],
  ],
  use: {
    baseURL: origin,
    locale: 'it-IT',
    timezoneId: 'UTC',
    reducedMotion: 'reduce',
    colorScheme: 'light',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: visualProjects({ channel: process.env.QA_BROWSER_CHANNEL }),
});
