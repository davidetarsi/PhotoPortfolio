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
  await page.waitForFunction(() => {
    const theme = document.querySelector('link[rel="stylesheet"][data-custom-theme]');
    const atlas = document.querySelector('.photo-atlas');
    return Boolean(theme?.sheet && !theme.disabled && atlas
      && getComputedStyle(atlas).getPropertyValue('--personal-text').trim() === '#253238'
      && getComputedStyle(atlas).getPropertyValue('--atlas-ink').trim() === '#253238');
  }, null, { timeout: 5000 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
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
      id, impact, description, help,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    })),
  };
}

async function verifyFocusTrap(page, overlayName) {
  const visibilityTolerancePx = 1;
  const dialog = page.locator(dialogSelector);
  const controls = dialog.locator('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
  const count = await controls.count();
  requireCheck(count >= 2, 'Overlay lacks enough keyboard controls to verify Tab wrapping');
  const first = controls.first();
  const last = controls.last();
  await last.focus();
  await page.keyboard.press('Tab');
  const forwardWrapped = await first.evaluate(el => el === document.activeElement);
  const forwardState = await page.evaluate(visibilityTolerancePx => {
    const active = document.activeElement;
    const currentDialog = document.querySelector('dialog[open]');
    const bounds = currentDialog?.getBoundingClientRect();
    const rect = active?.getBoundingClientRect();
    return {
      inside: Boolean(currentDialog && currentDialog.contains(active)),
      visible: Boolean(bounds && rect && rect.top >= bounds.top - visibilityTolerancePx && rect.bottom <= bounds.bottom + visibilityTolerancePx && rect.top >= -visibilityTolerancePx && rect.bottom <= innerHeight + visibilityTolerancePx),
      id: active?.id, tag: active?.tagName,
      text: active?.textContent?.trim().slice(0, 80),
      rect: rect ? { top: rect.top, bottom: rect.bottom } : null,
      dialog: bounds ? { top: bounds.top, bottom: bounds.bottom } : null,
      scrollTop: currentDialog?.scrollTop, scrollHeight: currentDialog?.scrollHeight, clientHeight: currentDialog?.clientHeight,
      visibilityTolerancePx,
    };
  }, visibilityTolerancePx);
  await dialog.evaluate(el => { el.scrollTop = 0; });
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  const reverseWrapped = await last.evaluate(el => el === document.activeElement);
  const reverseState = await page.evaluate(visibilityTolerancePx => {
    const active = document.activeElement;
    const currentDialog = document.querySelector('dialog[open]');
    const bounds = currentDialog?.getBoundingClientRect();
    const rect = active?.getBoundingClientRect();
    return {
      inside: Boolean(currentDialog && currentDialog.contains(active)),
      visible: Boolean(bounds && rect && rect.top >= bounds.top - visibilityTolerancePx && rect.bottom <= bounds.bottom + visibilityTolerancePx && rect.top >= -visibilityTolerancePx && rect.bottom <= innerHeight + visibilityTolerancePx),
      id: active?.id, tag: active?.tagName,
      text: active?.textContent?.trim().slice(0, 80),
      rect: rect ? { top: rect.top, bottom: rect.bottom } : null,
      dialog: bounds ? { top: bounds.top, bottom: bounds.bottom } : null,
      scrollTop: currentDialog?.scrollTop, scrollHeight: currentDialog?.scrollHeight, clientHeight: currentDialog?.clientHeight,
      visibilityTolerancePx,
    };
  }, visibilityTolerancePx);
  requireCheck(forwardState.inside && forwardState.visible && reverseState.inside && reverseState.visible, `${overlayName}: Tab/Shift+Tab escaped or focused an invisible control (forward=${JSON.stringify(forwardState)}, reverse=${JSON.stringify(reverseState)})`);
  await dialog.evaluate(el => { el.scrollTop = 0; });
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
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const state = await page.evaluate(() => ({
    scrollY: window.scrollY,
    maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    overflow: document.body.style.overflow,
    paddingRight: document.body.style.paddingRight,
  }));
  requireCheck(focusRestored, 'Photography overlay did not restore focus to its opener');
  const expectedScrollY = Math.min(baseline.scrollY, state.maxScrollY);
  requireCheck(state.scrollY === expectedScrollY, `Scroll position changed at ${stage} (pre-open=${baseline.scrollY}, open=${openY}, immediately-after-close=${immediate.scrollY}, settled=${state.scrollY}, maxScrollY=${state.maxScrollY}, expected=${expectedScrollY})`);
  requireCheck(state.overflow === baseline.overflow && state.paddingRight === baseline.paddingRight, 'Body scroll styles were not restored');
  return { focusRestored, immediate, ...state };
}

export async function inspectPhotographyOverlays(page, {
  albumCount,
  outputDir,
  screenshotPrefix,
  expectCoverFallback = false,
  dataState = 'ready',
}) {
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
  requireCheck(layout.chartLeft === 0 && layout.chartWidth === layout.clientWidth, 'Photography chart does not span the viewport');
  requireCheck(layout.chartBorder === '0px' && layout.chartMinHeight >= page.viewportSize().height, 'Photography chart frame/minimum height regressed');
  requireCheck(layout.scrollWidth <= layout.clientWidth, 'Photography page has horizontal overflow');
  result.layout = layout;
  result.screenshots.push(`${screenshotPrefix}-initial.png`);
  await page.screenshot({ path: path.join(outputDir, `${screenshotPrefix}-initial.png`), fullPage: true });

  await page.setViewportSize({ width: originalViewport.width, height: 320 });
  await page.evaluate(() => window.scrollTo(0, Math.max(0, document.documentElement.scrollHeight - window.innerHeight)));
  const menu = page.locator('[data-compass-menu]');
  await menu.focus();
  let baseline = await page.evaluate(() => ({
    scrollY: window.scrollY,
    maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    overflow: document.body.style.overflow,
    paddingRight: document.body.style.paddingRight,
  }));
  requireCheck(baseline.scrollY > 0, 'Photography page did not provide a scrolled position for scroll-lock verification');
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
  requireCheck(menuOpenY === Math.min(baseline.scrollY, menuOpen.maxScrollY), `Opening Menu moved the page outside its available scroll range (pre-open=${baseline.scrollY}, pre-open-max=${baseline.maxScrollY}, open=${menuOpenY}, open-max=${menuOpen.maxScrollY})`);
  await verifySingleDialog(page);
  const menuLinks = await page.locator(`${dialogSelector} nav[aria-label="Navigazione principale"] a`).evaluateAll(links => links.map(link => ({ href: link.getAttribute('href'), current: link.getAttribute('aria-current') })));
  requireCheck(menuLinks.some(link => link.href === '/fotografia' && link.current === 'page'), 'Menu lacks the active Fotografia link');
  requireCheck(menuLinks.length === 3 && menuLinks.some(link => link.href === '/software') && menuLinks.some(link => link.href === '/about'), 'Menu is missing a section link or includes an unexpected destination');
  await page.locator('.photo-atlas__brand').focus();
  const backgroundInert = await page.locator(dialogSelector).evaluate(dialog => dialog.contains(document.activeElement));
  requireCheck(backgroundInert, 'Background accepted programmatic focus while a modal dialog was open');
  const menuFocusTrap = await verifyFocusTrap(page, 'menu');
  const menuCapture = await captureOverlay(page, outputDir, `${overlayPrefix}-menu`);
  result.screenshots.push(menuCapture.screenshot);
  result.overlays.menu = { links: menuLinks, focusTrap: menuFocusTrap, theme: menuCapture.theme, axeViolations: menuCapture.axeViolations };
  await page.keyboard.press('Escape');
  result.scroll.menuEscape = await verifyClosedState(page, menu, baseline, menuOpenY, 'menu Escape');

  await menu.focus();
  baseline = await page.evaluate(() => ({ scrollY: window.scrollY, maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight), overflow: document.body.style.overflow, paddingRight: document.body.style.paddingRight }));
  await page.keyboard.press('Enter');
  const backdropMenuOpenY = await page.evaluate(() => window.scrollY);
  requireCheck(backdropMenuOpenY === baseline.scrollY, `Backdrop menu opening moved the page from ${baseline.scrollY} to ${backdropMenuOpenY}`);
  const menuBounds = await page.locator(dialogSelector).boundingBox();
  requireCheck(menuBounds, 'Menu dialog has no bounds for backdrop interaction');
  const overlayMotion = await page.locator(`${dialogSelector}, ${dialogSelector} *`).evaluateAll(elements => elements.flatMap(el => {
    const style = getComputedStyle(el);
    const durations = [...style.transitionDuration.split(','), ...style.animationDuration.split(',')].map(value => Number.parseFloat(value));
    return durations.some(value => value > 0.001) ? [{ selector: el.className?.baseVal ?? el.className ?? el.tagName, transition: style.transitionDuration, animation: style.animationDuration }] : [];
  }));
  requireCheck(overlayMotion.length === 0, 'Reduced-motion preference leaves active motion in menu overlay');
  result.overlays.menu.reducedMotionViolations = overlayMotion;
  const backdropPoint = menuBounds.y > 8 ? { x: Math.min(menuBounds.x + 8, page.viewportSize().width - 1), y: 4 } : { x: 4, y: Math.min(menuBounds.y + 8, page.viewportSize().height - 1) };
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
    requireCheck(await page.locator(`${dialogSelector} .photo-atlas__series-list .photo-atlas__select`).count() === 0, 'Stale series are visible in the error overlay');
    const errorCapture = await captureOverlay(page, outputDir, `${overlayPrefix}-series-error`);
    result.screenshots.push(errorCapture.screenshot);
    result.overlays.seriesList = { errorText: errorText.trim(), theme: errorCapture.theme, axeViolations: errorCapture.axeViolations };
    const errorMotion = await page.locator(`${dialogSelector}, ${dialogSelector} *`).evaluateAll(elements => elements.flatMap(el => {
      const style = getComputedStyle(el);
      const durations = [...style.transitionDuration.split(','), ...style.animationDuration.split(',')].map(value => Number.parseFloat(value));
      return durations.some(value => value > 0.001) ? [{ selector: el.className?.baseVal ?? el.className ?? el.tagName, transition: style.transitionDuration, animation: style.animationDuration }] : [];
    }));
    requireCheck(errorMotion.length === 0, 'Reduced-motion preference leaves active motion in error overlay');
    result.overlays.seriesList.reducedMotionViolations = errorMotion;
    await page.locator(`${dialogSelector} [data-dialog-close]`).click();
    result.scroll.errorListClose = await verifyClosedState(page, menuButton, baseline, null, 'error list Chiudi');
    await page.setViewportSize(originalViewport);
    return result;
  }
  const listedSeries = await page.locator(`${dialogSelector} .photo-atlas__series-list .photo-atlas__select`).evaluateAll(buttons => buttons.map(button => ({
    slug: button.closest('.photo-atlas__marker')?.querySelector('.photo-atlas__album')?.getAttribute('href')?.slice(1),
    title: button.querySelector('.photo-atlas__album-title')?.textContent?.trim() ?? '',
  })));
  const expectedSlugs = browserFixtures.makeAlbumFixtures(albumCount).albums.albums.map(album => album.slug);
  requireCheck(JSON.stringify(listedSeries.map(item => item.slug)) === JSON.stringify(expectedSlugs), `Series order differs from fixture: ${JSON.stringify(listedSeries.map(item => item.slug))}`);
  const listFocusTrap = await verifyFocusTrap(page, 'series-list');
  const listMotion = await page.locator(`${dialogSelector}, ${dialogSelector} *`).evaluateAll(elements => elements.flatMap(el => {
    const style = getComputedStyle(el);
    const durations = [...style.transitionDuration.split(','), ...style.animationDuration.split(',')].map(value => Number.parseFloat(value));
    return durations.some(value => value > 0.001) ? [{ selector: el.className?.baseVal ?? el.className ?? el.tagName, transition: style.transitionDuration, animation: style.animationDuration }] : [];
  }));
  requireCheck(listMotion.length === 0, 'Reduced-motion preference leaves active motion in series-list overlay');
  const dialogSize = await page.locator(dialogSelector).evaluate(dialog => ({
    clientHeight: dialog.clientHeight,
    scrollHeight: dialog.scrollHeight,
    closeReachable: (() => {
      const rect = dialog.querySelector('[data-dialog-close]')?.getBoundingClientRect();
      return Boolean(rect && rect.top >= 0 && rect.bottom <= window.innerHeight);
    })(),
  }));
  requireCheck(dialogSize.closeReachable, 'Dialog close control is outside the viewport');
  if (albumCount >= 8) requireCheck(dialogSize.scrollHeight > dialogSize.clientHeight, 'Long series list did not become internally scrollable');
  result.overlays.seriesListSize = dialogSize;
  const listCapture = await captureOverlay(page, outputDir, `${overlayPrefix}-series-list`);
  result.screenshots.push(listCapture.screenshot);
  result.series = { count: listedSeries.length, orderedSlugs: listedSeries.map(item => item.slug), titles: listedSeries.map(item => item.title) };
  result.overlays.seriesList = { focusTrap: listFocusTrap, reducedMotionViolations: listMotion, theme: listCapture.theme, axeViolations: listCapture.axeViolations };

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
      requireCheck((await fallback.textContent()).includes('Copertina non disponibile'), 'Album sheet cover fallback is missing');
      result.overlays.albumFallback = true;
    }
    const albumFocusTrap = await verifyFocusTrap(page, 'album');
    const reducedMotionViolations = await page.locator(`${dialogSelector}, ${dialogSelector} *`).evaluateAll(elements => elements.flatMap(el => {
      const style = getComputedStyle(el);
      const durations = [...style.transitionDuration.split(','), ...style.animationDuration.split(',')].map(value => Number.parseFloat(value));
      return durations.some(value => value > 0.001) ? [{ selector: el.className?.baseVal ?? el.className ?? el.tagName, transition: style.transitionDuration, animation: style.animationDuration }] : [];
    }));
    requireCheck(reducedMotionViolations.length === 0, 'Reduced-motion preference leaves active motion in the album overlay');
    const contentClickTarget = page.locator(`${dialogSelector} .photo-atlas__panel`);
    await contentClickTarget.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const targetPosition = await contentClickTarget.evaluate(target => {
      const dialog = target.closest('dialog');
      const header = dialog.querySelector('.personal-dialog__header').getBoundingClientRect();
      let rect = target.getBoundingClientRect();
      if (rect.top < header.bottom + 4) dialog.scrollTop += header.bottom + 4 - rect.top;
      rect = target.getBoundingClientRect();
      const x = rect.left + Math.min(8, rect.width / 4);
      const y = Math.max(rect.top + 4, header.bottom + 4);
      return {
        x, y,
        visibleInDialog: x >= rect.left && x <= rect.right && y >= Math.max(rect.top, header.bottom) && y <= rect.bottom,
        visibleInViewport: x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight,
      };
    });
    requireCheck(targetPosition.visibleInDialog && targetPosition.visibleInViewport, 'Could not position album content inside the visible dialog viewport');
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
      requireCheck(await page.locator(`${dialogSelector} .photo-atlas__next`).count() === 0, 'Next is present for a single album');
    }
    await page.setViewportSize(originalViewport);
    const nominalDialog = await page.locator(dialogSelector).evaluate(dialog => {
      const closeRect = dialog.querySelector('[data-dialog-close]').getBoundingClientRect();
      return {
        width: innerWidth, height: innerHeight,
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
      await page.locator(dialogSelector).evaluate(el => { el.scrollTop = el.scrollHeight; });
      await page.locator(`${dialogSelector} [data-dialog-close]`).focus();
      requireCheck(await page.locator(`${dialogSelector} [data-dialog-close]`).isVisible(), 'Dialog close control disappeared while scrolling in short viewport');
      result.overlays.albumContentScrollable = true;
    } else throw new Error('Album sheet did not scroll internally at reduced viewport height');
    const albumCapture = await captureOverlay(page, outputDir, `${overlayPrefix}-album`);
    result.screenshots.push(albumCapture.screenshot);
    result.overlays.album = { title: lastSeries.title, href, focusTrap: albumFocusTrap, reducedMotionViolations, backgroundInert, nominalViewport: nominalDialog, shortViewport: shortDialog, next, theme: albumCapture.theme, axeViolations: albumCapture.axeViolations };
    const close = page.locator(`${dialogSelector} [data-dialog-close]`);
    result.overlays.album.viewportResize = {
      preResizeY: result.scroll.testedFromY,
      nominalViewport: nominalDialog,
      shortViewport: shortDialog,
      preCloseY: await page.evaluate(() => window.scrollY),
      preCloseMaxScrollY: await page.evaluate(() => Math.max(0, document.documentElement.scrollHeight - window.innerHeight)),
      expectedCloseY: await page.evaluate(maxY => Math.min(maxY, Math.max(0, document.documentElement.scrollHeight - window.innerHeight)), baseline.scrollY),
    };
    await close.click();
    result.scroll.sheetClose = await verifyClosedState(page, menuButton, baseline, null, 'sheet Chiudi dopo resize');
  } else {
    const close = page.locator(`${dialogSelector} [data-dialog-close]`);
    await close.click();
    result.scroll.listClose = await verifyClosedState(page, menuButton, baseline, null, 'list Chiudi');
  }

  await page.setViewportSize(originalViewport);

  return result;
}
