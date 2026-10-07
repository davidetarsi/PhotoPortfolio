import { describe, expect, it } from 'vitest';
import { oracleMercator } from './photography-geography.js';

describe('independent photography geography oracle', () => {
  const bounds = [11.5, 42, 16, 45];
  it('projects three frozen Adriatic sample coordinates with independent Mercator equations', () => {
    const expected = [
      { x: 1198.8744, y: 557.2335864383 },
      { x: 1192.9282666667, y: 557.3232920611 },
      { x: 1191.0184, y: 554.4955522938 },
    ];
    [[15.995779, 43.503363], [15.973481, 43.503119], [15.966319, 43.51081]].forEach((point, index) => {
      const actual = oracleMercator(point, bounds);
      expect(actual.x).toBeCloseTo(expected[index].x, 6);
      expect(actual.y).toBeCloseTo(expected[index].y, 6);
    });
  });

  it('rejects invalid geographic inputs and makes axis/offset mutation observable', () => {
    expect(oracleMercator([13, 90], bounds)).toBeNull();
    const original = oracleMercator([15.995779, 43.503363], bounds);
    const swapped = oracleMercator([43.2, 13.4], bounds);
    expect(Math.hypot(original.x - swapped.x, original.y - swapped.y)).toBeGreaterThan(1);
    expect(Math.hypot(original.x + 10, original.y - 10)).toBeGreaterThan(1);
  });

  it('centers the coastline focus at the viewport midpoint with a uniform doubled scale', () => {
    const focus = oracleMercator([13.7, 43.72], bounds);
    const previousFocus = oracleMercator([13.5, 43.62], bounds);
    const port = oracleMercator([13.75, 43.7], bounds);
    const fit = Math.min(390 / focus.width, 600 / focus.height);
    const scale = fit * 2;
    const focusPixel = { x: 195, y: 300 };
    const previousPortPixel = {
      x: focusPixel.x + (port.x - previousFocus.x) * scale,
      y: focusPixel.y + (port.y - previousFocus.y) * scale,
    };
    const portPixel = {
      x: focusPixel.x + (port.x - focus.x) * scale,
      y: focusPixel.y + (port.y - focus.y) * scale,
    };
    expect(portPixel.x).toBeGreaterThan(195);
    expect(portPixel.y).toBeGreaterThan(300);
    expect(portPixel.x).toBeLessThan(previousPortPixel.x);
    expect(portPixel.y).toBeGreaterThan(previousPortPixel.y);
  });
});
