import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const radians = Math.PI / 180;
const mercatorY = (latitude) => Math.log(Math.tan(Math.PI / 4 + latitude * radians / 2));

/** Independent analytic Mercator projection in the atlas frame (not the application's renderer). */
export function oracleMercator([longitude, latitude], bounds, width = 1200) {
  const [west, south, east, north] = bounds;
  if (![longitude, latitude, ...bounds, width].every(Number.isFinite) || !(west < east && south < north) || width <= 0 || Math.abs(latitude) >= 90) return null;
  const scale = width / ((east - west) * radians);
  const frameHeight = (mercatorY(north) - mercatorY(south)) * scale;
  return { x: (longitude - west) * radians * scale, y: (mercatorY(north) - mercatorY(latitude)) * scale, width, height: frameHeight };
}

export async function inspectPhotographyGeography(page, { bounds, expectedSlugs = [], maxVisible = 3 } = {}) {
  await page.evaluate(async () => {
    await document.fonts?.ready;
    const stable = () => {
      const stage = document.querySelector('[data-atlas-stage]')?.getBoundingClientRect();
      const matrix = document.querySelector('.photo-atlas__cartography [data-geographic-layer]')?.getScreenCTM();
      return stage && matrix ? [stage.width, stage.height, matrix.a, matrix.d, matrix.e, matrix.f] : null;
    };
    let previous = null; let consecutive = 0;
    for (let frame = 0; frame < 45 && consecutive < 4; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const next = stable();
      consecutive = next && previous && next.every((value, index) => Math.abs(value - previous[index]) < 0.01) ? consecutive + 1 : 0;
      previous = next;
    }
  });
  const measured = await page.evaluate(() => {
    const chart = document.querySelector('.photo-atlas__chart')?.getBoundingClientRect();
    const stageElement = document.querySelector('[data-atlas-stage]');
    const stage = stageElement?.getBoundingClientRect();
    const stageStyle = stageElement ? getComputedStyle(stageElement) : null;
    const padding = stageStyle ? { top: parseFloat(stageStyle.paddingTop), right: parseFloat(stageStyle.paddingRight), bottom: parseFloat(stageStyle.paddingBottom), left: parseFloat(stageStyle.paddingLeft) } : null;
    const svg = document.querySelector('.photo-atlas__cartography');
    const map = svg?.getBoundingClientRect();
    const matrix = svg?.querySelector('[data-geographic-layer]')?.getScreenCTM();
    const prints = [...document.querySelectorAll('.photo-atlas__routes .photo-atlas__marker')].map((el) => {
      const r = el.getBoundingClientRect();
      return { slug: el.getAttribute('href')?.slice(1), left: r.left - (stage?.left ?? 0), top: r.top - (stage?.top ?? 0), width: r.width, height: r.height };
    });
    const catalogueSlugs = [...document.querySelectorAll('#photo-albums .photo-atlas__print-link[href^="/"]')].map((el) => el.getAttribute('href')?.slice(1)).filter(Boolean);
    return { chartHeightPx: chart?.height ?? 0, viewportHeightPx: innerHeight, stage: stage ? { left: stage.left, top: stage.top, width: stage.width, height: stage.height, padding,
      content: { left: stage.left + padding.left, top: stage.top + padding.top, width: stage.width - padding.left - padding.right, height: stage.height - padding.top - padding.bottom } } : null,
      map: map ? { left: map.left, top: map.top, width: map.width, height: map.height,
        preserveAspectRatio: svg?.getAttribute('preserveAspectRatio'),
        transform: svg?.querySelector('[data-geographic-layer]')?.getAttribute('transform'),
        viewBox: svg?.getAttribute('viewBox'), matrix: matrix ? { a: matrix.a, b: matrix.b, c: matrix.c, d: matrix.d, e: matrix.e, f: matrix.f } : null } : null, prints, catalogueSlugs,
      mapNetworkRequests: performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => {
        try { const resource = new URL(url); return (resource.origin !== location.origin && /(?:tile|mapbox|arcgis|emodnet|naturalearth|opentopomap|carto)/i.test(`${resource.hostname}${resource.pathname}`)) || /\/(?:tiles?|geojson|emodnet|naturalearth)(?:\/|\.|$)/i.test(resource.pathname); }
        catch { return true; }
      }) };
  });
  const pairs = measured.prints.flatMap((a, index) => measured.prints.slice(index + 1).map((b) => ({ a: a.slug, b: b.slug,
    overlap: a.left < b.left + b.width + 8 && a.left + a.width + 8 > b.left && a.top < b.top + b.height + 8 && a.top + a.height + 8 > b.top })));
  const atlasJson = JSON.parse(await readFile(new URL('../../custom/photography/geo/generated/atlas-geometry.json', import.meta.url), 'utf8'));
  const samples = [[15.995779, 43.503363], [15.973481, 43.503119], [15.966319, 43.51081]];
  const geographicAlignmentErrorPx = measured.map?.matrix ? Math.max(...samples.map((coordinate) => {
    const oracle = oracleMercator(coordinate, bounds, atlasJson.frame.width);
    const { a, b, c, d, e, f } = measured.map.matrix;
    const actual = { x: a * oracle.x + c * oracle.y + e, y: b * oracle.x + d * oracle.y + f };
    const [viewBoxX, viewBoxY, viewBoxWidth, viewBoxHeight] = measured.map.viewBox.split(/\s+/).map(Number);
    const outerFit = Math.min(measured.map.width / viewBoxWidth, measured.map.height / viewBoxHeight);
    const innerFit = Math.min(viewBoxWidth / atlasJson.frame.width, viewBoxHeight / atlasJson.frame.height);
    const expected = {
      x: measured.map.left + (measured.map.width - viewBoxWidth * outerFit) / 2
        + (viewBoxX + (viewBoxWidth - atlasJson.frame.width * innerFit) / 2 + oracle.x * innerFit) * outerFit,
      y: measured.map.top + (measured.map.height - viewBoxHeight * outerFit) / 2
        + (viewBoxY + (viewBoxHeight - atlasJson.frame.height * innerFit) / 2 + oracle.y * innerFit) * outerFit,
    };
    return Math.hypot(actual.x - expected.x, actual.y - expected.y);
  })) : null;
  const raw = await readFile(new URL('../../custom/photography/geo/generated/atlas-geometry.json', import.meta.url));
  const sourceHashes = atlasJson.sourceHashes ?? {};
  const svgStageAlignmentErrorPx = measured.stage && measured.map ? Math.max(Math.abs(measured.map.left - measured.stage.left), Math.abs(measured.map.top - measured.stage.top), Math.abs(measured.map.width - measured.stage.width), Math.abs(measured.map.height - measured.stage.height)) : null;
  return { ...measured, coordinateOrigin: 'stage border-box (0,0); SVG and print nav inset 0', svgStageAlignmentErrorPx, geographicAlignmentErrorPx, printCollisions: pairs.filter((pair) => pair.overlap),
    placedSlugs: measured.prints.map((print) => print.slug), sourceHashes,
    geometryHash: createHash('sha256').update(raw).digest('hex'), sampleCoordinates: samples,
    sampleSource: 'Natural Earth ne_10m_coastline.geojson.gz; samples frozen from source coordinates', expectedSlugs,
    catalogueMatchesExpected: JSON.stringify(measured.catalogueSlugs) === JSON.stringify(expectedSlugs),
    printCountWithinLimit: measured.prints.length <= maxVisible };
}
