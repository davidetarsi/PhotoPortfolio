import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchSite: vi.fn(),
  fetchAlbums: vi.fn(),
  fetchConfig: vi.fn(),
  slot: vi.fn(),
  mountChrome: vi.fn(),
}));

vi.mock('../providers/data.js', () => ({
  fetchSite: mocks.fetchSite,
  fetchAlbums: mocks.fetchAlbums,
  fetchConfig: mocks.fetchConfig,
}));
vi.mock('../shared/validateConfig.js', () => ({ validateSiteConfig: vi.fn() }));
vi.mock('../core/custom-slots.js', () => ({ slot: mocks.slot }));
vi.mock('../core/chrome.js', () => ({ mountChrome: mocks.mountChrome }));

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  document.body.innerHTML =
    '<nav id="site-nav"></nav><div id="landing"></div><footer id="site-footer"></footer>';
  mocks.fetchSite.mockResolvedValue({ ok: true, data: { name: 'Davide', bio: '', hero: null, social: {} } });
  mocks.fetchAlbums.mockResolvedValue({ ok: true, data: [] });
  mocks.fetchConfig.mockResolvedValue({ ok: true, data: { r2PublicUrl: '' } });
});
afterEach(() => vi.restoreAllMocks());

describe('home page mount ordering', () => {
  it('waits until landing has committed its first content before starting chrome', async () => {
    const landingModule = deferred();
    const destroy = vi.fn();
    mocks.slot.mockImplementation(name => (name === 'landing' ? landingModule.promise : Promise.resolve({})));
    mocks.mountChrome.mockImplementation(() => {
      expect(document.querySelector('#landing .first-content')).not.toBeNull();
    });

    const pageImport = import('./index.js');
    await vi.waitFor(() => expect(mocks.fetchSite).toHaveBeenCalledTimes(1));
    expect(mocks.mountChrome).not.toHaveBeenCalled();

    landingModule.resolve({
      mount(container) {
        const content = document.createElement('main');
        content.className = 'first-content';
        container.append(content);
        return { destroy };
      },
    });
    await pageImport;

    expect(mocks.mountChrome).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('starts chrome after a landing mount failure is reported and contained', async () => {
    const error = new Error('landing unavailable');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.slot.mockResolvedValue({
      mount: () => {
        throw error;
      },
    });

    await import('./index.js');

    expect(log).toHaveBeenCalledWith('Mount for page "home" failed.', error);
    expect(mocks.mountChrome).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
