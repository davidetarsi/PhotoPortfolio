import { describe, expect, it, vi } from 'vitest';

vi.mock('./analytics.js', () => ({ startAnalytics: vi.fn() }));

const { startAnalytics } = await import('./analytics.js');
const { startPage } = await import('./page.js');

describe('startPage and analytics', () => {
  it('starts Cloudflare Web Analytics with every public page', () => {
    startPage('analytics-check');
    expect(startAnalytics).toHaveBeenCalled();
  });

  it('keeps the page going when analytics fail', () => {
    startAnalytics.mockImplementationOnce(() => {
      throw new Error('blocked');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(startPage('analytics-broken').destroyed).toBe(false);
  });
});
