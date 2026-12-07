import { describe, expect, it } from 'vitest';
import { atlasMapConfig, atlasMapViewConfig } from './atlas-map.config.js';
import { chartMarks } from './chart-marks.config.js';
import { createAtlasFrame, fitAtlasViewport, projectPosition } from '../photography/geo/projection.js';

describe('chart marks', () => {
  it('has only open-sea marks: some rocks and a wreck, no lighthouse or anchorage', () => {
    const kinds = chartMarks.map(mark => mark.kind);
    expect(kinds).not.toContain('lighthouse');
    expect(kinds).not.toContain('anchorage');
    expect(kinds.filter(kind => kind === 'rock').length).toBeGreaterThanOrEqual(2);
    expect(kinds).toContain('wreck');
  });

  it('keeps every mark inside the default view, on a computer and on a phone', () => {
    const frame = createAtlasFrame(atlasMapConfig.bounds, atlasMapConfig.width);
    for (const size of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      const view = fitAtlasViewport(size, frame, atlasMapViewConfig);
      for (const mark of chartMarks) {
        const point = projectPosition(mark.at, frame);
        expect(point, mark.kind).not.toBeNull();
        const x = view.offsetX + point.x * view.scale;
        const y = view.offsetY + point.y * view.scale;
        expect(x, `${mark.kind} x on ${size.width}`).toBeGreaterThan(0);
        expect(x, `${mark.kind} x on ${size.width}`).toBeLessThan(size.width);
        expect(y, `${mark.kind} y on ${size.width}`).toBeGreaterThan(0);
        expect(y, `${mark.kind} y on ${size.width}`).toBeLessThan(size.height);
      }
    }
  });
});
