import { describe, expect, it } from 'vitest';
import { SHEET, sheetFrame } from './sheet.js';

describe('sheetFrame', () => {
  it('is the reference sheet itself on the phone it was drawn on', () => {
    expect(SHEET).toEqual({ width: 412, height: 772 });
    expect(sheetFrame({ width: 412, height: 772 }, true)).toEqual({
      left: 0,
      top: 0,
      width: 412,
      height: 772,
      unit: 1,
    });
  });

  it('fills the width of a longer phone and leaves sea under it', () => {
    const frame = sheetFrame({ width: 430, height: 932 }, true);
    expect(frame.unit).toBeCloseTo(430 / 412, 6);
    expect(frame.left).toBeCloseTo(0, 6);
    expect(frame.top).toBe(0);
    expect(frame.width).toBeCloseTo(430, 6);
    expect(frame.height).toBeCloseTo(772 * (430 / 412), 6);
    expect(frame.height).toBeLessThan(932);
  });

  it('shrinks to the height of a stubbier phone and centres, with sea at the sides', () => {
    const frame = sheetFrame({ width: 412, height: 717 }, true);
    expect(frame.unit).toBeCloseTo(717 / 772, 6);
    expect(frame.height).toBeCloseTo(717, 6);
    expect(frame.left).toBeCloseTo((412 - frame.width) / 2, 6);
    expect(frame.left).toBeGreaterThan(0);
  });

  it('is the whole stage, unit 1, when the sheet is off', () => {
    expect(sheetFrame({ width: 1280, height: 800 }, false)).toEqual({
      left: 0,
      top: 0,
      width: 1280,
      height: 800,
      unit: 1,
    });
  });
});
