import { expect, test } from 'vitest';
import { keyboardTraversalKey, launchOptions } from './browser-launch.js';

test('defaults to bundled Chromium without a channel', () => {
  const expected = process.platform === 'linux'
    ? { headless: true, chromiumSandbox: true }
    : { headless: true };
  expect(launchOptions({})).toEqual(expected);
});

test.each([
  ['darwin', { headless: true }],
  ['linux', { headless: true, chromiumSandbox: true }],
])('uses the expected bundled Chromium defaults on %s', (platform, expected) => {
  expect(launchOptions({ platform })).toEqual(expected);
});

test('rejects a channel for WebKit', () => {
  expect(() => launchOptions({ engine: 'webkit', channel: 'chrome' })).toThrow(/channel/i);
});

test('requires Chromium sandbox on Linux and never disables it', () => {
  const options = launchOptions({ engine: 'chromium', platform: 'linux' });
  expect(options.chromiumSandbox).toBe(true);
  expect(JSON.stringify(options)).not.toContain('--no-sandbox');
});

test.each([
  [{ browser: 'webkit', platform: 'darwin' }, 'Alt+Tab'],
  [{ browser: 'webkit', platform: 'linux' }, 'Tab'],
  [{ browser: 'chromium', platform: 'darwin' }, 'Tab'],
  [{ browser: 'chromium (chrome)', platform: 'darwin' }, 'Tab'],
])('uses portable keyboard traversal for %j', (input, expected) => {
  expect(keyboardTraversalKey(input)).toBe(expected);
});
