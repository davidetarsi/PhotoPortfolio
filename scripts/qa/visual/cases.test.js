import { expect, test } from 'vitest';
import { VISUAL_CASES } from './cases.js';

test('visual cases cover each requested route, state, and viewport exactly once', () => {
  const identity = item => `${item.route}:${item.state}:${item.viewport.width}x${item.viewport.height}`;
  expect(new Set(VISUAL_CASES.map(identity)).size).toBe(VISUAL_CASES.length);
  for (const state of ['map', 'album']) {
    expect(
      VISUAL_CASES.filter(item => item.route === '/fotografia' && item.state === state).map(identity),
    ).toEqual(
      [320, 390, 768, 1440, 3440].map(
        (width, index) => `/fotografia:${state}:${width}x${[568, 844, 1024, 900, 1440][index]}`,
      ),
    );
  }
  expect(
    VISUAL_CASES.filter(item => item.state === 'album').every(
      item => item.route === '/fotografia' && item.evidenceRoute === '/qa-photo-1',
    ),
  ).toBe(true);
  for (const route of ['/', '/software', '/contatti']) {
    expect(VISUAL_CASES.filter(item => item.route === route).map(item => item.viewport.width)).toEqual([
      390, 768, 1440, 3440,
    ]);
  }
  expect(
    VISUAL_CASES.filter(item => item.route === '/software/packlog').map(item => item.viewport.width),
  ).toEqual([390, 768, 1440]);
});
