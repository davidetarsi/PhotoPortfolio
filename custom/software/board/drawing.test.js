import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = name => readFileSync(path.join(import.meta.dirname, 'generated', name), 'utf8');
const CHIPS = {
  desktop: { U1: [210, 210], U2: [210, 210], U3: [210, 210], U4: [120, 112], U5: [140, 104] },
  phone: { U1: [150, 150], U2: [150, 150], U3: [150, 150], U4: [48, 40] },
};

describe('the drawing of the board', () => {
  it.each(['board-desktop.svg', 'board-phone.svg'])('%s follows the security policy of the pages', name => {
    const svg = read(name);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+"/);
    expect(svg).not.toMatch(/\s(style|class|href|xlink:href|on\w+)=|<(style|script|image|foreignObject)\b/i);
  });

  it('keeps every trace of the approved drawing, drawn in the background too', () => {
    const traces = JSON.parse(read('traces.json'));
    expect([traces.desktop.width, traces.desktop.height]).toEqual([1280, 800]);
    expect([traces.phone.width, traces.phone.height]).toEqual([390, 750]);
    expect(traces.desktop.traces).toHaveLength(79);
    expect(traces.phone.traces).toHaveLength(21);
    for (const name of ['desktop', 'phone']) {
      const svg = read(`board-${name}.svg`);
      for (const { points, pad } of traces[name].traces) {
        expect(typeof pad).toBe('boolean');
        expect(svg).toContain(`d="M${points.map(point => point.join(' ')).join(' L')}"`);
      }
    }
  });

  it.each([
    ['desktop', 92],
    ['phone', 19],
  ])('gives every chip its fan of traces, starting at its edge (%s)', (name, total) => {
    const { fans } = JSON.parse(read('traces.json'))[name];
    expect(Object.keys(fans)).toEqual(Object.keys(CHIPS[name]));
    expect(Object.values(fans).flat()).toHaveLength(total);
    for (const [ref, fan] of Object.entries(fans)) {
      const [width, height] = CHIPS[name][ref];
      for (const { points } of fan) {
        const [x, y] = points[0];
        const away = Math.max(-x, x - width, 0) + Math.max(-y, y - height, 0);
        expect(away, `${ref} ${points[0]}`).toBeLessThanOrEqual(10);
      }
    }
  });
});
