import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { afterAll, expect, it } from 'vitest';
import { chromium } from 'playwright';
import { createProjectsPreviewServer } from './projects-preview-server.js';
import { installFixtures } from './qa/public-pages-browser.js';
import { launchOptions } from './qa/browser-launch.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const browserName = process.env.QA_BROWSER_CHANNEL || 'bundled chromium';
const viewports = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const runBrowserTest = process.env.RUN_PROJECTS_PREVIEW_BROWSER === '1' ? it : it.skip;
let preview;
let browser;

afterAll(async () => {
  if (browser) await browser.close();
  if (preview) await preview.close();
});

runBrowserTest(
  'keeps ordinary global navigation clickable while the preview warning scrolls beneath it',
  async () => {
    preview = await createProjectsPreviewServer({ root: repoRoot, port: 0 });
    await preview.listen();
    browser = await chromium.launch(
      launchOptions({ engine: 'chromium', channel: process.env.QA_BROWSER_CHANNEL || undefined }),
    );
    const localUrl = preview.resolvedUrls.local;
    const origin = new URL(Array.isArray(localUrl) ? localUrl[0] : localUrl).origin;
    const measurements = [];

    for (const viewport of viewports) {
      const context = await browser.newContext({ viewport });
      const blockedExternalOrigins = [];
      const blockedRequests = [];
      const interceptedStylesheets = [];
      await installFixtures(context, origin, blockedExternalOrigins, blockedRequests, interceptedStylesheets);
      const page = await context.newPage();
      await page.goto(`${origin}/software`, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-project-card]').first().waitFor({ state: 'visible' });

      const initial = await page.evaluate(() => {
        const rect = element => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        };
        const banner = document.querySelector('[aria-label="Stato della preview"]');
        const nav = document.querySelector('.personal-nav');
        return {
          scrollY: window.scrollY,
          banner: rect(banner),
          nav: rect(nav),
          warningText: banner.textContent.trim(),
          bannerZIndex: getComputedStyle(banner).zIndex,
          navZIndex: getComputedStyle(nav).zIndex,
        };
      });

      await page.evaluate(() => {
        const navHeight = document.querySelector('.personal-nav').getBoundingClientRect().height;
        window.scrollTo(0, navHeight);
      });
      await page.waitForFunction(() => window.scrollY > 0);
      const afterScroll = await page.evaluate(() => {
        const banner = document.querySelector('[aria-label="Stato della preview"]');
        const nav = document.querySelector('.personal-nav');
        const link = nav.querySelector('a[href="/fotografia"]');
        const rect = element => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        };
        const linkRect = rect(link);
        const point = { x: linkRect.x + linkRect.width / 2, y: linkRect.y + linkRect.height / 2 };
        const hit = document.elementFromPoint(point.x, point.y);
        return {
          scrollY: window.scrollY,
          banner: rect(banner),
          nav: rect(nav),
          link: linkRect,
          linkCenter: point,
          bannerZIndex: getComputedStyle(banner).zIndex,
          navZIndex: getComputedStyle(nav).zIndex,
          hitTest: {
            tag: hit?.tagName ?? null,
            ariaLabel: hit?.getAttribute('aria-label') ?? null,
            isLink: hit === link || link.contains(hit),
          },
        };
      });

      let click = { attempted: true, navigated: false, url: page.url(), error: null };
      try {
        await page.locator('.personal-nav a[href="/fotografia"]').click({ timeout: 5000 });
        await page.waitForURL(url => url.pathname === '/fotografia', { timeout: 5000 });
        click = { attempted: true, navigated: true, url: page.url(), error: null };
      } catch (error) {
        click = { attempted: true, navigated: false, url: page.url(), error: error.message };
      }

      measurements.push({
        viewport,
        initial,
        afterScroll,
        click,
        blockedExternalOrigins,
        blockedRequests,
        interceptedStylesheets,
      });
      await context.close();
    }

    const evidence = { browser: browserName, browserVersion: browser.version(), measurements };
    if (process.env.QA_PREVIEW_SCROLL_EVIDENCE) {
      const evidencePath = path.resolve(process.env.QA_PREVIEW_SCROLL_EVIDENCE);
      await mkdir(path.dirname(evidencePath), { recursive: true });
      await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
    }

    expect(measurements).toHaveLength(viewports.length);
    for (const measurement of measurements) {
      expect(measurement.initial.warningText).toBe(
        'Bozza locale — contenuti e cover da approvare. Questa preview non pubblica i progetti.',
      );
      expect(measurement.initial.banner.y).toBeGreaterThanOrEqual(measurement.initial.nav.height);
      expect(measurement.afterScroll.scrollY).toBeGreaterThan(0);
      expect(measurement.afterScroll.banner.y).toBeLessThanOrEqual(measurement.afterScroll.nav.height);
    }
    expect(measurements.map(measurement => measurement.click.attempted)).toEqual([true, true]);
    expect(measurements.map(measurement => measurement.afterScroll.hitTest.isLink)).toEqual([true, true]);
    expect(measurements.map(measurement => measurement.click.navigated)).toEqual([true, true]);
  },
  45000,
);
