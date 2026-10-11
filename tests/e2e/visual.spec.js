import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { VISUAL_CASES } from '../../scripts/qa/visual/cases.js';
import { openVisualAlbum, prepareVisualPage } from '../../scripts/qa/visual/fixtures.js';

const mode = process.env.QA_VISUAL_MODE;
const outputDir = process.env.QA_VISUAL_OUT_DIR;
const origin = process.env.QA_VISUAL_ORIGIN;

for (const visualCase of VISUAL_CASES) {
  test(`${visualCase.name}`, async ({ page, context, browser }, testInfo) => {
    if (!['capture', 'compare'].includes(mode) || !outputDir || !origin) throw new Error('Visual runner environment is incomplete');
    const pinnedVersions = JSON.parse(process.env.QA_VISUAL_EXPECTED_BROWSER_VERSIONS ?? '{}');
    if (mode === 'compare' && browser.version() !== pinnedVersions[testInfo.project.name]) {
      throw new Error('Runtime browser engine version did not match the preflight fingerprint');
    }
    const environmentDir = path.join(outputDir, 'environment');
    await mkdir(environmentDir, { recursive: true });
    await writeFile(path.join(environmentDir, `${testInfo.project.name}.json`), `${JSON.stringify({ version: browser.version() })}\n`, { mode: 0o600 });
    await prepareVisualPage({ page, context, origin, scenario: visualCase.scenario, route: visualCase.route, viewport: visualCase.viewport });
    const target = visualCase.state === 'album' ? await openVisualAlbum(page) : page;
    const filename = `${visualCase.name}.png`;
    if (mode === 'capture') {
      const candidate = path.join(outputDir, 'candidate', testInfo.project.name, filename);
      await mkdir(path.dirname(candidate), { recursive: true });
      await target.screenshot({ path: candidate, animations: 'disabled', ...(visualCase.state === 'page' ? { fullPage: true } : {}) });
      return;
    }
    await expect(target).toHaveScreenshot(filename, {
      animations: 'disabled',
      timeout: 10000,
      ...(visualCase.state === 'page' ? { fullPage: true } : {}),
    });
  });
}
