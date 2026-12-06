import { describe, expect, it } from 'vitest';
import { assertStableGeometry } from './page-readiness.js';

const frame = (offset = 0) => ({
  width: 1200 + offset,
  height: 844,
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: offset,
  f: 0,
});

describe('photography geometry readiness', () => {
  it('passes only after four consecutive frames stay within tolerance', () => {
    const result = assertStableGeometry([
      null,
      frame(),
      frame(1),
      frame(1.001),
      frame(1.002),
      frame(1.003),
      frame(1.004),
    ]);
    expect(result.stable).toBe(true);
    expect(result.frames).toBe(4);
  });

  it('fails when geometry keeps changing through the frame cap', () => {
    const result = assertStableGeometry(Array.from({ length: 45 }, (_, index) => frame(index % 2)));
    expect(result).toMatchObject({ stable: false, frames: 0 });
  });

  it('fails when an earlier stable run is followed by oscillation at the end of the cap', () => {
    const samples = [
      ...Array.from({ length: 6 }, () => frame()),
      ...Array.from({ length: 39 }, (_, index) => frame(index % 2)),
    ];
    expect(assertStableGeometry(samples)).toMatchObject({ stable: false, frames: 0 });
  });
});
