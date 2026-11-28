import { expect, test } from 'vitest';
import { visualProjects } from './projects.js';

test('Linux Chromium visual project enables its sandbox while WebKit stays channel-free', () => {
  const projects = visualProjects({ platform: 'linux', channel: 'chrome' });
  expect(projects[0].use).toMatchObject({
    browserName: 'chromium',
    channel: 'chrome',
    launchOptions: { chromiumSandbox: true },
  });
  expect(projects[1].use).toMatchObject({ browserName: 'webkit' });
  expect(projects[1].use).not.toHaveProperty('channel');
  expect(projects[1].use.launchOptions).not.toHaveProperty('chromiumSandbox');
});

test('macOS Chromium project does not enable a Linux-only sandbox flag', () => {
  const chromium = visualProjects({ platform: 'darwin' })[0].use;
  expect(chromium.launchOptions).not.toHaveProperty('chromiumSandbox');
});
