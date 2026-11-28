const GEOMETRY_FIELDS = ['width', 'height', 'a', 'b', 'c', 'd', 'e', 'f'];

export function assertStableGeometry(samples, { requiredFrames = 4, tolerance = 0.01 } = {}) {
  const finalRun = samples.slice(-(requiredFrames + 1));
  if (finalRun.length < requiredFrames + 1)
    return { stable: false, frames: 0, last: finalRun.at(-1) ?? null };
  let previous = null;
  for (const sample of finalRun) {
    const valid = sample && GEOMETRY_FIELDS.every(field => Number.isFinite(sample[field]));
    if (
      !valid ||
      (previous && !GEOMETRY_FIELDS.every(field => Math.abs(sample[field] - previous[field]) < tolerance))
    ) {
      return { stable: false, frames: 0, last: sample ?? null };
    }
    previous = valid ? sample : null;
  }
  return { stable: true, frames: requiredFrames, last: previous };
}

function withDeadline(promise, timeoutMs) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Photography animation-frame sampling timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function waitForPhotographyReadiness(page, viewport, { timeoutMs = 5000, maxFrames = 45 } = {}) {
  const startedAt = Date.now();
  await page
    .waitForFunction(
      expected => {
        const stage = document.querySelector('[data-atlas-stage]');
        const svg = document.querySelector('.photo-atlas__cartography');
        const layer = svg?.querySelector('[data-geographic-layer]');
        const svgBounds = svg?.getBoundingClientRect();
        const matrix = layer?.getScreenCTM?.();
        const theme = document.querySelector('link[rel="stylesheet"][data-custom-theme]');
        const atlas = document.querySelector('.photo-atlas');
        const svgStyle = svg ? getComputedStyle(svg) : null;
        return Boolean(
          stage &&
          svg &&
          layer &&
          svgBounds?.width > 0 &&
          svgBounds?.height > 0 &&
          svgStyle?.display !== 'none' &&
          svgStyle?.visibility !== 'hidden' &&
          Number.parseFloat(svgStyle?.opacity ?? '0') > 0 &&
          matrix &&
          [matrix.a, matrix.d, matrix.e, matrix.f].every(Number.isFinite) &&
          theme?.sheet &&
          !theme.disabled &&
          atlas &&
          getComputedStyle(atlas).getPropertyValue('--personal-text').trim() === '#253238' &&
          getComputedStyle(atlas).getPropertyValue('--atlas-ink').trim() === '#253238' &&
          document.fonts?.status === 'loaded' &&
          innerWidth === expected.width &&
          innerHeight === expected.height,
        );
      },
      viewport,
      { timeout: timeoutMs, polling: 50 },
    )
    .catch(async error => {
      const state = await page.evaluate(() => ({
        stage: Boolean(document.querySelector('[data-atlas-stage]')),
        svg: Boolean(document.querySelector('.photo-atlas__cartography')),
        svgVisible: Boolean(
          document.querySelector('.photo-atlas__cartography')?.getBoundingClientRect().width,
        ),
        layer: Boolean(document.querySelector('.photo-atlas__cartography [data-geographic-layer]')),
        placeholder: document.querySelector('[data-atlas-stage]')?.textContent?.trim() ?? null,
        themeLoaded: Boolean(document.querySelector('link[rel="stylesheet"][data-custom-theme]')?.sheet),
        fontsStatus: document.fonts?.status ?? 'unsupported',
        viewport: { width: innerWidth, height: innerHeight },
      }));
      throw new Error(
        `Photography readiness timed out after ${timeoutMs}ms: ${JSON.stringify(state)} (${error.message})`,
      );
    });
  const samples = await withDeadline(
    page.evaluate(async frameLimit => {
      const sample = () => {
        const stage = document.querySelector('[data-atlas-stage]')?.getBoundingClientRect();
        const matrix = document
          .querySelector('.photo-atlas__cartography [data-geographic-layer]')
          ?.getScreenCTM();
        return stage && matrix
          ? {
              width: stage.width,
              height: stage.height,
              a: matrix.a,
              b: matrix.b,
              c: matrix.c,
              d: matrix.d,
              e: matrix.e,
              f: matrix.f,
            }
          : null;
      };
      const values = [];
      for (let frame = 0; frame < frameLimit; frame += 1) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        values.push(sample());
      }
      return values;
    }, maxFrames),
    2500,
  );
  const geometry = assertStableGeometry(samples);
  if (!geometry.stable)
    throw new Error(
      `Photography geometry did not stabilize within ${maxFrames} frames (elapsed=${Date.now() - startedAt}ms; last=${JSON.stringify(geometry.last)})`,
    );
  const finalState = await page.evaluate(() => ({
    stage: document.querySelector('[data-atlas-stage]')?.getBoundingClientRect().toJSON() ?? null,
    svgPresent: Boolean(document.querySelector('.photo-atlas__cartography')),
    svgVisible: (() => {
      const svg = document.querySelector('.photo-atlas__cartography');
      const style = svg ? getComputedStyle(svg) : null;
      return Boolean(
        svg &&
        style?.display !== 'none' &&
        style?.visibility !== 'hidden' &&
        Number.parseFloat(style?.opacity ?? '0') > 0,
      );
    })(),
    viewport: { width: innerWidth, height: innerHeight },
    fontsStatus: document.fonts?.status ?? 'unsupported',
    themeLoaded: Boolean(document.querySelector('link[rel="stylesheet"][data-custom-theme]')?.sheet),
    themeEnabled: !document.querySelector('link[rel="stylesheet"][data-custom-theme]')?.disabled,
    themeColors: {
      text: getComputedStyle(document.querySelector('.photo-atlas'))
        .getPropertyValue('--personal-text')
        .trim(),
      ink: getComputedStyle(document.querySelector('.photo-atlas')).getPropertyValue('--atlas-ink').trim(),
    },
    svgBounds: document.querySelector('.photo-atlas__cartography')?.getBoundingClientRect().toJSON() ?? null,
    matrix: (() => {
      const matrix = document
        .querySelector('.photo-atlas__cartography [data-geographic-layer]')
        ?.getScreenCTM();
      return matrix ? { a: matrix.a, b: matrix.b, c: matrix.c, d: matrix.d, e: matrix.e, f: matrix.f } : null;
    })(),
  }));
  if (finalState.viewport.width !== viewport.width || finalState.viewport.height !== viewport.height) {
    throw new Error(
      `Photography viewport changed during readiness: expected ${JSON.stringify(viewport)}, found ${JSON.stringify(finalState.viewport)}`,
    );
  }
  const aligned =
    finalState.stage &&
    finalState.svgPresent &&
    finalState.svgBounds &&
    Math.abs(finalState.stage.top) <= 2 &&
    Math.abs(finalState.stage.width - viewport.width) <= 2 &&
    Math.abs(finalState.stage.height - viewport.height) <= 2 &&
    Math.abs(finalState.svgBounds.left - finalState.stage.left) <= 1 &&
    Math.abs(finalState.svgBounds.top - finalState.stage.top) <= 1 &&
    Math.abs(finalState.svgBounds.width - finalState.stage.width) <= 1 &&
    Math.abs(finalState.svgBounds.height - finalState.stage.height) <= 1;
  if (
    !aligned ||
    !finalState.svgVisible ||
    finalState.fontsStatus !== 'loaded' ||
    !finalState.themeLoaded ||
    !finalState.themeEnabled ||
    finalState.themeColors.text !== '#253238' ||
    finalState.themeColors.ink !== '#253238' ||
    !finalState.matrix ||
    !GEOMETRY_FIELDS.slice(2).every(field => Number.isFinite(finalState.matrix[field]))
  ) {
    throw new Error(`Photography final readiness state is incoherent: ${JSON.stringify(finalState)}`);
  }
  return {
    elapsedMs: Date.now() - startedAt,
    stableFrames: geometry.frames,
    geometry: geometry.last,
    ...finalState,
  };
}
