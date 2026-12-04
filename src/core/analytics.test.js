import { afterEach, describe, expect, it } from 'vitest';
import { BEACON_SRC, startAnalytics } from './analytics.js';

const TOKEN = '0123456789abcdef0123456789abcdef';
const config = { cloudflareToken: TOKEN, hostname: 'davidetarsi.com' };
const at = (url = 'https://davidetarsi.com/fotografia') => new URL(url);
const beacons = () => document.querySelectorAll(`script[src="${BEACON_SRC}"]`);
const start = (over = {}) =>
  startAnalytics({ config, location: at(), doc: document, framed: false, ...over });

afterEach(() => document.head.replaceChildren());

describe('startAnalytics', () => {
  it('adds the Cloudflare beacon with the token on the public site', () => {
    expect(start()).toBe(true);
    const [script] = beacons();
    expect(script.defer).toBe(true);
    expect(JSON.parse(script.dataset.cfBeacon)).toEqual({ token: TOKEN });
  });

  it('adds it once, however many pages start', () => {
    start();
    expect(start()).toBe(false);
    expect(beacons()).toHaveLength(1);
  });

  it.each([
    [
      'without a token: the template default',
      { config: { cloudflareToken: '', hostname: 'davidetarsi.com' } },
    ],
    ['without a config', { config: undefined }],
    ['with a token that is not one', { config: { ...config, cloudflareToken: 'x" onload="alert(1)' } }],
    [
      'on another address, like staging or localhost',
      { location: at('https://staging.example.workers.dev/') },
    ],
    ['without a hostname to compare', { config: { ...config, hostname: '' } }],
    ['in the dashboard', { location: at('https://davidetarsi.com/admin/messages') }],
    ['in the dashboard preview', { location: at('https://davidetarsi.com/fotografia?preview=1') }],
    ['inside a frame', { framed: true }],
  ])('stays off %s', (_case, over) => {
    expect(start(over)).toBe(false);
    expect(beacons()).toHaveLength(0);
  });

  it('matches the hostname whatever its case', () => {
    expect(start({ config: { ...config, hostname: 'DavideTarsi.com' } })).toBe(true);
  });
});
