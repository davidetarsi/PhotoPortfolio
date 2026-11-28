import { describe, expect, it } from 'vitest';
import { performanceMetrics } from './performance-metrics.js';

describe('performanceMetrics', () => {
  it('reports navigation times, local image transfer bytes, and layout shift', () => {
    expect(
      performanceMetrics({
        navigation: {
          startTime: 5,
          domContentLoadedEventEnd: 175,
          loadEventEnd: 240,
          transferSize: 1200,
        },
        resources: [
          { initiatorType: 'img', transferSize: 230 },
          { initiatorType: 'script', transferSize: 800 },
          { initiatorType: 'img', transferSize: 0 },
        ],
        layoutShiftScore: 0.03,
      }),
    ).toEqual({
      domContentLoadedMs: 170,
      loadEventMs: 235,
      transferredBytes: 2230,
      imageRequests: 2,
      imageTransferredBytes: 230,
      layoutShiftScore: 0.03,
    });
  });

  it('returns null for unfinished navigation timing and zero for no observed shift', () => {
    expect(
      performanceMetrics({
        navigation: { startTime: 0, domContentLoadedEventEnd: 0, loadEventEnd: 0, transferSize: 0 },
        resources: [],
        layoutShiftScore: 0,
      }),
    ).toEqual({
      domContentLoadedMs: null,
      loadEventMs: null,
      transferredBytes: 0,
      imageRequests: 0,
      imageTransferredBytes: 0,
      layoutShiftScore: 0,
    });
  });
});
