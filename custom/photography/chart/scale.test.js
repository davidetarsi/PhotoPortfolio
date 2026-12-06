import { describe, expect, it } from 'vitest';
import { createAtlasFrame } from '../geo/projection.js';
import { pixelsPerNauticalMile, scaleBar } from './scale.js';

describe('scale in nautical miles', () => {
  const frame = createAtlasFrame([11.5, 42, 16, 45], 1200);

  it('measures one nautical mile, a sixtieth of a degree of latitude, at the given latitude', () => {
    const perMile = pixelsPerNauticalMile(frame, { scale: 1 }, 43.82);
    const degree = (frame.scale * (Math.PI / 180)) / Math.cos((43.82 * Math.PI) / 180);
    expect(perMile).toBeCloseTo(degree / 60, 6);
    expect(pixelsPerNauticalMile(frame, { scale: 2 }, 43.82)).toBeCloseTo(perMile * 2, 6);
  });

  it('picks the longest round length that fits, between 60 and 140 px', () => {
    expect(scaleBar(10)).toEqual({ miles: 10, width: 100 });
    expect(scaleBar(4)).toEqual({ miles: 20, width: 80 });
    expect(scaleBar(1.5)).toEqual({ miles: 50, width: 75 });
  });

  it('draws no scale when no round length fits', () => {
    expect(scaleBar(0)).toBeNull();
    expect(scaleBar(Number.NaN)).toBeNull();
    expect(scaleBar(200)).toBeNull();
  });
});
