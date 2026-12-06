import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const axeAnalyze = vi.hoisted(() => vi.fn(async () => ({ violations: [] })));
vi.mock('@axe-core/playwright', () => ({
  default: class AxeBuilder {
    analyze() {
      return axeAnalyze();
    }
  },
}));
import { runJourneys } from './journeys.js';

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => axeAnalyze.mockReset().mockResolvedValue({ violations: [] }));

class JourneyPage {
  constructor({
    photoState = 'ready',
    menuAvailable = true,
    restoreFocus = true,
    staleMarkers = false,
    catalogueFocus = true,
  } = {}) {
    this.path = '/software';
    this.history = [];
    this.gotoCalls = 0;
    this.catalogue = false;
    this.albumOpen = false;
    this.menuOpen = false;
    this.viewport = { width: 390, height: 844 };
    this.active = { tagName: 'BODY', href: null };
    this.nodes = new Map();
    this.photoState = photoState;
    this.menuAvailable = menuAvailable;
    this.restoreFocus = restoreFocus;
    this.staleMarkers = staleMarkers;
    this.catalogueFocus = catalogueFocus;
    this.catalogueFocused = false;
    this.projectCardRemoved = false;
    vi.stubGlobal('document', {
      get activeElement() {
        return page.active;
      },
    });
    const page = this;
  }
  viewportSize() {
    return this.viewport;
  }
  url() {
    return `http://local${this.path}`;
  }
  async goto(url) {
    this.gotoCalls += 1;
    this.history.push(this.path);
    this.path = new URL(url).pathname;
    this.catalogue = false;
    this.albumOpen = false;
    return { status: () => 200, ok: () => true };
  }
  async reload() {}
  async goBack() {
    this.path = this.history.pop() ?? '/';
    this.active = { tagName: 'BODY', href: null };
  }
  async evaluate(fn) {
    return fn();
  }
  async keyboardPress(key) {
    if (key === 'Escape') {
      this.albumOpen = false;
      this.menuOpen = false;
      this.active = this.restoreFocus ? (this.opener ?? this.active) : { tagName: 'BODY', href: null };
    } else if (key === 'Tab') this.active = this.nodeFor('[data-project-card] a[href="/software/packlog"]');
  }
  keyboard = { press: key => this.keyboardPress(key) };
  getByText() {
    return this.locator('loading-text');
  }
  locator(selector) {
    return new JourneyLocator(this, selector);
  }
  nodeFor(selector) {
    if (!this.nodes.has(selector))
      this.nodes.set(selector, {
        tagName: 'A',
        href: selector.match(/href="([^"]+)/)?.[1] ?? null,
        remove: () => {
          this.projectCardRemoved = true;
        },
      });
    return this.nodes.get(selector);
  }
  present(selector) {
    if (selector.includes('#software-home-title')) return this.path === '/';
    if (selector.includes('#software-index-title, #photo-albums-title'))
      return this.path === '/fotografia' && this.catalogue;
    if (selector.includes('#software-index-title')) return this.path === '/software';
    if (selector.includes('#software-project-title')) return this.path === '/software/packlog';
    if (selector.includes('#contact-heading')) return this.path === '/contatti';
    if (selector.includes('#photo-albums-title:focus')) return this.catalogueFocused;
    if (selector.includes('#photo-albums-title')) return this.path === '/fotografia' && this.catalogue;
    if (selector.includes('#photo-atlas-album[open]')) return this.albumOpen;
    if (selector.includes('dialog#photo-atlas-menu[open]')) return this.menuOpen;
    if (selector.includes('.photo-atlas__catalog .personal-status'))
      return this.path === '/fotografia' && ['error', 'empty'].includes(this.photoState);
    if (selector.includes('loading-text'))
      return this.path === '/fotografia' && this.photoState === 'loading';
    if (selector.includes('.photo-atlas__routes .photo-atlas__marker')) return this.staleMarkers;
    if (selector.includes('#photo-albums .photo-atlas__print-link'))
      return this.path === '/fotografia' && this.catalogue;
    if (selector.includes('[data-project-card]'))
      return this.path === '/software' && !this.projectCardRemoved;
    if (selector.includes('[data-compass-menu]')) return this.path === '/fotografia' && this.menuAvailable;
    if (selector.includes('[data-all-series]')) return this.path === '/fotografia';
    if (selector.includes('software-home__all-projects')) return this.path === '/';
    if (selector.includes('software-page__recovery')) return false;
    if (selector.includes('.personal-nav a[href="/fotografia"]')) return this.path === '/software';
    if (selector.includes('.personal-nav a[href="/fotografia"]')) return this.path === '/software';
    if (selector.includes('a[href="/software/packlog"]')) return this.path === '/software';
    if (selector.includes('a[href="/contatti"]')) return this.path === '/software';
    if (selector.includes('a[href="/fotografia"]')) return this.path === '/software';
    if (selector.includes('dialog#photo-atlas-menu a[href="/software"]')) return this.menuOpen;
    if (selector === 'h1') return this.path === '/fotografia';
    return false;
  }
}

