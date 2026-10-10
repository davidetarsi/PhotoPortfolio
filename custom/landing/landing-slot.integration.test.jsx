import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import landingSlot from './landing-slot.jsx';

const mocks = vi.hoisted(() => ({ fetchProjectIndex: vi.fn() }));

vi.mock('../software/project-pages.js', async importOriginal => {
  const actual = await importOriginal();
  return { ...actual, fetchProjectIndex: mocks.fetchProjectIndex };
});
vi.mock('/src/api/index.js', () => ({
  siteConfig: { name: 'Davide Tarsi', bio: 'Sviluppatore software e fotografo.' },
}));

afterEach(() => {
  document.body.replaceChildren();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  vi.clearAllMocks();
});

describe('landing slot with the real React root', () => {
  it('commits the loading content before mount returns while data and project index are pending', async () => {
    let resolveData;
    let resolveProjects;
    const data = new Promise(resolve => { resolveData = resolve; });
    mocks.fetchProjectIndex.mockReturnValue(new Promise(resolve => { resolveProjects = resolve; }));
    const container = document.createElement('div');
    document.body.append(container);

    const handle = landingSlot.mount(container, { data });

    expect(container.querySelector('#software-home-title')).not.toBeNull();
    expect(container.querySelector('.software-home__state')).not.toBeNull();
    expect(mocks.fetchProjectIndex).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveData({ site: { name: 'Davide live', heroUrl: null }, albums: [], albumsError: null });
      resolveProjects([]);
    });

    expect(container.querySelector('#software-home-title')).not.toBeNull();
    expect(container.querySelector('.software-home__state')).not.toBeNull();
    expect(container.textContent).toContain('Nessun progetto in evidenza');
    handle.destroy();
    expect(container.childElementCount).toBe(0);
  });
});
