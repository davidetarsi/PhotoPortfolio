import AxeBuilder from '@axe-core/playwright';
import { keyboardTraversalKey } from './browser-launch.js';

const ACTION_TIMEOUT = 15_000;
const id = (flow, step) => `${flow}.${step}`;
function catalogCheckId(flow, viewport, scenarioName) {
  if (scenarioName === 'journey-photo-loading') return 'journey-photography-loading-390';
  if (scenarioName === 'journey-photo-error') return 'journey-photography-error-390';
  if (scenarioName === 'journey-photo-empty') return 'journey-photography-empty-390';
  const size = `${viewport?.width ?? 0}`;
  if (flow === 'home-software-about-contact') return `journey-software-detail-about-${size}`;
  if (flow === 'photography-series-album-return') return `journey-photography-series-album-return-${size}`;
  return `journey-global-navigation-${size}`;
}

async function step(steps, flow, name, action) {
  const prior = steps.filter(item => item.flow === flow);
  if (prior.some(item => item.status !== 'PASS')) {
    steps.push({ id: id(flow, name), flow, status: 'NOT_RUN', reason: 'Previous step did not complete' });
    return false;
  }
  let timer;
  try {
    const result = await Promise.race([
      action(),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Action exceeded ${ACTION_TIMEOUT + 250}ms`)),
          ACTION_TIMEOUT + 250,
        );
      }),
    ]);
    const returnedStatus = typeof result?.status === 'string' ? result.status : null;
    const status = ['PASS', 'FAIL', 'UNVERIFIED', 'NOT_RUN'].includes(returnedStatus)
      ? returnedStatus
      : 'PASS';
    steps.push({
      id: id(flow, name),
      flow,
      status,
      reason: status === 'PASS' ? null : result.reason || 'Evidence was not verified',
    });
    return status === 'PASS';
  } catch (error) {
    steps.push({ id: id(flow, name), flow, status: 'FAIL', reason: error?.message ?? String(error) });
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function visible(locator) {
  await locator.waitFor({ state: 'visible', timeout: ACTION_TIMEOUT });
}

async function axeObservation(page, flow, engine, viewport) {
  let timer;
  try {
    const result = await Promise.race([
      new AxeBuilder({ page }).analyze(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Axe exceeded ${ACTION_TIMEOUT}ms`)), ACTION_TIMEOUT);
      }),
    ]);
    return {
      checkId: `journey-${flow}`,
      engine,
      status: result.violations.length ? 'FAIL' : 'PASS',
      reason: result.violations.length ? `${result.violations.length} axe violation(s)` : null,
      evidencePaths: [],
      metrics: { violationCount: result.violations.length, viewport },
    };
  } catch (error) {
    return {
      checkId: `journey-${flow}`,
      engine,
      status: 'UNVERIFIED',
      reason: `Axe scan unavailable: ${error?.message ?? error}`,
      evidencePaths: [],
      metrics: { viewport },
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Record deterministic, local-only tasks; failures stop the remaining steps in that flow. */
export async function runJourneys({ page, baseUrl, engine, scenario = {} }) {
  const steps = [];
  const observations = [];
  const axeEvidence = {};
  const viewport = page.viewportSize?.() ?? null;
  const start = async route =>
    page.goto(new URL(route, baseUrl).href, { waitUntil: 'domcontentloaded', timeout: ACTION_TIMEOUT });
  const checkTitle = async (selector, text) => {
    const target = page.locator(selector);
    await visible(target);
    if (text && !(await target.innerText({ timeout: ACTION_TIMEOUT })).includes(text))
      throw new Error(`Expected ${selector} to contain ${text}`);
  };

  // Software → project → reload/back → index → About. This flow is only
  // meaningful with the normal project fixture.
  const software = 'home-software-about-contact';
  if (
    scenario.flow !== 'photo-state' &&
    scenario.flow !== 'global-only' &&
    (scenario.apiMode === 'error' || scenario.projectCount === 0)
  ) {
    await step(steps, software, 'state-only', async () => {
      await start('/');
      await checkTitle('#software-home-title');
      await page.locator('.software-home__all-projects').click({ timeout: ACTION_TIMEOUT });
      await checkTitle('#software-index-title');
      await visible(page.locator('[role="alert"], .personal-status'));
    });
  } else if (scenario.flow !== 'photo-state' && scenario.flow !== 'global-only') {
    await step(steps, software, 'open-home', async () => {
      await start('/');
      await checkTitle('#software-home-title');
    });
    await step(steps, software, 'navigate-home-to-index', async () => {
      await page.locator('.software-home__all-projects').click({ timeout: ACTION_TIMEOUT });
      await checkTitle('#software-index-title');
    });
    await step(steps, software, 'find-project-card', async () => {
      if (scenario.journeyTargetMissing)
        await page
          .locator('[data-project-card]')
          .first()
          .evaluate(element => element.remove());
      const card = page.locator('[data-project-card] a[href="/software/packlog"]').first();
      await visible(card);
    });
    await step(steps, software, 'open-detail', async () => {
      await page
        .locator('[data-project-card] a[href="/software/packlog"]')
        .first()
        .click({ timeout: ACTION_TIMEOUT });
      await checkTitle('#software-project-title', 'PackLog');
    });
    await step(steps, software, 'reload-detail', async () => {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: ACTION_TIMEOUT });
      await checkTitle('#software-project-title', 'PackLog');
    });
    await step(steps, software, 'back-to-index', async () => {
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: ACTION_TIMEOUT });
      await checkTitle('#software-index-title');
      const focusTarget = page.locator('[data-project-card] a[href="/software/packlog"]').first();
      await visible(focusTarget);
      const afterBack = await page.evaluate(() => ({
        tag: document.activeElement?.tagName ?? null,
        href: document.activeElement?.getAttribute?.('href') ?? null,
      }));
      let reachedByKeyboard = afterBack.href === '/software/packlog';
      for (let tab = 0; tab < 20 && !reachedByKeyboard; tab += 1) {
        await page.keyboard.press(keyboardTraversalKey({ browser: engine }), { timeout: ACTION_TIMEOUT });
        reachedByKeyboard = await focusTarget.evaluate(el => el === document.activeElement);
      }
      if (!reachedByKeyboard)
        throw new Error(
          `Project link was not reachable by keyboard after Back (focus=${JSON.stringify(afterBack)})`,
        );
    });
    await step(steps, software, 'open-about', async () => {
      await page.locator('a[href="/contatti"]').first().click({ timeout: ACTION_TIMEOUT });
      await checkTitle('#contact-heading');
    });
  }
  if (scenario.flow !== 'photo-state' && scenario.flow !== 'global-only')
    axeEvidence[software] = await axeObservation(page, software, engine, viewport);

  const photo = 'photography-series-album-return';
  if (scenario.flow !== 'global-only') {
    await step(steps, photo, 'open-map', async () => {
      if (new URL(page.url()).pathname !== '/fotografia') await start('/fotografia');
    });
    axeEvidence[photo] = await axeObservation(page, 'photography-initial', engine, viewport);
    await step(steps, photo, 'axe-initial', async () => axeEvidence[photo]);
    if (scenario.apiMode === 'slow' || scenario.apiMode === 'error' || scenario.albumCount === 0) {
      const stateName =
        scenario.apiMode === 'slow' ? 'loading' : scenario.apiMode === 'error' ? 'error' : 'empty';
      await step(steps, photo, `verify-${stateName}-state`, async () => {
        if (stateName === 'loading') await visible(page.getByText(/Caricamento/i).first());
        else await visible(page.locator('.photo-atlas__catalog .personal-status'));
        await visible(page.locator('[data-compass-menu]'));
        if (
          stateName !== 'loading' &&
          (await page.locator('.photo-atlas__routes .photo-atlas__marker').count()) > 0
        )
          throw new Error('Stale photo markers remained visible in the error or empty state');
        await page.locator('[data-compass-menu]').click({ timeout: ACTION_TIMEOUT });
        await visible(page.locator('dialog#photo-atlas-menu[open]'));
        const axe = await axeObservation(page, 'photography-menu-overlay', engine, viewport);
        axeEvidence['photography-overlay'] = axe;
        return axe;
      });
      await step(steps, photo, 'close-menu-and-exit', async () => {
        await page.keyboard.press('Escape');
        await page
          .locator('dialog#photo-atlas-menu[open]')
          .waitFor({ state: 'detached', timeout: ACTION_TIMEOUT });
        if (!(await page.locator('[data-compass-menu]').evaluate(el => el === document.activeElement)))
          throw new Error('Menu did not restore focus');
        await page.locator('[data-all-series]').first().click({ timeout: ACTION_TIMEOUT });
        // The link scrolls to the catalogue, then focuses its title a tick later: wait for
        // that, or the next scroll by the caller races it and the page jumps back down.
        await visible(page.locator('#photo-albums-title:focus'));
      });
    } else {
      await step(steps, photo, 'open-series-catalogue', async () => {
        await page.locator('[data-all-series]').first().click({ timeout: ACTION_TIMEOUT });
        await visible(page.locator('#software-index-title, #photo-albums-title'));
        await visible(page.locator('#photo-albums .photo-atlas__print-link'));
      });
      await step(steps, photo, 'open-album-from-map-series', async () => {
        await page
          .locator('#photo-albums .photo-atlas__print-link')
          .first()
          .click({ timeout: ACTION_TIMEOUT });
        await visible(page.locator('#photo-atlas-album[open]'));
      });
      await step(steps, photo, 'axe-overlay', async () => {
        axeEvidence['photography-overlay'] = await axeObservation(
          page,
          'photography-overlay',
          engine,
          viewport,
        );
        return axeEvidence['photography-overlay'];
      });
      await step(steps, photo, 'escape-close-restores-map-focus', async () => {
        await page.keyboard.press('Escape');
        await page
          .locator('#photo-atlas-album[open]')
          .waitFor({ state: 'detached', timeout: ACTION_TIMEOUT });
        if (
          !(await page
            .locator('#photo-albums .photo-atlas__print-link')
            .first()
            .evaluate(el => el === document.activeElement))
        )
          throw new Error('Album close did not restore focus to the opener');
        if (new URL(page.url()).pathname !== '/fotografia')
          throw new Error('Album close did not restore the map URL');
      });
    }
  }

  if (scenario.flow !== 'photo-state') {
    await step(steps, 'global-navigation', 'open-home', async () => {
      await start('/');
      await checkTitle('#software-home-title');
    });
    await step(steps, 'global-navigation', 'home-to-software-index', async () => {
      await page.locator('.software-home__all-projects').click({ timeout: ACTION_TIMEOUT });
      await checkTitle('#software-index-title');
    });
    await step(steps, 'global-navigation', 'software-index-to-photography', async () => {
      const photoLink = page.locator('.personal-nav a[href="/fotografia"]');
      try {
        await photoLink.click({ timeout: ACTION_TIMEOUT });
        await visible(page.locator('h1'));
        await visible(page.locator('[data-compass-menu]'));
      } catch (error) {
        const targets = await page
          .evaluate(() => {
            const inspect = selector => {
              const elements = [...document.querySelectorAll(selector)];
              return {
                count: elements.length,
                visible: elements.some(element => {
                  const rect = element.getBoundingClientRect();
                  const style = getComputedStyle(element);
                  return (
                    rect.width > 0 &&
                    rect.height > 0 &&
                    style.display !== 'none' &&
                    style.visibility !== 'hidden'
                  );
                }),
              };
            };
            return {
              url: location.pathname,
              photographyLink: inspect('.personal-nav a[href="/fotografia"]'),
              heading: inspect('h1'),
              compassMenu: inspect('[data-compass-menu]'),
            };
          })
          .catch(() => ({ url: page.url(), targets: 'unavailable' }));
        throw new Error(
          `Global navigation Software→Fotografia failed: ${error?.message ?? error}; ${JSON.stringify(targets)}`,
        );
      }
    });
    await step(steps, 'global-navigation', 'open-photography-menu', async () => {
      await page.locator('[data-compass-menu]').click({ timeout: ACTION_TIMEOUT });
      await visible(page.locator('dialog#photo-atlas-menu[open]'));
    });
    await step(steps, 'global-navigation', 'menu-to-software-index', async () => {
      await page.locator('dialog#photo-atlas-menu a[href="/software"]').click({ timeout: ACTION_TIMEOUT });
      await checkTitle('#software-index-title');
    });
  }
  if (scenario.flow !== 'photo-state')
    axeEvidence['global-navigation'] = await axeObservation(page, 'global-navigation', engine, viewport);

  for (const flow of scenario.flow === 'photo-state'
    ? [photo]
    : scenario.flow === 'global-only'
      ? ['global-navigation']
      : [software, photo, 'global-navigation']) {
    const items = steps.filter(item => item.flow === flow);
    const failed = items.find(item => item.status === 'FAIL');
    const incomplete = items.find(item => item.status === 'UNVERIFIED' || item.status === 'NOT_RUN');
    const axe =
      flow === software
        ? axeEvidence[software]
        : flow === 'global-navigation'
          ? axeEvidence['global-navigation']
          : (axeEvidence['photography-overlay'] ?? axeEvidence[photo]);
    const allStepsPassed = items.length > 0 && items.every(item => item.status === 'PASS');
    const axePassed =
      flow === photo
        ? axeEvidence[photo]?.status === 'PASS' && axeEvidence['photography-overlay']?.status === 'PASS'
        : axe?.status === 'PASS';
    const axeFailed =
      flow === photo
        ? axeEvidence[photo]?.status === 'FAIL' || axeEvidence['photography-overlay']?.status === 'FAIL'
        : axe?.status === 'FAIL';
    const status =
      failed || axeFailed ? 'FAIL' : incomplete || !allStepsPassed || !axePassed ? 'UNVERIFIED' : 'PASS';
    const reason =
      status === 'PASS'
        ? null
        : failed
          ? `${failed.id}: ${failed.reason}`
          : axeFailed
            ? (axe?.reason ?? 'Axe reported accessibility violations')
            : incomplete
              ? `${incomplete.id}: ${incomplete.reason}`
              : !allStepsPassed
                ? 'Journey steps did not complete'
                : (axe?.reason ?? 'Axe scan evidence is incomplete');
    observations.push({
      checkId: catalogCheckId(flow, viewport, scenario.name ?? 'baseline'),
      engine,
      flowId: flow,
      status,
      reason,
      evidencePaths: [],
      metrics: {
        stepCount: items.length,
        viewport,
        scenario: scenario.name ?? 'baseline',
        axeStatus: axe?.status ?? null,
        axeInitial: axeEvidence[photo]?.status ?? null,
        axeOverlay: axeEvidence['photography-overlay']?.status ?? null,
      },
    });
  }
  return { steps, observations };
}