class JourneyLocator {
  constructor(page, selector) {
    this.page = page;
    this.selector = selector;
    this.node = page.nodeFor(selector);
  }
  first() {
    return this;
  }
  async waitFor({ state = 'visible' } = {}) {
    const visible = this.page.present(this.selector);
    if ((state === 'visible' && !visible) || (state === 'detached' && visible))
      throw new Error(`Target not ${state}: ${this.selector}`);
  }
  async count() {
    return this.page.present(this.selector) ? 1 : 0;
  }
  async boundingBox() {
    return null;
  }
  async innerText() {
    return this.selector.includes('software-project-title') ? 'PackLog' : '';
  }
  async click() {
    const p = this.page;
    const s = this.selector;
    if (s.includes('software-home__all-projects')) p.path = '/software';
    else if (s.includes('.personal-nav a[href="/fotografia"]')) p.path = '/fotografia';
    else if (s.includes('a[href="/fotografia"]')) p.path = '/fotografia';
    else if (s.includes('data-project-card')) p.path = '/software/packlog';
    else if (s.includes('a[href="/contatti"]')) p.path = '/contatti';
    else if (s.includes('[data-all-series]')) {
      p.catalogue = true;
      p.catalogueFocused = p.catalogueFocus;
    } else if (s.includes('#photo-albums .photo-atlas__print-link')) {
      p.albumOpen = true;
      p.opener = this.node;
      p.active = this.node;
    } else if (s.includes('[data-compass-menu]')) {
      p.menuOpen = true;
      p.opener = this.node;
    } else if (s.includes('dialog#photo-atlas-menu a[href="/software"]')) {
      p.path = '/software';
      p.menuOpen = false;
    }
    this.page.active = this.node;
  }
  async focus() {
    this.page.active = this.node;
  }
  async evaluate(fn) {
    return fn(this.node);
  }
}

function pageWithMissingProjectCard() {
  const url = { value: 'http://local/software' };
  const locator = selector => ({
    first() {
      return this;
    },
    async waitFor() {
      if (selector.includes('[data-project-card]')) throw new Error('project card missing');
    },
    async count() {
      return 0;
    },
    async innerText() {
      return '';
    },
    async click() {},
    async evaluate() {
      return false;
    },
  });
  return {
    locator,
    viewportSize: () => ({ width: 390, height: 844 }),
    async goto(target) {
      url.value = target;
      return { ok: () => true };
    },
    async reload() {},
    async goBack() {},
    url: () => url.value,
    keyboard: { async press() {} },
  };
}

