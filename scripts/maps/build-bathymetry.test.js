import { expect, it } from 'vitest';
import { createAtlasFrame } from '../../custom/photography/geo/projection.js';
import { buildBathymetryLayers } from './build-bathymetry.js';

const frame = createAtlasFrame([12, 42, 14, 44]);
const plane = (elevation, extra = {}) => ({
  columns: 3,
  rows: 3,
  longitudes: [12, 13, 14],
  latitudes: [44, 43, 42],
  elevation,
  datum: 'LAT',
  units: 'm',
  ...extra,
});

it('deriva soltanto soglie presenti e non disegna chiusure del dominio', () => {
  const grid = plane([-10, -30, -50, -10, -30, -50, -10, -30, -50]);
  const out = buildBathymetryLayers({ grid, frame, thresholds: [20, 40, 100] });
  expect(out.isobates.map(item => item.depth)).toEqual([20, 40]);
  expect(out.depthBands.map(item => item.minDepth)).toEqual([20, 40]);
  expect(JSON.stringify(out)).not.toMatch(/NaN|Infinity/);
  expect(out.isobates[0].paths.length).toBeGreaterThan(0);
});

it('colloca la soglia 20 a lon 12.5 e proietta centri cella senza invertire nord e sud', () => {
  const grid = plane([-10, -30, -50, -10, -30, -50, -10, -30, -50]);
  const out = buildBathymetryLayers({ grid, frame, thresholds: [20] });
  const points = out.isobates[0].paths.join(' ');
  const x = (Math.PI / 180) * 0.5 * frame.scale;
  expect(points).toContain(`${x.toFixed(3)}`);
  const y43 =
    (frame.northMercator - Math.log(Math.tan(Math.PI / 4 + (43 * Math.PI) / 180 / 2))) * frame.scale;
  const y42 =
    (frame.northMercator - Math.log(Math.tan(Math.PI / 4 + (42 * Math.PI) / 180 / 2))) * frame.scale;
  expect(points).toContain(`${y42.toFixed(3)}`);
  expect(y43).toBeLessThan(y42);
  expect(Number(points.match(/M300\.000,([\d.-]+)/)?.[1])).toBeLessThan(y42);
});

it('spezza curve e maschera le fasce su NoData e celle terrestri', () => {
  const grid = plane([-10, -30, -50, -10, null, -50, -10, -30, -50]);
  const out = buildBathymetryLayers({
    grid,
    frame,
    thresholds: [20, 40],
    isLand: (lon, lat) => lon >= 13 && lat <= 43,
  });
  expect(out.isobates.every(item => item.paths.every(path => !path.includes('NaN')))).toBe(true);
  expect(out.validWaterPaths.length).toBeLessThan(4);
});

it('non include il footprint di alcuna cella quando un nodo centrale è NoData', () => {
  const grid = plane([-20, -20, -20, -20, null, -20, -20, -20, -20]);
  const out = buildBathymetryLayers({ grid, frame, thresholds: [20] });
  expect(out.validWaterPaths).toEqual([]);
});

it('interpola la soglia in latitudine prima di applicare Mercator', () => {
  const tallFrame = createAtlasFrame([11, 39, 14, 45]);
  const grid = {
    columns: 2,
    rows: 2,
    longitudes: [12, 13],
    latitudes: [44, 40],
    elevation: [-10, -10, -30, -30],
    datum: 'LAT',
    units: 'm',
  };
  const out = buildBathymetryLayers({ grid, frame: tallFrame, thresholds: [20] });
  const expectedY =
    (tallFrame.northMercator - Math.log(Math.tan(Math.PI / 4 + (42 * Math.PI) / 180 / 2))) * tallFrame.scale;
  const pairs = out.isobates[0].paths[0]
    .match(/-?\d+\.\d+,-?\d+\.\d+/g)
    .map(pair => pair.split(',').map(Number));
  expect(pairs.map(point => point[1])).toEqual([expectedY, expectedY].map(value => Number(value.toFixed(3))));
});

it('risolve deterministicamente una cella saddle con quattro intersezioni', () => {
  const grid = {
    columns: 2,
    rows: 2,
    longitudes: [12, 13],
    latitudes: [44, 43],
    elevation: [-10, -30, -30, -10],
    datum: 'LAT',
    units: 'm',
  };
  const out = buildBathymetryLayers({ grid, frame, thresholds: [20] });
  expect(out.isobates[0].paths).toHaveLength(2);
  expect(out.isobates[0].paths.every(path => path.startsWith('M') && path.includes('L'))).toBe(true);
  expect(JSON.stringify(out)).not.toMatch(/NaN|Infinity/);
});

it('gestisce campioni uguali alla soglia senza duplicati degeneri', () => {
  const grid = {
    columns: 2,
    rows: 2,
    longitudes: [12, 13],
    latitudes: [44, 43],
    elevation: [-20, -10, -10, -20],
    datum: 'LAT',
    units: 'm',
  };
  const out = buildBathymetryLayers({ grid, frame, thresholds: [20] });
  expect((out.isobates[0]?.paths ?? []).every(path => path.match(/L/g)?.length === 1)).toBe(true);
  expect(JSON.stringify(out)).not.toMatch(/NaN|Infinity/);
});

it('non inventa linee in un raster costante e rifiuta soglie non valide', () => {
  const grid = plane(Array(9).fill(-25));
  const out = buildBathymetryLayers({ grid, frame, thresholds: [20, 40] });
  expect(out.isobates.every(item => item.paths.length === 0)).toBe(true);
  expect(() => buildBathymetryLayers({ grid, frame, thresholds: [20, 20] })).toThrow();
  expect(() => buildBathymetryLayers({ grid, frame, thresholds: [-1] })).toThrow();
  expect(() => buildBathymetryLayers({ grid, frame, thresholds: [Infinity] })).toThrow();
});

it('scrive le profondità arrotondate solo sull’acqua valida, a passo fisso', () => {
  const grid = plane([-10.6, 5, -50, -10, null, -50.4, -0.3, -30, -50]);
  const isLand = longitude => longitude === 14;
  const out = buildBathymetryLayers({ grid, frame, thresholds: [20], isLand, soundingStride: 1 });
  expect(out.soundings.map(item => item.depth)).toEqual([11, 10, 30]);
  for (const item of out.soundings) {
    expect(Number.isFinite(item.x) && Number.isFinite(item.y)).toBe(true);
    expect(Number.isInteger(item.depth)).toBe(true);
  }
});

it('sfalsa di mezzo passo le righe alterne delle profondità', () => {
  const grid = plane(Array(9).fill(-25));
  const out = buildBathymetryLayers({ grid, frame, thresholds: [20], soundingStride: 2 });
  const columns = out.soundings.map(item => Math.round(item.x));
  // Riga 0: colonne 0 e 2; riga 2: colonna 1.
  expect(out.soundings).toHaveLength(3);
  expect(columns[2]).toBeGreaterThan(columns[0]);
  expect(columns[2]).toBeLessThan(columns[1]);
});
