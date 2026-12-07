import { describe, expect, it } from 'vitest';
import { createAtlasFrame } from './projection.js';
import { isAtlasGeometry } from './schema.js';

const valid = {
  schemaVersion: 1,
  frame: createAtlasFrame([11.5, 42, 16, 45]),
  landPaths: [],
  coastPaths: [],
  gridPaths: [],
  validWaterPaths: [],
  isobates: [],
  depthBands: [],
  gridLabels: [],
  depthLabels: [],
  attribution: { land: 'NE', bathymetry: 'EMODnet', stride: 1 },
};

describe('isAtlasGeometry', () => {
  it('accepts a geometry without soundings, as before', () => {
    expect(isAtlasGeometry(valid)).toBe(true);
  });

  it('accepts soundings with a position and a positive whole depth', () => {
    expect(isAtlasGeometry({ ...valid, soundings: [{ x: 1.5, y: 2, depth: 43 }] })).toBe(true);
  });

  it('rejects malformed soundings', () => {
    for (const soundings of [
      {},
      [{ x: 1, y: 1, depth: -3 }],
      [{ x: 1, y: 1, depth: 2.5 }],
      [{ x: 'a', y: 1, depth: 3 }],
      [null],
    ]) {
      expect(isAtlasGeometry({ ...valid, soundings })).toBe(false);
    }
  });
});
