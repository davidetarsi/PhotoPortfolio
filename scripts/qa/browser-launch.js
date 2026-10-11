export function launchOptions({ engine = 'chromium', channel, platform = process.platform } = {}) {
  if (!['chromium', 'webkit'].includes(engine)) throw new TypeError(`Unsupported browser engine: ${engine}`);
  if (engine === 'webkit' && channel) throw new TypeError('Playwright channel is not supported for WebKit');
  const options = { headless: true };
  if (channel) options.channel = channel;
  if (engine === 'chromium' && platform === 'linux') options.chromiumSandbox = true;
  return options;
}

export function keyboardTraversalKey({ browser = 'chromium', platform = process.platform } = {}) {
  return platform === 'darwin' && String(browser).toLowerCase().includes('webkit') ? 'Alt+Tab' : 'Tab';
}
