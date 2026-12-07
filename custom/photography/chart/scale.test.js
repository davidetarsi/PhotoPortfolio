import { describe, expect, it } from 'vitest';
import { createAtlasFrame } from '../geo/projection.js';
import { pixelsPerNauticalMile, scaleBar, scaleBarBox, withScaleBar } from './scale.js';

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

describe('room of the scale bar', () => {
  const intro = { id: 'intro', left: 16, top: 16, width: 400, height: 130 };

  it('takes a box under the title block, wide enough for the longest bar and its numbers', () => {
    expect(scaleBarBox(intro)).toEqual({ id: 'scale', left: 16, top: 154, width: 152, height: 32 });
  });

  it('adds the box to the areas the depths keep away from, only when there is a title block', () => {
    const print = { slug: 'a', left: 500, top: 300, width: 100, height: 100 };
    expect(withScaleBar([intro, print])).toEqual([intro, print, scaleBarBox(intro)]);
    expect(withScaleBar([print])).toEqual([print]);
  });
});
