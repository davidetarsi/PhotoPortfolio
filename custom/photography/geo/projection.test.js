import { expect, it } from 'vitest';
import { createAtlasFrame, projectPosition, fitAtlasViewport } from './projection.js';

it('mantiene Mercator e una scala uniforme', () => {
  const frame = createAtlasFrame([12, 42, 15, 45], 1200);
  const mercatorOracle = latitude => Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360));
  expect(projectPosition([12, 45], frame)).toEqual({ x: 0, y: 0 });
  expect(projectPosition([13.5, 43.5], frame).y).toBeCloseTo(
    ((mercatorOracle(45) - mercatorOracle(43.5)) * 1200) / ((3 * Math.PI) / 180),
    8,
  );
  expect(projectPosition([43.5, 13.5], frame)).toBeNull();
  const viewport = fitAtlasViewport({ width: 390, height: 600 }, frame);
  expect(viewport.width).toBe(390);
  expect(viewport.height).toBe(600);
  expect(viewport.scale).toBe(Math.min(390 / frame.width, 600 / frame.height));
  expect(viewport.offsetX).toBeCloseTo((390 - frame.width * viewport.scale) / 2);
  expect(() => createAtlasFrame([15, 42, 12, 45])).toThrow(TypeError);
});

it('rifiuta bounds e larghezze non validi senza mutare gli input', () => {
  const bounds = [11.5, 42, 16, 45];
  const snapshot = [...bounds];
  for (const invalid of [
    undefined,
    [],
    [11, 42, 16],
    ['11', 42, 16, 45],
    [NaN, 42, 16, 45],
    [11, 42, Infinity, 45],
    [11, -86, 16, 45],
    [11, 42, 16, 85],
    [170, 42, -170, 45],
    [11, 42, 191, 45],
    [11, 42, 11, 45],
    [11, 42, 16, 42],
  ]) {
    expect(() => createAtlasFrame(invalid)).toThrow(TypeError);
  }
  for (const width of [0, -1, NaN, Infinity, '1200'])
    expect(() => createAtlasFrame(bounds, width)).toThrow(TypeError);
  createAtlasFrame(bounds);
  expect(bounds).toEqual(snapshot);
});

it('include i confini geografici e rifiuta coordinate non valide o fuori area', () => {
  const frame = createAtlasFrame([11.5, 42, 16, 45]);
  expect(projectPosition([11.5, 42], frame)).not.toBeNull();
  expect(projectPosition([16, 45], frame)).not.toBeNull();
  for (const position of [
    null,
    [],
    [12],
    ['12', 43],
    [NaN, 43],
    [12, Infinity],
    [10, 43],
    [12, 46],
    [181, 43],
    [12, 86],
  ]) {
    expect(projectPosition(position, frame)).toBeNull();
  }
});

it('rifiuta frame costruiti con bounds malformati', () => {
  const frame = createAtlasFrame([11.5, 42, 16, 45]);
  for (const bounds of [
    [NaN, 42, 16, 45],
    ['11.5', 42, 16, 45],
    [16, 42, 11.5, 45],
  ]) {
    expect(() => projectPosition([12, 43], { ...frame, bounds })).toThrow(TypeError);
  }
});

it('rifiuta campi derivati del frame alterati oltre il margine di arrotondamento', () => {
  const frame = createAtlasFrame([11.5, 42, 16, 45]);
  const invalidFrames = [
    { ...frame, height: frame.height + 1 },
    { ...frame, westRad: frame.westRad + 0.01 },
    { ...frame, northMercator: frame.northMercator + 0.01 },
    { ...frame, scale: frame.scale + 1 },
  ];

  for (const invalidFrame of invalidFrames) {
    expect(() => fitAtlasViewport({ width: 390, height: 600 }, invalidFrame)).toThrow(TypeError);
  }
});

it('adatta al viewport centrando il frame e rifiuta misure non valide', () => {
  const frame = createAtlasFrame([11.5, 42, 16, 45]);
  for (const viewport of [
    null,
    {},
    { width: 0, height: 100 },
    { width: 100, height: 0 },
    { width: NaN, height: 100 },
    { width: 100, height: Infinity },
    { width: '390', height: 600 },
  ]) {
    expect(fitAtlasViewport(viewport, frame)).toBeNull();
  }
  expect(() => fitAtlasViewport({ width: 100, height: 100 }, null)).toThrow(TypeError);
});

it('ingrandisce uniformemente la vista attorno al focus geografico e conserva il fit predefinito', () => {
  const frame = createAtlasFrame([11.5, 42, 16, 45]);
  const viewport = { width: 390, height: 600 };
  const fit = fitAtlasViewport(viewport, frame);
  const focused = fitAtlasViewport(viewport, frame, { zoom: 2, focus: [13.5, 43.62] });
  const focusPoint = projectPosition([13.5, 43.62], frame);

  expect(fit.scale).toBe(Math.min(390 / frame.width, 600 / frame.height));
  expect(focused.scale).toBe(fit.scale * 2);
  expect(focusPoint.x * focused.scale + focused.offsetX).toBeCloseTo(195, 8);
  expect(focusPoint.y * focused.scale + focused.offsetY).toBeCloseTo(300, 8);
});

it('rifiuta zoom e focus non validi senza alterare il comportamento fit storico', () => {
  const frame = createAtlasFrame([11.5, 42, 16, 45]);
  const viewport = { width: 390, height: 600 };
  expect(fitAtlasViewport(viewport, frame)).toEqual(fitAtlasViewport(viewport, frame, { zoom: 1 }));
  for (const options of [
    { zoom: 0 },
    { zoom: -1 },
    { zoom: Infinity },
    { zoom: '2' },
    { zoom: 2, focus: [10, 43] },
    { zoom: 2, focus: [13, NaN] },
  ]) {
    expect(() => fitAtlasViewport(viewport, frame, options)).toThrow(TypeError);
  }
});

it('keeps the chart where it was when the data reaches further than the framed area (fitBounds)', () => {
  const framed = createAtlasFrame([11.5, 42, 16, 45]);
  const wider = createAtlasFrame([11.5, 41.5, 16, 46]);
  const view = { zoom: 2, focus: [13.9, 43.82] };
  const onScreen = (fit, frame, position) => {
    const point = projectPosition(position, frame);
    return [fit.offsetX + point.x * fit.scale, fit.offsetY + point.y * fit.scale];
  };
  for (const size of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    const before = fitAtlasViewport(size, framed, view);
    const after = fitAtlasViewport(size, wider, { ...view, fitBounds: [11.5, 42, 16, 45] });
    expect(after.scale).toBeCloseTo(before.scale, 9);
    for (const position of [
      [13.51, 43.62],
      [15, 44.5],
    ]) {
      const [x0, y0] = onScreen(before, framed, position);
      const [x1, y1] = onScreen(after, wider, position);
      expect(x1).toBeCloseTo(x0, 6);
      expect(y1).toBeCloseTo(y0, 6);
    }
  }
});

it('rejects fitBounds that are not valid bounds', () => {
  const frame = createAtlasFrame([11.5, 41.5, 16, 46]);
  expect(() => fitAtlasViewport({ width: 100, height: 100 }, frame, { fitBounds: [1, 2] })).toThrow(
    TypeError,
  );
});
