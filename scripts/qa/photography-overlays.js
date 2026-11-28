import AxeBuilder from '@axe-core/playwright';
import path from 'node:path';
import { browserFixtures } from './browser-fixtures.js';

const dialogSelector = 'dialog#photo-atlas-overlay[open]';

function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

async function photographyThemeState(page) {
  return page.evaluate(() => {
    const theme = document.querySelector('link[rel="stylesheet"][data-custom-theme]');
    const atlas = document.querySelector('.photo-atlas');
    const bio = document.querySelector('.photo-atlas__bio');
    return {
      themeHref: theme?.href ?? null,
      themeLoaded: Boolean(theme?.sheet),
      themeDisabled: theme?.disabled ?? null,
      themeLast: Boolean(theme && [...document.styleSheets].at(-1)?.ownerNode === theme),
      personalText: atlas ? getComputedStyle(atlas).getPropertyValue('--personal-text').trim() : null,
      atlasInk: atlas ? getComputedStyle(atlas).getPropertyValue('--atlas-ink').trim() : null,
      atlasColor: atlas ? getComputedStyle(atlas).color : null,
      bioColor: bio ? getComputedStyle(bio).color : null,
      bodyColor: getComputedStyle(document.body).color,
    };
  });
}

export async function waitForPhotographyTheme(page) {
  const before = await photographyThemeState(page);
  await page.waitForFunction(
    () => {
      const theme = document.querySelector('link[rel="stylesheet"][data-custom-theme]');
      const atlas = document.querySelector('.photo-atlas');
      return Boolean(
        theme?.sheet &&
        !theme.disabled &&
        atlas &&
        getComputedStyle(atlas).getPropertyValue('--personal-text').trim() === '#253238' &&
        getComputedStyle(atlas).getPropertyValue('--atlas-ink').trim() === '#253238',
      );
    },
    null,
    { timeout: 5000 },
  );
  await page.evaluate(
    () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  return { before, after: await photographyThemeState(page) };
}

async function captureOverlay(page, outputDir, name) {
  const theme = await waitForPhotographyTheme(page);
  const result = await new AxeBuilder({ page }).analyze();
  const screenshot = `${name}.png`;
  await page.screenshot({ path: path.join(outputDir, screenshot), fullPage: true });
  return {
    screenshot,
    theme,
    axeViolations: result.violations.map(({ id, impact, description, help, nodes }) => ({
      id,
      impact,
      description,
      help,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    })),
  };
}

async function verifyFocusTrap(page, overlayName, selector = dialogSelector) {
  const visibilityTolerancePx = 1;
  const dialog = page.locator(selector);
  const count = await dialog.evaluate(element => {
    const controls = [
      ...element.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter(
      control =>
        !control.closest('[hidden], [inert], [aria-hidden="true"]') &&
        getComputedStyle(control).display !== 'none' &&
        getComputedStyle(control).visibility !== 'hidden',
    );
    controls.forEach((control, index) => {
      control.dataset.qaFocusOrder = String(index);
    });
    return controls.length;
  });
  requireCheck(count >= 2, 'Overlay lacks enough keyboard controls to verify Tab wrapping');
  const first = dialog.locator('[data-qa-focus-order="0"]');
  const last = dialog.locator(`[data-qa-focus-order="${count - 1}"]`);
  await last.focus();
  await page.keyboard.press('Tab');
  const forwardWrapped = await page
    .waitForFunction(
      selector => document.activeElement === document.querySelector(`${selector} [data-qa-focus-order="0"]`),
      selector,
      { timeout: 2000 },
    )
    .then(() => true)
    .catch(() => false);
  const forwardState = await page.evaluate(
    ({ visibilityTolerancePx, selector }) => {
      const active = document.activeElement;
      const currentDialog = document.querySelector(selector);
      const bounds = currentDialog?.getBoundingClientRect();
      const rect = active?.getBoundingClientRect();
      return {
        inside: Boolean(currentDialog && currentDialog.contains(active)),
        visible: Boolean(
          bounds &&
          rect &&
          rect.bottom > bounds.top - visibilityTolerancePx &&
          rect.top < bounds.bottom + visibilityTolerancePx &&
          rect.bottom > -visibilityTolerancePx &&
          rect.top < innerHeight + visibilityTolerancePx,
        ),
        id: active?.id,
        tag: active?.tagName,
        text: active?.textContent?.trim().slice(0, 80),
        rect: rect ? { top: rect.top, bottom: rect.bottom } : null,
        dialog: bounds ? { top: bounds.top, bottom: bounds.bottom } : null,
        scrollTop: currentDialog?.scrollTop,
        scrollHeight: currentDialog?.scrollHeight,
        clientHeight: currentDialog?.clientHeight,
        visibilityTolerancePx,
      };
    },
    { visibilityTolerancePx, selector },
  );
  await dialog.evaluate(el => {
    el.scrollTop = 0;
  });
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  const reverseWrapped = await page
    .waitForFunction(
      ({ selector, index }) =>
        document.activeElement === document.querySelector(`${selector} [data-qa-focus-order="${index}"]`),
      { selector, index: count - 1 },
      { timeout: 2000 },
    )
    .then(() => true)
    .catch(() => false);
  const reverseState = await page.evaluate(
    ({ visibilityTolerancePx, selector }) => {
      const active = document.activeElement;
      const currentDialog = document.querySelector('dialog[open]');
      const bounds = currentDialog?.getBoundingClientRect();
      const rect = active?.getBoundingClientRect();
      return {
        inside: Boolean(currentDialog && currentDialog.contains(active)),
        visible: Boolean(
          bounds &&
          rect &&
          rect.bottom > bounds.top - visibilityTolerancePx &&
          rect.top < bounds.bottom + visibilityTolerancePx &&
          rect.bottom > -visibilityTolerancePx &&
          rect.top < innerHeight + visibilityTolerancePx,
        ),
        id: active?.id,
        tag: active?.tagName,
        text: active?.textContent?.trim().slice(0, 80),
        rect: rect ? { top: rect.top, bottom: rect.bottom } : null,
        dialog: bounds ? { top: bounds.top, bottom: bounds.bottom } : null,
        scrollTop: currentDialog?.scrollTop,
        scrollHeight: currentDialog?.scrollHeight,
        clientHeight: currentDialog?.clientHeight,
        visibilityTolerancePx,
      };
    },
    { visibilityTolerancePx, selector },
  );
  requireCheck(
    forwardWrapped &&
      reverseWrapped &&
      forwardState.inside &&
      forwardState.visible &&
      reverseState.inside &&
      reverseState.visible,
    `${overlayName}: Tab/Shift+Tab did not wrap or focused an invisible control (forwardWrapped=${forwardWrapped}, reverseWrapped=${reverseWrapped}, forward=${JSON.stringify(forwardState)}, reverse=${JSON.stringify(reverseState)})`,
  );
  await dialog.evaluate(element =>
    element.querySelectorAll('[data-qa-focus-order]').forEach(control => delete control.dataset.qaFocusOrder),
  );
  await dialog.evaluate(el => {
    el.scrollTop = 0;
  });
  return { forwardWrapped, reverseWrapped, forward: forwardState, reverse: reverseState, controls: count };
}

async function verifySingleDialog(page) {
  const openDialogs = await page.locator('dialog[open]').count();
  requireCheck(openDialogs === 1, `Expected exactly one open dialog, found ${openDialogs}`);
}

async function verifyClosedState(page, expectedOpener, baseline, openY = null, stage = 'close') {
  await page.locator(dialogSelector).waitFor({ state: 'detached' });
  const focusRestored = await expectedOpener.evaluate(el => el === document.activeElement).catch(() => false);
  const immediate = await page.evaluate(() => ({ scrollY: window.scrollY }));
  await page.evaluate(
    () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const state = await page.evaluate(() => ({
    scrollY: window.scrollY,
    maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    overflow: document.body.style.overflow,
    paddingRight: document.body.style.paddingRight,
  }));
  requireCheck(focusRestored, 'Photography overlay did not restore focus to its opener');
  const expectedScrollY = Math.min(baseline.scrollY, state.maxScrollY);
  requireCheck(
    state.scrollY === expectedScrollY,
    `Scroll position changed at ${stage} (pre-open=${baseline.scrollY}, open=${openY}, immediately-after-close=${immediate.scrollY}, settled=${state.scrollY}, maxScrollY=${state.maxScrollY}, expected=${expectedScrollY})`,
  );
  requireCheck(
    state.overflow === baseline.overflow && state.paddingRight === baseline.paddingRight,
    'Body scroll styles were not restored',
  );
  return { focusRestored, immediate, ...state };
}

/** F2 flow: inline catalogue and direct full-gallery dialog, with real history and top-layer checks. */
export async function inspectPhotographyAtlas(
  page,
  {
    albumCount,
    outputDir,
    screenshotPrefix,
    expectedSlugs,
    manifestMode = 'ready',
    releaseSlowManifest = () => {},
    noImageUrl = false,
    galleryMountFail = false,
  },
) {
  const result = { screenshots: [], history: [], focus: {}, catalogue: {} };
  const chart = page.locator('.photo-atlas__chart');
  await chart.waitFor({ state: 'visible' });
  await page.evaluate(async () => {
    await document.fonts?.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const initial = await page.evaluate(() => {
    const chart = document.querySelector('.photo-atlas__chart')?.getBoundingClientRect();
    const title = document.querySelector('#photo-atlas-title')?.getBoundingClientRect();
    const stage = document.querySelector('[data-atlas-stage]');
    const catalog = document.querySelector('#photo-albums');
    return {
      scrollY,
      chart: chart ? { top: chart.top, height: chart.height } : null,
      titleVisible: Boolean(title && title.top >= 0 && title.bottom <= innerHeight),
      stageReady: Boolean(stage),
      catalogTop: catalog?.getBoundingClientRect().top ?? null,
      printCount: document.querySelectorAll('.photo-atlas__routes [data-atlas-print]').length,
    };
  });
  if (
    !initial.stageReady ||
    initial.scrollY !== 0 ||
    Math.abs(initial.chart?.top ?? Infinity) > 2 ||
    Math.abs(initial.chart?.height - page.viewportSize().height) > 2
  )
    throw new Error(
      `Atlas first viewport did not settle at the viewport origin/height: ${JSON.stringify(initial)}`,
    );
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: path.join(outputDir, `${screenshotPrefix}-first-viewport.png`) });
  result.screenshots.push(`${screenshotPrefix}-first-viewport.png`);
  const sources = page.locator('.photo-atlas__attribution');
  await sources.locator('summary').click();
  const sourceState = await sources.evaluate(element => {
    const paragraph = element.querySelector('p');
    const rect = paragraph?.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      open: element.open,
      text: paragraph?.textContent?.trim() ?? '',
      top: rect?.top ?? null,
      bottom: rect?.bottom ?? null,
      background: style.backgroundColor,
      border: style.borderWidth,
    };
  });
  if (!sourceState.open || !sourceState.text || sourceState.top === null || sourceState.bottom <= 0)
    throw new Error(`Photography sources did not open with readable content: ${JSON.stringify(sourceState)}`);
  await page.screenshot({
    path: path.join(outputDir, `${screenshotPrefix}-sources-open.png`),
    fullPage: true,
  });
  result.screenshots.push(`${screenshotPrefix}-sources-open.png`);
  await sources.locator('summary').click();
  const menuButton = page.locator('[data-compass-menu]');
  await menuButton.click();
  const menuDialog = page.locator('dialog#photo-atlas-menu[open]');
  await menuDialog.waitFor({ state: 'visible' });
  const menuStyle = await menuButton.evaluate(element => {
    const style = getComputedStyle(element);
    return {
      expanded: element.getAttribute('aria-expanded'),
      background: style.backgroundColor,
      border: style.borderWidth,
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
    };
  });
  if (menuStyle.expanded !== 'true' || menuStyle.width < 44 || menuStyle.height < 44)
    throw new Error(`Photography menu control is not accessible: ${JSON.stringify(menuStyle)}`);
  await page.screenshot({ path: path.join(outputDir, `${screenshotPrefix}-menu-open.png`), fullPage: true });
  result.screenshots.push(`${screenshotPrefix}-menu-open.png`);
  await page.keyboard.press('Escape');
  await menuDialog.waitFor({ state: 'detached' });
  if (!(await menuButton.evaluate(element => element === document.activeElement)))
    throw new Error('Photography menu did not restore focus after Escape');
  await page.locator('[data-all-series]').first().click();
  const catalog = page.locator('#photo-albums');
  await page.waitForFunction(() => document.activeElement?.id === 'photo-albums-title');
  await catalog.scrollIntoViewIfNeeded();
  const actualSlugs = await catalog
    .locator('a.photo-atlas__print-link')
    .evaluateAll(links => links.map(link => link.getAttribute('href')?.slice(1)));
  if (JSON.stringify(actualSlugs) !== JSON.stringify(expectedSlugs))
    throw new Error(`Inline catalogue order mismatch: ${JSON.stringify(actualSlugs)}`);
  await page.screenshot({ path: path.join(outputDir, `${screenshotPrefix}-catalogue.png`) });
  result.screenshots.push(`${screenshotPrefix}-catalogue.png`);
  result.catalogue = { expectedSlugs, actualSlugs, count: actualSlugs.length, firstViewport: initial };
  if (albumCount === 0) return result;

  if (manifestMode === 'slow-a-b' && albumCount > 1) {
    await catalog.locator(`a.photo-atlas__print-link[href="/${expectedSlugs[0]}"]`).click();
    const slowDialog = page.locator('#photo-atlas-album[open]');
    await slowDialog.waitFor({ state: 'visible', timeout: 20000 });
    await slowDialog.getByRole('button', { name: 'Chiudi album' }).click();
    await slowDialog.waitFor({ state: 'detached', timeout: 20000 });
    const secondSlug = expectedSlugs[1];
    await catalog.locator(`a.photo-atlas__print-link[href="/${secondSlug}"]`).click();
    const currentDialog = page.locator('#photo-atlas-album[open]');
    await currentDialog.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(slug => location.pathname === `/${slug}`, secondSlug);
    await page.waitForFunction(
      () =>
        document.querySelector('#photo-atlas-album .photo-grid__item img')?.getAttribute('alt') ===
        'photo-2-1.webp',
    );
    releaseSlowManifest();
    await page.waitForTimeout(150);
    const staleResult = await currentDialog.locator('.photo-grid__item img').first().getAttribute('alt');
    if (staleResult !== 'photo-2-1.webp')
      throw new Error(`A/B stale manifest replaced the current gallery: ${staleResult}`);
    result.history.push({
      action: 'slow-manifest-ab',
      path: new URL(page.url()).pathname,
      visiblePhoto: staleResult,
    });
    await currentDialog.locator('[data-dialog-close]').click();
    await currentDialog.waitFor({ state: 'detached' });
  }

  const last = catalog.locator('a.photo-atlas__print-link').last();
  await last.click();
  const dialog = page.locator('#photo-atlas-album[open]');
  await dialog.waitFor({ state: 'visible', timeout: 20000 });
  await page
    .waitForFunction(() => document.querySelector('#photo-atlas-album .photo-grid__item'), null, {
      timeout: 20000,
    })
    .catch(() => {});
  const lastSlug = expectedSlugs.at(-1);
  if (new URL(page.url()).pathname !== `/${lastSlug}`)
    throw new Error(`Direct album route did not update: ${page.url()}`);
  const dialogCount = await page.locator('dialog[open]').count();
  if (dialogCount !== 1) throw new Error(`Expected one top-layer dialog, found ${dialogCount}`);
  const opener = last;
  await page.screenshot({ path: path.join(outputDir, `${screenshotPrefix}-last-album.png`) });
  result.screenshots.push(`${screenshotPrefix}-last-album.png`);
  result.history.push({ action: 'open-last', path: new URL(page.url()).pathname, dialogCount });
  result.focus.albumTrap = await verifyFocusTrap(page, 'direct album', 'dialog#photo-atlas-album[open]');

  if (noImageUrl || galleryMountFail) {
    if (noImageUrl) {
      const status = dialog.locator('.album-overlay__status');
      await status.waitFor({ state: 'visible', timeout: 20000 });
      if (!/URL pubblico R2/.test(await status.innerText()))
        throw new Error('Missing R2 URL did not produce the explicit no-image-url state');
      result.gallery = 'no-image-url';
    } else {
      const galleryError = dialog.locator('.album-gallery-bridge__error[role="alert"]');
      await galleryError.waitFor({ state: 'visible', timeout: 20000 });
      const retry = galleryError.locator('[data-retry]');
      await retry.click();
      await galleryError.waitFor({ state: 'visible', timeout: 20000 });
      if (!(await dialog.locator('[data-dialog-close]').isVisible()))
        throw new Error('Gallery mount failure removed the close control after retry');
      result.gallery = 'mount-fail-retry-close';
    }
    await dialog.locator('[data-dialog-close]').click();
    await dialog.waitFor({ state: 'detached' });
    await page.waitForFunction(
      slug => document.activeElement === document.querySelector(`#photo-albums a[href="/${slug}"]`),
      lastSlug,
    );
    result.focus.openerRestored = await last.evaluate(el => el === document.activeElement);
    if (!result.focus.openerRestored)
      throw new Error('Failure-state close did not restore focus to the album opener');
    if (noImageUrl) {
      const unknownPath = new URL('/qa-photo-does-not-exist', page.url()).href;
      await page.goto(unknownPath, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page
        .getByText('Album non trovato.', { exact: true })
        .waitFor({ state: 'visible', timeout: 20000 });
      result.unknownAlbum = { path: new URL(page.url()).pathname, notFound: true };
    }
    return result;
  }

  const photo = dialog.locator('.photo-grid__item').first();
  if (albumCount === 30) {
    const originalViewport = page.viewportSize();
    await page.setViewportSize({ width: 599, height: 700 });
    const resized = await dialog.boundingBox();
    if (
      !resized ||
      resized.x < 0 ||
      resized.y < 0 ||
      resized.x + resized.width > 599 ||
      resized.y + resized.height > 700
    )
      throw new Error(`Open album dialog overflowed after viewport resize: ${JSON.stringify(resized)}`);
    result.resizeWhileOpen = { from: originalViewport, to: { width: 599, height: 700 }, dialog: resized };
    await page.setViewportSize(originalViewport);
    await dialog.waitFor({ state: 'visible' });
  }
  if (await photo.count()) {
    await photo.click();
    const viewer = dialog.locator('.lightbox--open[aria-hidden="false"]');
    await viewer.waitFor({ state: 'visible' });
    if (!(await viewer.evaluate(el => Boolean(el.closest('dialog#photo-atlas-album')))))
      throw new Error('Photo viewer escaped its native dialog');
    await page.screenshot({ path: path.join(outputDir, `${screenshotPrefix}-photo-open.png`) });
    result.screenshots.push(`${screenshotPrefix}-photo-open.png`);
    await page.keyboard.press('Escape');
    await viewer.waitFor({ state: 'detached' });
    if (
      await dialog
        .locator('.photo-grid__item')
        .first()
        .evaluate(el => el !== document.activeElement)
    )
      throw new Error('Photo Escape did not restore focus to its trigger');
    await page.keyboard.press('Escape');
  } else {
    await page.keyboard.press('Escape');
    result.gallery = 'no-photo-entry';
  }
  await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(
    slug => location.pathname === '/fotografia' && !document.querySelector('#photo-atlas-album[open]'),
    lastSlug,
  );
  result.history.push({ action: 'escape-close', path: new URL(page.url()).pathname });
  result.focus.openerConnected = await opener.evaluate(el => el.isConnected);
  result.focus.scrollY = await page.evaluate(() => scrollY);
  await page.waitForFunction(
    slug => document.activeElement === document.querySelector(`#photo-albums a[href="/${slug}"]`),
    lastSlug,
  );
  result.focus.openerRestored = await opener.evaluate(el => el === document.activeElement);
  if (!result.focus.openerConnected || !result.focus.openerRestored)
    throw new Error('Closing album did not restore focus to the catalogue opener');
  if (albumCount > 1) {
    await last.click();
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByRole('button', { name: 'Chiudi album' }).click();
    await dialog.waitFor({ state: 'detached' });
    const nextSlug = expectedSlugs[0];
    await catalog.locator(`a.photo-atlas__print-link[href="/${nextSlug}"]`).click();
    await dialog.waitFor({ state: 'visible' });
    if (new URL(page.url()).pathname !== `/${nextSlug}`)
      throw new Error(`Catalog selection did not update the album URL: ${page.url()}`);
    await page.goBack({ waitUntil: 'domcontentloaded' });
    if (new URL(page.url()).pathname !== '/fotografia') throw new Error('Back did not return to the atlas');
    await page.goForward({ waitUntil: 'domcontentloaded' });
    await dialog.waitFor({ state: 'visible' });
    result.history.push({ action: 'catalog-back-forward', path: new URL(page.url()).pathname });
    await dialog.locator('[data-dialog-close]').click();
    await dialog.waitFor({ state: 'detached' });
  }
  return result;
}

export async function inspectPhotographyOverlays(
  page,
  { albumCount, outputDir, screenshotPrefix, expectCoverFallback = false, dataState = 'ready' },
) {
  const result = { screenshots: [], overlays: {}, series: {}, layout: {}, scroll: {} };
  const originalViewport = page.viewportSize();
  result.interactionViewport = { width: originalViewport.width, height: 320 };
  const overlayPrefix = `${screenshotPrefix}-overlay-${originalViewport.width}x320`;
  const initialDialogs = await page.locator('dialog#photo-atlas-overlay').count();
  requireCheck(initialDialogs === 0, 'Photo atlas overlay must be absent on initial page load');

  const layout = await page.evaluate(() => {
    const chart = document.querySelector('.photo-atlas__chart');
    const rect = chart?.getBoundingClientRect();
    const style = chart ? getComputedStyle(chart) : null;
    const bodyStyle = getComputedStyle(document.body);
    return {
      chartLeft: rect ? Math.round(rect.left) : null,
      chartWidth: rect ? Math.round(rect.width) : null,
      clientWidth: document.documentElement.clientWidth,
      chartMinHeight: rect ? Math.round(rect.height) : null,
      chartBorder: style?.borderTopWidth,
      chartPaddingLeft: style?.paddingLeft,
      personalNavCount: document.querySelectorAll('.personal-nav').length,
      bodyOverflowX: bodyStyle.overflowX,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  requireCheck(
    layout.chartLeft === 0 && layout.chartWidth === layout.clientWidth,
    'Photography chart does not span the viewport',
  );
  requireCheck(
    layout.chartBorder === '0px' && layout.chartMinHeight >= page.viewportSize().height,
    'Photography chart frame/minimum height regressed',
  );
  requireCheck(layout.scrollWidth <= layout.clientWidth, 'Photography page has horizontal overflow');
  result.layout = layout;
  result.screenshots.push(`${screenshotPrefix}-initial.png`);
  await page.screenshot({ path: path.join(outputDir, `${screenshotPrefix}-initial.png`), fullPage: true });

  await page.setViewportSize({ width: originalViewport.width, height: 320 });
  await page.evaluate(() =>
    window.scrollTo(0, Math.max(0, document.documentElement.scrollHeight - window.innerHeight)),
  );
  const menu = page.locator('[data-compass-menu]');
  await menu.focus();
  let baseline = await page.evaluate(() => ({
    scrollY: window.scrollY,
    maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    overflow: document.body.style.overflow,
    paddingRight: document.body.style.paddingRight,
  }));
  requireCheck(
    baseline.scrollY > 0,
    'Photography page did not provide a scrolled position for scroll-lock verification',
  );
  result.scroll.testedFromY = baseline.scrollY;
  await page.keyboard.press('Enter');
  await page.locator(dialogSelector).waitFor({ state: 'visible' });
  const menuOpen = await page.evaluate(() => ({
    scrollY: window.scrollY,
    maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
  }));
  const menuOpenY = menuOpen.scrollY;
  result.scroll.menuOpenY = menuOpenY;
  result.scroll.menuOpenMaxScrollY = menuOpen.maxScrollY;
  requireCheck(
    menuOpenY === Math.min(baseline.scrollY, menuOpen.maxScrollY),
    `Opening Menu moved the page outside its available scroll range (pre-open=${baseline.scrollY}, pre-open-max=${baseline.maxScrollY}, open=${menuOpenY}, open-max=${menuOpen.maxScrollY})`,
  );
  await verifySingleDialog(page);
  const menuLinks = await page
    .locator(`${dialogSelector} nav[aria-label="Navigazione principale"] a`)
    .evaluateAll(links =>
      links.map(link => ({ href: link.getAttribute('href'), current: link.getAttribute('aria-current') })),
    );
  requireCheck(
    menuLinks.some(link => link.href === '/fotografia' && link.current === 'page'),
    'Menu lacks the active Fotografia link',
  );
  requireCheck(
    menuLinks.length === 3 &&
      menuLinks.some(link => link.href === '/software') &&
      menuLinks.some(link => link.href === '/about'),
    'Menu is missing a section link or includes an unexpected destination',
  );
  await page.locator('.photo-atlas__brand').focus();
  const backgroundInert = await page
    .locator(dialogSelector)
    .evaluate(dialog => dialog.contains(document.activeElement));
  requireCheck(backgroundInert, 'Background accepted programmatic focus while a modal dialog was open');
  const menuFocusTrap = await verifyFocusTrap(page, 'menu');
  const menuCapture = await captureOverlay(page, outputDir, `${overlayPrefix}-menu`);
  result.screenshots.push(menuCapture.screenshot);
  result.overlays.menu = {
    links: menuLinks,
    focusTrap: menuFocusTrap,
    theme: menuCapture.theme,
    axeViolations: menuCapture.axeViolations,
  };
  await page.keyboard.press('Escape');
  result.scroll.menuEscape = await verifyClosedState(page, menu, baseline, menuOpenY, 'menu Escape');

  await menu.focus();
  baseline = await page.evaluate(() => ({
    scrollY: window.scrollY,
    maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    overflow: document.body.style.overflow,
    paddingRight: document.body.style.paddingRight,
  }));
  await page.keyboard.press('Enter');
  const backdropMenuOpenY = await page.evaluate(() => window.scrollY);
  requireCheck(
    backdropMenuOpenY === baseline.scrollY,
    `Backdrop menu opening moved the page from ${baseline.scrollY} to ${backdropMenuOpenY}`,
  );
  const menuBounds = await page.locator(dialogSelector).boundingBox();
  requireCheck(menuBounds, 'Menu dialog has no bounds for backdrop interaction');
  const overlayMotion = await page.locator(`${dialogSelector}, ${dialogSelector} *`).evaluateAll(elements =>
    elements.flatMap(el => {
      const style = getComputedStyle(el);
      const durations = [...style.transitionDuration.split(','), ...style.animationDuration.split(',')].map(
        value => Number.parseFloat(value),
      );
      return durations.some(value => value > 0.001)
        ? [
            {
              selector: el.className?.baseVal ?? el.className ?? el.tagName,
              transition: style.transitionDuration,
              animation: style.animationDuration,
            },
          ]
        : [];
    }),
  );
  requireCheck(overlayMotion.length === 0, 'Reduced-motion preference leaves active motion in menu overlay');
  result.overlays.menu.reducedMotionViolations = overlayMotion;
  const backdropPoint =
    menuBounds.y > 8
      ? { x: Math.min(menuBounds.x + 8, page.viewportSize().width - 1), y: 4 }
      : { x: 4, y: Math.min(menuBounds.y + 8, page.viewportSize().height - 1) };
  await page.mouse.click(backdropPoint.x, backdropPoint.y);
  result.scroll.backdrop = await verifyClosedState(page, menu, baseline, backdropMenuOpenY, 'menu backdrop');

  const menuButton = page.locator('[data-compass-menu]');
  await menuButton.click();
  const menuAllSeries = page.locator(`${dialogSelector} [data-all-series]`);
  await menuAllSeries.click();
  await page.locator(`${dialogSelector} [data-series-list]`).waitFor({ state: 'visible' });
  await verifySingleDialog(page);
  if (dataState === 'error') {
    const errorText = await page.locator(`${dialogSelector} [role="status"]`).textContent();
    requireCheck(Boolean(errorText?.trim()), 'Error state is missing from the all-series overlay');
    requireCheck(
      (await page.locator(`${dialogSelector} .photo-atlas__series-list .photo-atlas__select`).count()) === 0,
      'Stale series are visible in the error overlay',
    );
    const errorCapture = await captureOverlay(page, outputDir, `${overlayPrefix}-series-error`);
    result.screenshots.push(errorCapture.screenshot);
    result.overlays.seriesList = {
      errorText: errorText.trim(),
      theme: errorCapture.theme,
      axeViolations: errorCapture.axeViolations,
    };
    const errorMotion = await page.locator(`${dialogSelector}, ${dialogSelector} *`).evaluateAll(elements =>
      elements.flatMap(el => {
        const style = getComputedStyle(el);
        const durations = [...style.transitionDuration.split(','), ...style.animationDuration.split(',')].map(
          value => Number.parseFloat(value),
        );
        return durations.some(value => value > 0.001)
          ? [
              {
                selector: el.className?.baseVal ?? el.className ?? el.tagName,
                transition: style.transitionDuration,
                animation: style.animationDuration,
              },
            ]
          : [];
      }),
    );
    requireCheck(errorMotion.length === 0, 'Reduced-motion preference leaves active motion in error overlay');
    result.overlays.seriesList.reducedMotionViolations = errorMotion;
    await page.locator(`${dialogSelector} [data-dialog-close]`).click();
    result.scroll.errorListClose = await verifyClosedState(
      page,
      menuButton,
      baseline,
      null,
      'error list Chiudi',
    );
    await page.setViewportSize(originalViewport);
    return result;
  }
  const listedSeries = await page
    .locator(`${dialogSelector} .photo-atlas__series-list .photo-atlas__select`)
    .evaluateAll(buttons =>
      buttons.map(button => ({
        slug: button
          .closest('.photo-atlas__marker')
          ?.querySelector('.photo-atlas__album')
          ?.getAttribute('href')
          ?.slice(1),
        title: button.querySelector('.photo-atlas__album-title')?.textContent?.trim() ?? '',
      })),
    );
  const expectedSlugs = browserFixtures.makeAlbumFixtures(albumCount).albums.albums.map(album => album.slug);
  requireCheck(
    JSON.stringify(listedSeries.map(item => item.slug)) === JSON.stringify(expectedSlugs),
    `Series order differs from fixture: ${JSON.stringify(listedSeries.map(item => item.slug))}`,
  );
  const listFocusTrap = await verifyFocusTrap(page, 'series-list');
  const listMotion = await page.locator(`${dialogSelector}, ${dialogSelector} *`).evaluateAll(elements =>
    elements.flatMap(el => {
      const style = getComputedStyle(el);
      const durations = [...style.transitionDuration.split(','), ...style.animationDuration.split(',')].map(
        value => Number.parseFloat(value),
      );
      return durations.some(value => value > 0.001)
        ? [
            {
              selector: el.className?.baseVal ?? el.className ?? el.tagName,
              transition: style.transitionDuration,
              animation: style.animationDuration,
            },
          ]
        : [];
    }),
  );
  requireCheck(
    listMotion.length === 0,
    'Reduced-motion preference leaves active motion in series-list overlay',
  );
  const dialogSize = await page.locator(dialogSelector).evaluate(dialog => ({
    clientHeight: dialog.clientHeight,
    scrollHeight: dialog.scrollHeight,
    closeReachable: (() => {
      const rect = dialog.querySelector('[data-dialog-close]')?.getBoundingClientRect();
      return Boolean(rect && rect.top >= 0 && rect.bottom <= window.innerHeight);
    })(),
  }));
  requireCheck(dialogSize.closeReachable, 'Dialog close control is outside the viewport');
  if (albumCount >= 8)
    requireCheck(
      dialogSize.scrollHeight > dialogSize.clientHeight,
      'Long series list did not become internally scrollable',
    );
  result.overlays.seriesListSize = dialogSize;
  const listCapture = await captureOverlay(page, outputDir, `${overlayPrefix}-series-list`);
  result.screenshots.push(listCapture.screenshot);
  result.series = {
    count: listedSeries.length,
    orderedSlugs: listedSeries.map(item => item.slug),
    titles: listedSeries.map(item => item.title),
  };
  result.overlays.seriesList = {
    focusTrap: listFocusTrap,
    reducedMotionViolations: listMotion,
    theme: listCapture.theme,
    axeViolations: listCapture.axeViolations,
  };

  if (albumCount > 0) {
    await page.locator(`${dialogSelector} .photo-atlas__series-list .photo-atlas__select`).last().click();
    await page.locator(`${dialogSelector} .photo-atlas__panel-cta`).waitFor({ state: 'visible' });
    await verifySingleDialog(page);
    const lastSeries = listedSeries.at(-1);
    const albumCta = page.locator(`${dialogSelector} .photo-atlas__panel-cta`);
    const href = await albumCta.getAttribute('href');
    requireCheck(href === `/${lastSeries.slug}`, `Last album CTA href mismatch: ${href}`);
    if (expectCoverFallback) {
      const fallback = page.locator(`${dialogSelector} .photo-atlas__preview-fallback`);
      await fallback.waitFor({ state: 'visible' });
      requireCheck(
        (await fallback.textContent()).includes('Copertina non disponibile'),
        'Album sheet cover fallback is missing',
      );
      result.overlays.albumFallback = true;
    }
    const albumFocusTrap = await verifyFocusTrap(page, 'album');
    const reducedMotionViolations = await page
      .locator(`${dialogSelector}, ${dialogSelector} *`)
      .evaluateAll(elements =>
        elements.flatMap(el => {
          const style = getComputedStyle(el);
          const durations = [
            ...style.transitionDuration.split(','),
            ...style.animationDuration.split(','),
          ].map(value => Number.parseFloat(value));
          return durations.some(value => value > 0.001)
            ? [
                {
                  selector: el.className?.baseVal ?? el.className ?? el.tagName,
                  transition: style.transitionDuration,
                  animation: style.animationDuration,
                },
              ]
            : [];
        }),
      );
    requireCheck(
      reducedMotionViolations.length === 0,
      'Reduced-motion preference leaves active motion in the album overlay',
    );
    const contentClickTarget = page.locator(`${dialogSelector} .photo-atlas__panel`);
    await contentClickTarget.scrollIntoViewIfNeeded();
    await page.evaluate(
      () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const targetPosition = await contentClickTarget.evaluate(target => {
      const dialog = target.closest('dialog');
      const header = dialog.querySelector('.personal-dialog__header').getBoundingClientRect();
      let rect = target.getBoundingClientRect();
      if (rect.top < header.bottom + 4) dialog.scrollTop += header.bottom + 4 - rect.top;
      rect = target.getBoundingClientRect();
      const x = rect.left + Math.min(8, rect.width / 4);
      const y = Math.max(rect.top + 4, header.bottom + 4);
      return {
        x,
        y,
        visibleInDialog:
          x >= rect.left && x <= rect.right && y >= Math.max(rect.top, header.bottom) && y <= rect.bottom,
        visibleInViewport: x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight,
      };
    });
    requireCheck(
      targetPosition.visibleInDialog && targetPosition.visibleInViewport,
      'Could not position album content inside the visible dialog viewport',
    );
    await page.mouse.click(targetPosition.x, targetPosition.y);
    requireCheck(await page.locator(dialogSelector).isVisible(), 'Clicking album content closed the dialog');
    let next = null;
    if (albumCount > 1) {
      await page.locator(`${dialogSelector} .photo-atlas__next`).click();
      next = {
        title: await page.locator(`${dialogSelector} .photo-atlas__panel h2`).textContent(),
        href: await page.locator(`${dialogSelector} .photo-atlas__panel-cta`).getAttribute('href'),
      };
      requireCheck(next.href !== href, 'Next album did not update the effective album URL');
    } else {
      requireCheck(
        (await page.locator(`${dialogSelector} .photo-atlas__next`).count()) === 0,
        'Next is present for a single album',
      );
    }
    await page.setViewportSize(originalViewport);
    const nominalDialog = await page.locator(dialogSelector).evaluate(dialog => {
      const closeRect = dialog.querySelector('[data-dialog-close]').getBoundingClientRect();
      return {
        width: innerWidth,
        height: innerHeight,
        pageY: window.scrollY,
        maxScrollY: Math.max(0, document.documentElement.scrollHeight - innerHeight),
        closeVisible: closeRect.top >= 0 && closeRect.bottom <= innerHeight,
      };
    });
    requireCheck(nominalDialog.closeVisible, 'Dialog close control is outside the viewport at nominal size');
    await page.setViewportSize({ width: originalViewport.width, height: 320 });
    const shortDialog = await page.locator(dialogSelector).evaluate(dialog => {
      const closeRect = dialog.querySelector('[data-dialog-close]').getBoundingClientRect();
      return {
        pageY: window.scrollY,
        maxScrollY: Math.max(0, document.documentElement.scrollHeight - innerHeight),
        clientHeight: dialog.clientHeight,
        scrollHeight: dialog.scrollHeight,
        closeVisible: closeRect.top >= 0 && closeRect.bottom <= innerHeight,
      };
    });
    requireCheck(shortDialog.closeVisible, 'Dialog close control is unreachable at reduced viewport height');
    if (shortDialog.scrollHeight > shortDialog.clientHeight) {
      await page.locator(dialogSelector).evaluate(el => {
        el.scrollTop = el.scrollHeight;
      });
      await page.locator(`${dialogSelector} [data-dialog-close]`).focus();
      requireCheck(
        await page.locator(`${dialogSelector} [data-dialog-close]`).isVisible(),
        'Dialog close control disappeared while scrolling in short viewport',
      );
      result.overlays.albumContentScrollable = true;
    } else throw new Error('Album sheet did not scroll internally at reduced viewport height');
    const albumCapture = await captureOverlay(page, outputDir, `${overlayPrefix}-album`);
    result.screenshots.push(albumCapture.screenshot);
    result.overlays.album = {
      title: lastSeries.title,
      href,
      focusTrap: albumFocusTrap,
      reducedMotionViolations,
      backgroundInert,
      nominalViewport: nominalDialog,
      shortViewport: shortDialog,
      next,
      theme: albumCapture.theme,
      axeViolations: albumCapture.axeViolations,
    };
    const close = page.locator(`${dialogSelector} [data-dialog-close]`);
    result.overlays.album.viewportResize = {
      preResizeY: result.scroll.testedFromY,
      nominalViewport: nominalDialog,
      shortViewport: shortDialog,
      preCloseY: await page.evaluate(() => window.scrollY),
      preCloseMaxScrollY: await page.evaluate(() =>
        Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
      ),
      expectedCloseY: await page.evaluate(
        maxY => Math.min(maxY, Math.max(0, document.documentElement.scrollHeight - window.innerHeight)),
        baseline.scrollY,
      ),
    };
    await close.click();
    result.scroll.sheetClose = await verifyClosedState(
      page,
      menuButton,
      baseline,
      null,
      'sheet Chiudi dopo resize',
    );
  } else {
    const close = page.locator(`${dialogSelector} [data-dialog-close]`);
    await close.click();
    result.scroll.listClose = await verifyClosedState(page, menuButton, baseline, null, 'list Chiudi');
  }

  await page.setViewportSize(originalViewport);

  return result;
}
