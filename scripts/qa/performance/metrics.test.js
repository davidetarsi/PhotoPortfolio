import { describe, expect, it } from 'vitest';
import { calculateCls, summarizeSamples } from './metrics.js';

describe('summarizeSamples', () => {
  it('summarizes finite samples and ignores missing or non-finite values', () => {
    expect(summarizeSamples([1, null, Number.NaN, 5, 3])).toEqual({ median: 3, min: 1, max: 5, count: 3 });
    expect(summarizeSamples([null, Number.NaN])).toBeNull();
  });
});

describe('calculateCls', () => {
  it('uses the maximum session window, with a 1 second gap and 5 second cap', () => {
    expect(
      calculateCls([
        { startTime: 0, value: 0.08 },
        { startTime: 500, value: 0.12 },
        { startTime: 1700, value: 0.1 },
      ]),
    ).toBe(0.2);
  });

  it('ignores shifts after recent input and returns null when no valid entries exist', () => {
    expect(
      calculateCls([
        { startTime: 0, value: 0.1 },
        { startTime: 10, value: 0.9, hadRecentInput: true },
      ]),
    ).toBe(0.1);
    expect(calculateCls(null)).toBeNull();
    expect(calculateCls([{ startTime: Number.NaN, value: 1 }])).toBeNull();
    expect(calculateCls([])).toBe(0);
    expect(calculateCls([{ startTime: 0, value: 0.9, hadRecentInput: true }])).toBe(0);
  });

  it('starts a new window at exactly a 1 second gap or 5 second window length', () => {
    expect(
      calculateCls([
        { startTime: 0, value: 0.2 },
        { startTime: 1000, value: 0.1 },
      ]),
    ).toBe(0.2);
    expect(
      calculateCls([
        { startTime: 0, value: 0.1 },
        { startTime: 999, value: 0.1 },
        { startTime: 1998, value: 0.1 },
        { startTime: 2997, value: 0.1 },
        { startTime: 3996, value: 0.1 },
        { startTime: 4995, value: 0.1 },
        { startTime: 5000, value: 0.2 },
      ]),
    ).toBeCloseTo(0.6);
  });
});
