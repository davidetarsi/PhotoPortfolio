import { launchOptions } from '../browser-launch.js';

export function visualProjects({ channel, platform = process.platform } = {}) {
  const { channel: chromiumChannel, ...chromiumLaunchOptions } = launchOptions({
    engine: 'chromium',
    channel,
    platform,
  });
  return [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        ...(chromiumChannel ? { channel: chromiumChannel } : {}),
        launchOptions: chromiumLaunchOptions,
      },
    },
    {
      name: 'webkit',
      use: { browserName: 'webkit', launchOptions: launchOptions({ engine: 'webkit', platform }) },
    },
  ];
}
