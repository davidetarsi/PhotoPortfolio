import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const baselineRoot = process.env.QA_VISUAL_SYNTHETIC_DIR;

test('identical synthetic page matches its owner-independent fixture', async ({ page }, testInfo) => {
  if (!baselineRoot || !path.isAbsolute(baselineRoot))
    throw new Error('QA_VISUAL_SYNTHETIC_DIR must be an absolute temporary path');
  await page.setContent('<main style="width:32px;height:32px;background:#2468ac"></main>');
  const expected = path.join(baselineRoot, testInfo.project.name, 'synthetic-identical.png');
  await mkdir(path.dirname(expected), { recursive: true });
  await page.screenshot({ path: expected, animations: 'disabled' });
  await expect(page).toHaveScreenshot('synthetic-identical.png', { animations: 'disabled' });
});

test('changed synthetic rectangle produces a Playwright screenshot diff', async ({ page }, testInfo) => {
  if (!baselineRoot || !path.isAbsolute(baselineRoot))
    throw new Error('QA_VISUAL_SYNTHETIC_DIR must be an absolute temporary path');
  await page.setContent('<main style="width:32px;height:32px;background:#2468ac"></main>');
  const expected = path.join(baselineRoot, testInfo.project.name, 'synthetic-changed.png');
  await mkdir(path.dirname(expected), { recursive: true });
  await page.screenshot({ path: expected, animations: 'disabled' });
  await page.locator('main').evaluate(element => {
    element.style.backgroundColor = '#ac4224';
  });
  await expect(page).toHaveScreenshot('synthetic-changed.png', { animations: 'disabled' });
});
