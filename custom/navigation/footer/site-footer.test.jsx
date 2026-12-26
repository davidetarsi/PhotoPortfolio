import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { mountSiteFooter, useSiteFooter } from './site-footer.js';

const site = links => ({ name: 'Davide Tarsi', links: links.map(url => ({ url })) });
const container = () => document.getElementById('site-footer');
const hrefs = () => [...container().querySelectorAll('a')].map(link => link.getAttribute('href'));

function Page({ site: value }) {
  useSiteFooter(value);
  return null;
}
const settle = () => act(async () => new Promise(resolve => setTimeout(resolve, 20)));

beforeEach(() => {
  document.body.innerHTML = '<div id="site-footer"></div>';
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe('the site footer', () => {
  it("shows the copyright and the site's links, and goes away when destroyed", async () => {
    const handle = await mountSiteFooter(site(['https://instagram.com/x']));
    expect(container().querySelector('footer.site-footer').textContent).toContain('©');
    expect(hrefs()).toEqual(['https://instagram.com/x']);
    handle.destroy();
    expect(container().childElementCount).toBe(0);
  });

  it('waits for the site, follows it when it changes and leaves with the page', async () => {
    const view = render(<Page site={null} />);
    await settle();
    expect(container().childElementCount).toBe(0);
    view.rerender(<Page site={site(['https://instagram.com/old'])} />);
    view.rerender(<Page site={site(['https://instagram.com/new'])} />);
    await settle();
    expect(container().querySelectorAll('.site-footer')).toHaveLength(1);
    expect(hrefs()).toEqual(['https://instagram.com/new']);
    view.unmount();
    expect(container().childElementCount).toBe(0);
  });

  it('does nothing on a page without a place for it', async () => {
    document.body.replaceChildren();
    render(<Page site={site([])} />);
    await settle();
    expect(document.querySelector('.site-footer')).toBeNull();
  });
});
