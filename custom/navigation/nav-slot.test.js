import { afterEach, describe, expect, it } from 'vitest';
import navSlot from './nav-slot.js';
import { normalizedPath, personalLinks } from './personal-links.js';

const originalUrl = window.location.href;
const container = document.createElement('div');

function mountAt(pathname, name = 'Davide Tarsi') {
  window.history.replaceState({}, '', pathname);
  const handle = navSlot.mount(container, { site: { name } });
  return { handle, nav: container.querySelector('nav') };
}

afterEach(() => {
  container.replaceChildren();
  window.history.replaceState({}, '', originalUrl);
});

describe('personal navigation slot', () => {
  it('shares the established destinations and path matching semantics', () => {
    expect(personalLinks.map(({ label, href }) => [label, href])).toEqual([
      ['Software', '/software'],
      ['Fotografia', '/fotografia'],
      ['Contatti', '/contatti'],
    ]);
    expect(
      personalLinks.map(({ matches }) =>
        ['/software/progetto', '/fotografia', '/contatti', '/album'].map(matches),
      ),
    ).toEqual([
      [true, false, false, false],
      [false, true, false, false],
      [false, false, true, false],
    ]);
    expect(['/', '/software/', '/fotografia///'].map(normalizedPath)).toEqual([
      '/',
      '/software',
      '/fotografia',
    ]);
  });

  it('mounts semantic navigation in order with the site name as an escaped text node', () => {
    const { nav } = mountAt('/', '<img src=x onerror=alert(1)>');
    expect(nav?.getAttribute('aria-label')).toBe('Navigazione principale');
    expect([...nav.querySelectorAll('a')].map(link => [link.textContent, link.getAttribute('href')])).toEqual(
      [
        ['<img src=x onerror=alert(1)>', '/'],
        ['Fotografia', '/fotografia'],
        ['Contatti', '/contatti'],
      ],
    );
    expect(nav.querySelector('span[aria-disabled="true"]')?.textContent).toBe('Software');
    expect(nav.querySelector('img')).toBeNull();
  });

  it.each([
    ['/', 0],
    ['/software', 1],
    ['/software/esempio', 1],
    ['/fotografia', 2],
    ['/contatti', 3],
  ])('marks only the matching page current at %s', (pathname, currentIndex) => {
    const { nav } = mountAt(pathname);
    const current = [...nav.querySelectorAll('[aria-current="page"]')];
    expect(current).toHaveLength(1);
    expect(current[0]).toBe(nav.querySelectorAll('a, span')[currentIndex]);
  });

  it('does not guess the current section for an unknown album path', () => {
    const { nav } = mountAt('/album-ignoto');
    expect(nav.querySelector('a[aria-current="page"]')).toBeNull();
  });

  it('cleans up the navigation when destroyed', () => {
    const { handle } = mountAt('/software');
    handle.destroy();
    expect(container.querySelector('nav')).toBeNull();
  });
});
