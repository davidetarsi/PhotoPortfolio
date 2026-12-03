import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { siteConfig } from './site.config.js';

// A path, not a URL: under jsdom new URL('../x', import.meta.url) loses the directory.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = name => {
  const file = resolve(root, name);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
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
