import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { siteConfig } from './site.config.js';

const read = name => {
  const url = new URL(`../${name}`, import.meta.url);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
};
const hasLimiter = config => Boolean(config?.ratelimits?.some(limit => limit.name === 'HEARTS_RATE_LIMITER'));

// The spec's "must not happen": a heart button whose taps the Worker never saves.
describe('hearts configuration', () => {
  it.skipIf(!siteConfig.hearts)('with hearts on, the Worker has its rate limiter', () => {
    expect(hasLimiter(read('wrangler.example.json')), 'wrangler.example.json').toBe(true);
    const local = read('wrangler.json');
    if (local) expect(hasLimiter(local), 'wrangler.json').toBe(true);
  });
});
