import { describe, expect, it } from 'vitest';
import { absolutePublicUrl, validatePublicSiteOrigin } from './public-site-origin.js';

describe('validatePublicSiteOrigin', () => {
  it('treats missing values as disabled and normalizes the trailing slash', () => {
    expect(validatePublicSiteOrigin(undefined)).toBeNull();
    expect(validatePublicSiteOrigin(null)).toBeNull();
    expect(validatePublicSiteOrigin('')).toBeNull();
    expect(validatePublicSiteOrigin('   ')).toBeNull();
    expect(validatePublicSiteOrigin('https://portfolio.example/')).toBe('https://portfolio.example');
  });

  it.each([
    'http://portfolio.example',
    'https://localhost',
    'https://x.localhost',
    'https://127.0.0.1',
    'https://[::1]',
    'https://192.168.1.5',
    'https://host.local',
    'https://a.workers.dev',
    'https://workers.dev',
    'https://a.pages.dev',
    'https://pages.dev',
    'https://u:p@portfolio.example',
    'https://portfolio.example/path',
    'https://portfolio.example?q=1',
    'https://portfolio.example?',
    'https://portfolio.example#section',
    'https://portfolio.example#',
    'https://portfolio.example/\n',
    'https://portfolio.example:8443',
    'https://singlelabel',
    42,
    {},
  ])('rejects non-public or malformed origin %s', value => {
    expect(() => validatePublicSiteOrigin(value)).toThrow();
  });

  it('joins site-relative paths without allowing an alternate authority', () => {
    expect(absolutePublicUrl('/software/packlog', 'https://portfolio.example')).toBe(
      'https://portfolio.example/software/packlog',
    );
    expect(() => absolutePublicUrl('//evil.example/path', 'https://portfolio.example')).toThrow();
    expect(() => absolutePublicUrl('https://evil.example/path', 'https://portfolio.example')).toThrow();
  });
});
