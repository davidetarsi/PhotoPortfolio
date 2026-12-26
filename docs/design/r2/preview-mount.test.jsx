import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { mountPreview } from './preview-mount.js';
import nav from '../../../custom/navigation/nav-slot.js';

const mounts = [];

beforeEach(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(async () => {
  for (const { handle, host } of mounts.splice(0)) {
    await act(async () => handle.destroy());
    host.remove();
  }
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('R2 preview mount', () => {

  it('keeps the real navigation outside the React content root and cleans both up', async () => {
    const host = document.createElement('div');
    host.innerHTML = '<header></header><main></main>';
    document.body.append(host);
    const navContainer = host.querySelector('header');
    const rootContainer = host.querySelector('main');
    let handle;

    await act(async () => {
      handle = mountPreview({
        navContainer,
        rootContainer,
        navigation: nav,
        site: { name: 'Portfolio demo' },
        content: <p>Anteprima R2</p>,
      });
    });
    mounts.push({ handle, host });

    expect(navContainer.querySelector('.personal-nav')).not.toBeNull();
    expect(rootContainer.textContent).toBe('Anteprima R2');

    await act(async () => handle.destroy());
    expect(navContainer.querySelector('.personal-nav')).toBeNull();
    expect(rootContainer.childElementCount).toBe(0);
  });
});
