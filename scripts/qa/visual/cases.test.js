import { expect, test } from 'vitest';
import { VISUAL_CASES } from './cases.js';

test('visual cases cover each requested route, state, and viewport exactly once', () => {
  expect(VISUAL_CASES).toHaveLength(10);
  expect(VISUAL_CASES.map(item => item.name)).toEqual([
    'home-390x844', 'home-1440x900', 'about-390x844', 'about-1440x900',
    'map-390x844', 'map-1440x900', 'album-390x844', 'album-1440x900',
    'map-320x568', 'map-3440x1440',
  ]);
  expect(VISUAL_CASES.filter(item => item.route === '/fotografia' && item.viewport.width === 320)).toHaveLength(1);
  expect(VISUAL_CASES.filter(item => item.route === '/fotografia' && item.viewport.width === 3440)).toHaveLength(1);
  expect(VISUAL_CASES.filter(item => item.state === 'album')).toHaveLength(2);
});
