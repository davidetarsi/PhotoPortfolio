// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildOpenSea, chartGrid } from './build-open-sea.js';
import { isAtlasGeometry } from '../../custom/photography/geo/schema.js';
import { atlasMapConfig } from '../../custom/data/atlas-map.config.js';

const saved = JSON.parse(
  readFileSync(new URL('../../custom/photography/geo/generated/open-sea.json', import.meta.url), 'utf8'),
);
const chart = chartGrid(atlasMapConfig);
const sea = buildOpenSea(chart);

describe('open sea', () => {
  it('is a chart the page can draw, on the frame and grid of the old chart, from the config alone', () => {
    expect(isAtlasGeometry(sea)).toBe(true);
    expect(chart.frame).toEqual(saved.frame);
    expect(chart.gridPaths).toEqual(saved.gridPaths);
  });

  it('has no land, no coast, no depth bands and no coordinates', () => {
    for (const key of ['landPaths', 'coastPaths', 'isobates', 'depthBands', 'depthLabels', 'gridLabels'])
      expect(sea[key], key).toEqual([]);
    expect(sea.validWaterPaths).toEqual([
      `M0,0L${chart.frame.width},0L${chart.frame.width},${chart.frame.height}L0,${chart.frame.height}Z`,
    ]);
  });

  it('writes open-sea depths, between 400 and 1600 m, the same at every run', () => {
    expect(sea.soundings.length).toBeGreaterThan(100);
    for (const { depth } of sea.soundings) {
      expect(depth).toBeGreaterThanOrEqual(400);
      expect(depth).toBeLessThanOrEqual(1600);
    }
    expect(buildOpenSea(chart)).toEqual(sea);
  });

  it('says the chart and its depths are invented', () => {
    expect(sea.attribution).toEqual({
      land: 'Isole inventate; tre forme riprese da Natural Earth (pubblico dominio).',
      bathymetry: 'Carta e profondità inventate, non per la navigazione.',
      stride: 0,
    });
  });
});
