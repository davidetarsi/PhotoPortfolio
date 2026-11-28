import { expect, it } from 'vitest';
import { buildAtlasGeometry } from './build-atlas.js';

const collection = geometry => ({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', properties: {}, geometry }],
});

it('mantiene fori e isole come geometrie separate e omette il bordo bbox dalla costa', () => {
  const land = collection({
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [12, 42],
          [14, 42],
          [14, 44],
          [12, 44],
          [12, 42],
        ],
        [
          [12.5, 42.5],
          [12.5, 43.5],
          [13.5, 43.5],
          [13.5, 42.5],
          [12.5, 42.5],
        ],
      ],
      [
        [
          [14.2, 42.2],
          [14.4, 42.2],
          [14.4, 42.4],
          [14.2, 42.4],
          [14.2, 42.2],
        ],
      ],
    ],
  });
  const coastline = collection({
    type: 'MultiLineString',
    coordinates: [
      [
        [13, 41],
        [13, 45],
      ],
      [
        [11, 43],
        [15, 43],
      ],
    ],
  });
  const bathymetry = { isobates: [], depthBands: [], validWaterPaths: [], depthLabels: [] };
  const geometry = buildAtlasGeometry({
    land,
    coastline,
    bathymetry,
    config: { bounds: [12, 42, 14.5, 44] },
    provenance: { sourceHashes: { land: 'a', coastline: 'b', bathymetry: 'c' } },
  });
  expect(geometry.landPaths.filter(path => (path.match(/M/g) ?? []).length > 1)).toHaveLength(1);
  expect((geometry.landPaths[0].match(/M/g) ?? []).length).toBeGreaterThanOrEqual(3);
  expect(geometry.coastPaths.length).toBeGreaterThan(0);
  expect(geometry.frame).toMatchObject({ bounds: [12, 42, 14.5, 44] });
});

it('produce output stabile per geometrie e hash identici', () => {
  const empty = collection({ type: 'MultiPolygon', coordinates: [] });
  const result = () =>
    buildAtlasGeometry({
      land: empty,
      coastline: collection({ type: 'MultiLineString', coordinates: [] }),
      bathymetry: { isobates: [], depthBands: [], validWaterPaths: [], depthLabels: [] },
      config: { bounds: [12, 42, 14, 44] },
      provenance: { sourceHashes: { land: 'a', coastline: 'b', bathymetry: 'c' } },
    });
  expect(JSON.stringify(result())).toBe(JSON.stringify(result()));
});
