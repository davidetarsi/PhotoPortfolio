import path from 'node:path';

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

async function verifyFocusTrap(page, overlayName, selector) {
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
    ({ visibilityTolerancePx }) => {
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
    () => location.pathname === '/fotografia' && !document.querySelector('#photo-atlas-album[open]'),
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
