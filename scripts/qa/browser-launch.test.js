import { expect, test } from 'vitest';
import { launchOptions } from './browser-launch.js';

test('defaults to bundled Chromium without a channel', () => {
  expect(launchOptions({})).toEqual({ headless: true });
});

test('rejects a channel for WebKit', () => {
  expect(() => launchOptions({ engine: 'webkit', channel: 'chrome' })).toThrow(/channel/i);
});

test('requires Chromium sandbox on Linux and never disables it', () => {
  const options = launchOptions({ engine: 'chromium', platform: 'linux' });
  expect(options.chromiumSandbox).toBe(true);
  expect(JSON.stringify(options)).not.toContain('--no-sandbox');
});
