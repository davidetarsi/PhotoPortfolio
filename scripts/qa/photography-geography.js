import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const radians = Math.PI / 180;
const mercatorY = latitude => Math.log(Math.tan(Math.PI / 4 + (latitude * radians) / 2));

/** Independent analytic Mercator projection in the atlas frame (not the application's renderer). */
export function oracleMercator([longitude, latitude], bounds, width = 1200) {
  const [west, south, east, north] = bounds;
  if (
    ![longitude, latitude, ...bounds, width].every(Number.isFinite) ||
    !(west < east && south < north) ||
    width <= 0 ||
    Math.abs(latitude) >= 90
  )
    return null;
  const scale = width / ((east - west) * radians);
  const frameHeight = (mercatorY(north) - mercatorY(south)) * scale;
  return {
    x: (longitude - west) * radians * scale,
    y: (mercatorY(north) - mercatorY(latitude)) * scale,
    width,
    height: frameHeight,
  };
}

export async function inspectPhotographyGeography(page, { bounds, expectedSlugs = [], maxVisible = 3 } = {}) {
  const measured = await page.evaluate(() => {
    const chart = document.querySelector('.photo-atlas__chart')?.getBoundingClientRect();
    const stageElement = document.querySelector('[data-atlas-stage]');
    const stage = stageElement?.getBoundingClientRect();
    const stageStyle = stageElement ? getComputedStyle(stageElement) : null;
    const padding = stageStyle
      ? {
          top: parseFloat(stageStyle.paddingTop),
          right: parseFloat(stageStyle.paddingRight),
          bottom: parseFloat(stageStyle.paddingBottom),
          left: parseFloat(stageStyle.paddingLeft),
        }
      : null;
    const svg = document.querySelector('.photo-atlas__cartography');
    const map = svg?.getBoundingClientRect();
    const matrix = svg?.querySelector('[data-geographic-layer]')?.getScreenCTM();
    const screenBounds = elements => {
      const boxes = [...elements].flatMap(element => {
        const rect = element.getBBox();
        const transform = element.getScreenCTM();
        if (!transform || rect.width <= 0 || rect.height <= 0) return [];
        return [
          [rect.x, rect.y],
          [rect.x + rect.width, rect.y],
          [rect.x, rect.y + rect.height],
          [rect.x + rect.width, rect.y + rect.height],
        ].map(([x, y]) => ({
          x: transform.a * x + transform.c * y + transform.e,
          y: transform.b * x + transform.d * y + transform.f,
        }));
      });
      if (!boxes.length) return null;
      const left = Math.min(...boxes.map(point => point.x));
      const right = Math.max(...boxes.map(point => point.x));
      const top = Math.min(...boxes.map(point => point.y));
      const bottom = Math.max(...boxes.map(point => point.y));
      return {
        left,
        top,
        right,
        bottom,
        width: right - left,
        height: bottom - top,
        viewportWidthPct: ((right - left) / innerWidth) * 100,
        viewportHeightPct: ((bottom - top) / innerHeight) * 100,
      };
    };
    const artwork = svg
      ? {
          coast: {
            elements: svg.querySelectorAll('.photo-atlas__coast').length,
            bounds: screenBounds(svg.querySelectorAll('.photo-atlas__coast')),
          },
          land: {
            elements: svg.querySelectorAll('.photo-atlas__land path').length,
            bounds: screenBounds(svg.querySelectorAll('.photo-atlas__land path')),
          },
          contours: {
            elements: svg.querySelectorAll('.photo-atlas__contour').length,
            bounds: screenBounds(svg.querySelectorAll('.photo-atlas__contour')),
          },
          depthBands: {
            elements: svg.querySelectorAll('.photo-atlas__depth-band').length,
            bounds: screenBounds(svg.querySelectorAll('.photo-atlas__depth-band')),
          },
        }
      : null;
    const prints = [...document.querySelectorAll('.photo-atlas__routes .photo-atlas__marker')].map(el => {
      const r = el.getBoundingClientRect();
      return {
        slug: el.getAttribute('href')?.slice(1),
        left: r.left - (stage?.left ?? 0),
        top: r.top - (stage?.top ?? 0),
        width: r.width,
        height: r.height,
      };
    });
    const boundsOf = selector => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return rect
        ? {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
          }
        : null;
    };
    const footer = boundsOf('[data-atlas-footer]');
    const catalogueLink = boundsOf('[data-atlas-footer] [data-all-series]');
    // The sources sit in the site footer, below the catalogue; the chart footer row holds
    // the catalogue link and the Menu.
    const attribution = boundsOf('#site-footer .photo-atlas__attribution summary');
    const compass = boundsOf('[data-atlas-footer] [data-compass-menu]');
    const attributionOpen = document.querySelector('#site-footer .photo-atlas__attribution')?.open ?? null;
    const catalogueSlugs = [...document.querySelectorAll('#photo-albums .photo-atlas__print-link[href^="/"]')]
      .map(el => el.getAttribute('href')?.slice(1))
      .filter(Boolean);
    return {
      chartHeightPx: chart?.height ?? 0,
      viewportHeightPx: innerHeight,
      stage: stage
        ? {
            left: stage.left,
            top: stage.top,
            width: stage.width,
            height: stage.height,
            padding,
            content: {
              left: stage.left + padding.left,
              top: stage.top + padding.top,
              width: stage.width - padding.left - padding.right,
              height: stage.height - padding.top - padding.bottom,
            },
          }
        : null,
      footer,
      catalogueLink,
      attribution,
      compass,
      attributionOpen,
      map: map
        ? {
            left: map.left,
            top: map.top,
            width: map.width,
            height: map.height,
            preserveAspectRatio: svg?.getAttribute('preserveAspectRatio'),
            transform: svg?.querySelector('[data-geographic-layer]')?.getAttribute('transform'),
            viewBox: svg?.getAttribute('viewBox'),
            matrix: matrix
              ? { a: matrix.a, b: matrix.b, c: matrix.c, d: matrix.d, e: matrix.e, f: matrix.f }
              : null,
          }
        : null,
      artwork,
      prints,
      catalogueSlugs,
      mapNetworkRequests: performance
        .getEntriesByType('resource')
        .map(entry => entry.name)
        .filter(url => {
          try {
            const resource = new URL(url);
            return (
              (resource.origin !== location.origin &&
                /(?:tile|mapbox|arcgis|emodnet|naturalearth|opentopomap|carto)/i.test(
                  `${resource.hostname}${resource.pathname}`,
                )) ||
              /\/(?:tiles?|geojson|emodnet|naturalearth)(?:\/|\.|$)/i.test(resource.pathname)
            );
          } catch {
            return true;
          }
        }),
    };
  });
  const pairs = measured.prints.flatMap((a, index) =>
    measured.prints.slice(index + 1).map(b => ({
      a: a.slug,
      b: b.slug,
      overlap:
        a.left < b.left + b.width + 8 &&
        a.left + a.width + 8 > b.left &&
        a.top < b.top + b.height + 8 &&
        a.top + a.height + 8 > b.top,
    })),
  );
  const atlasJson = JSON.parse(
    await readFile(
      new URL('../../custom/photography/geo/generated/atlas-geometry.json', import.meta.url),
      'utf8',
    ),
  );
  const samples = [
    [15.995779, 43.503363],
    [15.973481, 43.503119],
    [15.966319, 43.51081],
  ];
  const focusOracle = oracleMercator([13.9, 43.82], bounds, atlasJson.frame.width);
  const geographicAlignmentErrorPx = measured.map?.matrix
    ? Math.max(
        ...samples.map(coordinate => {
          const oracle = oracleMercator(coordinate, bounds, atlasJson.frame.width);
          const { a, b, c, d, e, f } = measured.map.matrix;
          const actual = { x: a * oracle.x + c * oracle.y + e, y: b * oracle.x + d * oracle.y + f };
          const fit = Math.min(
            measured.stage.width / atlasJson.frame.width,
            measured.stage.height / atlasJson.frame.height,
          );
          const expectedScale = fit * 2;
          const expected = {
            x: measured.stage.left + measured.stage.width / 2 + (oracle.x - focusOracle.x) * expectedScale,
            y: measured.stage.top + measured.stage.height / 2 + (oracle.y - focusOracle.y) * expectedScale,
          };
          return Math.hypot(actual.x - expected.x, actual.y - expected.y);
        }),
      )
    : null;
  const raw = await readFile(
    new URL('../../custom/photography/geo/generated/atlas-geometry.json', import.meta.url),
  );
  const sourceHashes = atlasJson.sourceHashes ?? {};
  const svgStageAlignmentErrorPx =
    measured.stage && measured.map
      ? Math.max(
          Math.abs(measured.map.left - measured.stage.left),
          Math.abs(measured.map.top - measured.stage.top),
          Math.abs(measured.map.width - measured.stage.width),
          Math.abs(measured.map.height - measured.stage.height),
        )
      : null;
  const mapMatrix = measured.map?.matrix;
  const uniformCtm = Boolean(
    mapMatrix &&
    Math.abs(mapMatrix.a - mapMatrix.d) < 0.00001 &&
    Math.abs(mapMatrix.b) < 0.00001 &&
    Math.abs(mapMatrix.c) < 0.00001,
  );
  return {
    ...measured,
    uniformCtm,
    coordinateOrigin: 'stage border-box (0,0); SVG and print nav inset 0',
    svgStageAlignmentErrorPx,
    geographicAlignmentErrorPx,
    printCollisions: pairs.filter(pair => pair.overlap),
    placedSlugs: measured.prints.map(print => print.slug),
    sourceHashes,
    sourceCoverage: {
      bounds: atlasJson.frame.bounds,
      framePx: { width: atlasJson.frame.width, height: atlasJson.frame.height },
      coastPathParts: atlasJson.coastPaths.length,
      isobateLayers: atlasJson.isobates.length,
      isobatePathParts: atlasJson.isobates.reduce((total, layer) => total + layer.paths.length, 0),
      depthBandLayers: atlasJson.depthBands.length,
      depthBandPathParts: atlasJson.depthBands.reduce((total, band) => total + band.paths.length, 0),
    },
    geometryHash: createHash('sha256').update(raw).digest('hex'),
    sampleCoordinates: samples,
    sampleSource: 'Natural Earth ne_10m_coastline.geojson.gz; samples frozen from source coordinates',
    expectedSlugs,
    catalogueMatchesExpected: JSON.stringify(measured.catalogueSlugs) === JSON.stringify(expectedSlugs),
    footerLayoutValid: Boolean(
      measured.footer &&
      measured.catalogueLink &&
      measured.attribution &&
      measured.compass &&
      measured.catalogueLink.height >= 44 &&
      measured.attribution.height >= 44 &&
      measured.compass.height >= 44 &&
      Math.abs(
        measured.catalogueLink.top +
          measured.catalogueLink.height / 2 -
          (measured.compass.top + measured.compass.height / 2),
      ) < 2 &&
      measured.catalogueLink.right <= measured.compass.left + 1 &&
      measured.compass.bottom <= measured.footer.bottom + 1 &&
      measured.attribution.top >= measured.footer.bottom &&
      measured.attributionOpen === false,
    ),
    printCountWithinLimit: measured.prints.length <= maxVisible,
  };
}
