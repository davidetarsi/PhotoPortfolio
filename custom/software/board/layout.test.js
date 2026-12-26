import { describe, expect, it } from 'vitest';
import { boardLayout, chipTitleSize } from './layout.js';
import { albumComposition } from '../../data/photography-layout.config.js';

// The two media queries of the chart, for a size.
const modes = (width, height) => ({
  sheet: width <= 600 && height >= width,
  compact: width <= 600 || height <= 560 || (width <= 1023 && height <= 760),
});
const layout = (width, height) => boardLayout({ width, height }, modes(width, height));
const chip = (board, ref) => board.chips.find(item => item.ref === ref);
const box = ({ left, top, width, height }) => [left, top, width, height].map(value => Math.round(value));

const SCREENS = [
  [320, 568],
  [360, 640],
  [390, 844],
  [412, 915],
  [430, 932],
  [600, 960],
  [768, 1024],
  [1024, 600],
  [1024, 768],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
  [3440, 1440],
  [1023, 760],
  [720, 450],
  [640, 400],
  [844, 390],
  [568, 320],
  [400, 300],
];

describe('boardLayout', () => {
  it('is written for the queries the photography chart uses', () => {
    expect(albumComposition.compactQuery).toBe(
      '(max-width: 600px), (max-height: 560px), (max-width: 1023px) and (max-height: 760px)',
    );
    expect(albumComposition.sheetQuery).toBe('(max-width: 600px) and (orientation: portrait)');
  });

  it('puts the chips where Davide approved them on a computer', () => {
    const board = layout(1280, 800);
    expect(board.chips.map(item => item.ref)).toEqual(['U1', 'U2', 'U3', 'U4', 'U5']);
    expect(box(chip(board, 'U1'))).toEqual([150, 400, 210, 210]);
    expect(box(chip(board, 'U2'))).toEqual([399, 233, 210, 210]);
    expect(box(chip(board, 'U3'))).toEqual([640, 470, 210, 210]);
    expect(box(chip(board, 'U4'))).toEqual([890, 214, 120, 112]);
    expect(box(chip(board, 'U5'))).toEqual([1082, 460, 140, 104]);
    expect(board.chips.map(item => item.decorative)).toEqual([false, false, false, true, true]);
    expect(board.background).toEqual({ drawing: 'desktop', left: 0, top: 0, scale: 1 });
  });

  it('puts the chips where Davide approved them on a phone', () => {
    const board = layout(390, 750);
    expect(board.chips.map(item => item.ref)).toEqual(['U1', 'U2', 'U3', 'U4']);
    expect(box(chip(board, 'U1'))).toEqual([206, 150, 150, 150]);
    expect(box(chip(board, 'U2'))).toEqual([30, 270, 150, 150]);
    expect(box(chip(board, 'U3'))).toEqual([206, 390, 150, 150]);
    expect(box(chip(board, 'U4'))).toEqual([60, 560, 48, 40]);
    expect(board.background).toEqual({ drawing: 'phone', left: 0, top: 0, scale: 1 });
  });

  it('grows and shrinks the phone sheet as a whole', () => {
    const board = layout(429, 1000);
    const whole = layout(390, 750);
    board.chips.forEach((item, index) => {
      const want = whole.chips[index];
      for (const side of ['left', 'top', 'width', 'height'])
        expect(item[side]).toBeCloseTo(want[side] * 1.1, 6);
    });
    expect(board.title.width).toBeCloseTo(whole.title.width * 1.1, 6);
  });

  it.each(SCREENS)('keeps everything apart and inside the screen at %i×%i', (width, height) => {
    const board = layout(width, height);
    const stage = board.stage;
    expect(stage.width).toBe(width);
    expect(stage.height).toBe(Math.max(360, height));
    // The pins of a chip stand 10 px out of it on the small ones; the big ones hold theirs.
    const boxes = [
      { name: 'title', ...board.title },
      { name: 'menu', ...board.menu },
      ...board.chips.map(item => {
        const out = item.decorative ? 10 * item.scale : 0;
        return {
          name: item.ref,
          left: item.left - out,
          top: item.top - out,
          width: item.width + 2 * out,
          height: item.height + 2 * out,
        };
      }),
    ];
    for (const a of boxes) {
      expect(a.left, a.name).toBeGreaterThanOrEqual(0);
      expect(a.top, a.name).toBeGreaterThanOrEqual(0);
      expect(a.left + a.width, a.name).toBeLessThanOrEqual(stage.width);
      expect(a.top + a.height, a.name).toBeLessThanOrEqual(stage.height);
      for (const b of boxes) {
        if (a === b) continue;
        const apart =
          a.left + a.width <= b.left ||
          b.left + b.width <= a.left ||
          a.top + a.height <= b.top ||
          b.top + b.height <= a.top;
        expect(apart, `${a.name} and ${b.name}`).toBe(true);
      }
    }
  });

  it.each(SCREENS)('covers the whole screen with the background at %i×%i', (width, height) => {
    const { background, stage } = layout(width, height);
    const [w, h] = background.drawing === 'phone' ? [390, 750] : [1280, 800];
    expect(background.left).toBeLessThanOrEqual(1e-6);
    expect(background.top).toBeLessThanOrEqual(1e-6);
    expect(background.left + w * background.scale).toBeGreaterThanOrEqual(stage.width - 1e-6);
    expect(background.top + h * background.scale).toBeGreaterThanOrEqual(stage.height - 1e-6);
  });

  it('lines the three projects up on low screens, without the decorative chips', () => {
    const { chips } = layout(720, 450);
    expect(chips.map(item => item.ref)).toEqual(['U1', 'U2', 'U3']);
    expect(new Set(chips.map(item => item.top)).size).toBe(1);
  });
});

describe('chipTitleSize', () => {
  it.each([
    ['Dodici segni', 'l'],
    ['Tredici segni', 'm'],
    ['x'.repeat(20), 'm'],
    ['x'.repeat(21), 's'],
    ['x'.repeat(40), 's'],
  ])('%s → %s', (title, size) => expect(chipTitleSize(title)).toBe(size));
});
