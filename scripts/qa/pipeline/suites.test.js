import { expect, test } from 'vitest';
import { launchOptions } from '../browser-launch.js';
import { childEnvironment } from './process.js';
import { suiteDescriptors } from './suites.js';

test('opt-in Chrome channel is preserved except for the WebKit browser descriptor', () => {
  const descriptors = suiteDescriptors({ root: '/repo', outDir: '/repo/.superpowers/qa/run' });
  const inherited = { PATH: '/usr/bin', QA_BROWSER_CHANNEL: 'chrome' };
  const envFor = id => {
    const descriptor = descriptors.find(suite => suite.id === id);
    return childEnvironment({ ...inherited, ...descriptor.env });
  };

  const webkitEnv = envFor('browser-webkit');
  expect(webkitEnv.QA_BROWSER_CHANNEL).toBe('');
  expect(() => launchOptions({ engine: 'webkit', channel: webkitEnv.QA_BROWSER_CHANNEL || undefined })).not.toThrow();

  const chromiumEnv = envFor('browser-chromium');
  expect(chromiumEnv.QA_BROWSER_CHANNEL).toBe('chrome');
  expect(launchOptions({ engine: 'chromium', channel: chromiumEnv.QA_BROWSER_CHANNEL })).toMatchObject({ channel: 'chrome' });

  for (const id of ['footer', 'readiness-contract']) {
    expect(envFor(id).QA_BROWSER_CHANNEL).toBe('chrome');
  }
});