describe('synthetic journeys', () => {
  it('records a missing expected project target as FAIL and interrupts dependent steps', async () => {
    const result = await runJourneys({
      page: pageWithMissingProjectCard(),
      baseUrl: 'http://local',
      engine: 'chromium',
    });
    expect(result.observations.some(item => item.status === 'FAIL')).toBe(true);
    const flow = result.steps.filter(item => item.flow === 'home-software-about-contact');
    expect(flow.find(item => item.id.endsWith('find-project-card')).status).toBe('FAIL');
    expect(flow.find(item => item.id.endsWith('open-detail'))).toMatchObject({
      status: 'NOT_RUN',
      reason: 'Previous step did not complete',
    });
    expect(flow.some(item => item.id.endsWith('open-detail') && item.status === 'PASS')).toBe(false);
  });

  it('proves the real target-missing mutation becomes an explicit journey FAIL', async () => {
    const result = await runJourneys({
      page: new JourneyPage(),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'journey-negative-target', journeyTargetMissing: true },
    });
    expect(result.steps.find(item => item.id.endsWith('find-project-card'))).toMatchObject({
      status: 'FAIL',
    });
    expect(result.steps.find(item => item.id.endsWith('open-detail'))).toMatchObject({ status: 'NOT_RUN' });
    expect(
      result.observations.find(item => item.checkId === 'journey-software-detail-about-390').status,
    ).toBe('FAIL');
  });

  it('returns structured per-step records and exact viewport context', async () => {
    const result = await runJourneys({
      page: pageWithMissingProjectCard(),
      baseUrl: 'http://local',
      engine: 'webkit',
      scenario: { name: 'baseline' },
    });
    expect(
      result.steps.every(
        item =>
          typeof item.id === 'string' && ['PASS', 'FAIL', 'UNVERIFIED', 'NOT_RUN'].includes(item.status),
      ),
    ).toBe(true);
    expect(
      result.observations.every(item => item.engine === 'webkit' && item.metrics?.viewport?.width === 390),
    ).toBe(true);
  });

  it('completes the three normal flows with separate, successful axe evidence', async () => {
    const result = await runJourneys({
      page: new JourneyPage(),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'baseline' },
    });
    expect(result.observations.map(item => item.checkId)).toEqual([
      'journey-software-detail-about-390',
      'journey-photography-series-album-return-390',
      'journey-global-navigation-390',
    ]);
    expect(result.steps.filter(item => item.status !== 'PASS')).toEqual([]);
    expect(
      result.observations.every(item => item.status === 'PASS' && item.metrics.axeStatus === 'PASS'),
    ).toBe(true);
    expect(result.steps.some(item => item.id.endsWith('back-to-index'))).toBe(true);
    expect(result.steps.some(item => item.id.endsWith('escape-close-restores-map-focus'))).toBe(true);
    expect(axeAnalyze).toHaveBeenCalledTimes(4);
  });

  it('models RecoveryLinks as absent on the normal ready software index', () => {
    const page = new JourneyPage();
    page.path = '/software';
    expect(page.present('.software-page__recovery')).toBe(false);
    expect(page.present('.personal-nav a[href="/fotografia"]')).toBe(true);
  });

  it('completes the isolated global navigation via the real personal navigation link', async () => {
    const result = await runJourneys({
      page: new JourneyPage(),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'baseline', flow: 'global-only' },
    });
    expect(result.steps.map(item => item.id)).toEqual([
      'global-navigation.open-home',
      'global-navigation.home-to-software-index',
      'global-navigation.software-index-to-photography',
      'global-navigation.open-photography-menu',
      'global-navigation.menu-to-software-index',
    ]);
    expect(result.observations).toMatchObject([
      { flowId: 'global-navigation', status: 'PASS', metrics: { axeStatus: 'PASS' } },
    ]);
    expect(axeAnalyze).toHaveBeenCalledTimes(1);
  });

  it('marks each flow FAIL when its own axe scan reports violations', async () => {
    axeAnalyze.mockResolvedValue({ violations: [{ id: 'color-contrast' }] });
    const result = await runJourneys({
      page: new JourneyPage(),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'baseline' },
    });
    expect(result.observations.map(item => item.status)).toEqual(['FAIL', 'FAIL', 'FAIL']);
    expect(result.observations.every(item => item.reason?.includes('axe violation'))).toBe(true);
  });

  it.each([
    ['journey-photo-loading', 'loading'],
    ['journey-photo-error', 'error'],
    ['journey-photo-empty', 'empty'],
  ])('checks only available controls in %s state and scans both layers', async (name, photoState) => {
    const result = await runJourneys({
      page: new JourneyPage({ photoState }),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: {
        name,
        flow: 'photo-state',
        ...(photoState === 'loading'
          ? { apiMode: 'slow' }
          : photoState === 'empty'
            ? { albumCount: 0 }
            : { apiMode: 'error' }),
      },
    });
    expect(result.observations).toMatchObject([
      { checkId: `journey-photography-${photoState}-390`, status: 'PASS' },
    ]);
    expect(result.steps.every(item => item.status === 'PASS')).toBe(true);
    expect(axeAnalyze).toHaveBeenCalledTimes(2);
  });

  it('does not reload a photo state already opened by the caller', async () => {
    const page = new JourneyPage({ photoState: 'loading' });
    page.path = '/fotografia';
    const result = await runJourneys({
      page,
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'journey-photo-loading', flow: 'photo-state', apiMode: 'slow' },
    });
    expect(page.gotoCalls).toBe(0);
    expect(result.observations[0].status).toBe('PASS');
  });

  it('waits for the catalogue link to finish, focus on the catalogue title, before ending a photo state', async () => {
    const result = await runJourneys({
      page: new JourneyPage({ photoState: 'loading', catalogueFocus: false }),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'journey-photo-loading', flow: 'photo-state', apiMode: 'slow' },
    });
    expect(result.steps.find(item => item.id.endsWith('close-menu-and-exit')).status).toBe('FAIL');
  });

  it('fails a missing menu, stale empty-state markers and lost overlay focus', async () => {
    const unavailableMenu = await runJourneys({
      page: new JourneyPage({ photoState: 'loading', menuAvailable: false }),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'journey-photo-loading', flow: 'photo-state', apiMode: 'slow' },
    });
    expect(unavailableMenu.observations[0].status).toBe('FAIL');
    expect(unavailableMenu.steps.some(item => item.status === 'NOT_RUN')).toBe(true);

    const staleEmpty = await runJourneys({
      page: new JourneyPage({ photoState: 'empty', staleMarkers: true }),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'journey-photo-empty', flow: 'photo-state', albumCount: 0 },
    });
    expect(staleEmpty.observations[0].status).toBe('FAIL');

    const lostFocus = await runJourneys({
      page: new JourneyPage({ restoreFocus: false }),
      baseUrl: 'http://local',
      engine: 'chromium',
      scenario: { name: 'baseline' },
    });
    expect(
      lostFocus.observations.find(item => item.flowId === 'photography-series-album-return').status,
    ).toBe('FAIL');
  });

  it('keeps an axe scanner error UNVERIFIED and does not treat an empty result as an unrun scan', async () => {
    axeAnalyze.mockRejectedValueOnce(new Error('scanner unavailable'));
    const result = await runJourneys({
      page: new JourneyPage({ photoState: 'error' }),
      baseUrl: 'http://local',
      engine: 'webkit',
      scenario: { name: 'journey-photo-error', flow: 'photo-state', apiMode: 'error' },
    });
    expect(result.observations[0]).toMatchObject({
      status: 'UNVERIFIED',
      reason: expect.stringContaining('scanner unavailable'),
    });
    expect(result.steps[1]).toMatchObject({ status: 'UNVERIFIED' });
    expect(result.steps.at(-1).status).toBe('NOT_RUN');
  });
});
