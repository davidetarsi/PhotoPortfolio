import { describe, expect, it } from 'vitest';
import { boardLayout } from '../../software/board/layout.js';
import drawing from '../../software/board/generated/traces.json';
import { PASSAGE_MS, chipAt, passagePlan, tileAt, traceAt } from './timeline.js';

const SCREENS = [
  ['phone', { width: 390, height: 844 }, { sheet: true, compact: true }],
  ['computer', { width: 1280, height: 800 }, {}],
  ['wide', { width: 3440, height: 1440 }, {}],
  ['low', { width: 844, height: 390 }, { compact: true }],
];
const planFor = ([, screen, modes]) => passagePlan(boardLayout(screen, modes), drawing);
const steps = Array.from({ length: 111 }, (_, i) => (i * PASSAGE_MS) / 110);

describe.each(SCREENS)('the passage on a %s', (...screen) => {
  const plan = planFor(screen);

  it('starts from nothing', () => {
    expect(plan.traces.every(trace => traceAt(trace, 0).drawn === 0)).toBe(true);
    expect(plan.tiles.every(tile => tileAt(tile, 0) === 0)).toBe(true);
    expect(Object.values(plan.pieces).some(piece => chipAt(piece, 0))).toBe(false);
  });

  it('ends on the board: every tile laid, every trace drawn and cold, every piece mounted', () => {
    expect(plan.traces.every(trace => traceAt(trace, PASSAGE_MS).drawn === 1)).toBe(true);
    expect(plan.traces.every(trace => traceAt(trace, PASSAGE_MS).glow === 0)).toBe(true);
    expect(plan.tiles.every(tile => tileAt(tile, PASSAGE_MS) === 1)).toBe(true);
    // Mounting lasts 0.55 s (passage.css): the last one is over before the page changes.
    for (const piece of Object.values(plan.pieces)) expect(chipAt(piece, PASSAGE_MS - 550)).toBe(true);
  });

  it('only moves forward', () => {
    for (const trace of plan.traces) {
      const drawn = steps.map(t => traceAt(trace, t).drawn);
      expect(drawn).toEqual([...drawn].sort((a, b) => a - b));
    }
    for (const tile of plan.tiles) {
      const alpha = steps.map(t => tileAt(tile, t));
      expect(alpha).toEqual([...alpha].sort((a, b) => a - b));
    }
  });

  it('covers the whole board with its tiles, without gaps', () => {
    const { width, height } = boardLayout(screen[1], screen[2]).stage;
    const area = plan.tiles.reduce((sum, { width: w, height: h }) => sum + w * h, 0);
    expect(area).toBeCloseTo(width * height, 0);
  });

  it('leaves from the menu chip: the nearest traces and tiles go first', () => {
    const { origin } = plan;
    const far = ({ points: [[x, y]] }) => Math.hypot(x - origin.x, y - origin.y);
    const traces = [...plan.traces].sort((a, b) => far(a) - far(b));
    expect(traces[0].start).toBeLessThan(traces.at(-1).start);
    for (const { points, start } of traces) {
      expect(start).toBeGreaterThanOrEqual(80);
      const [first, last] = [points[0], points.at(-1)].map(([x, y]) =>
        Math.hypot(x - origin.x, y - origin.y),
      );
      expect(first).toBeLessThanOrEqual(last);
    }
  });

  it('times every piece of the board that is there', () => {
    const refs = boardLayout(screen[1], screen[2]).chips.map(({ ref }) => ref);
    expect(Object.keys(plan.pieces).sort()).toEqual([...refs, 'all', 'menu', 'title'].sort());
  });
});

it('is the same drawing at every visit', () => {
  expect(planFor(SCREENS[0])).toEqual(planFor(SCREENS[0]));
});
