import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionLink } from './ActionLink.jsx';
import { StatusMessage } from './StatusMessage.jsx';

const roots = [];

async function render(node) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () => root.render(node));
  return container;
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('personal UI primitives', () => {
  it('renders an anchor with forwarded navigation attributes and primary variant', async () => {
    const el = await render(
      <ActionLink
        href="https://example.test"
        target="_blank"
        rel="noreferrer"
        className="page-action"
        variant="primary"
      >
        Apri &lt;album&gt;
      </ActionLink>,
    );
    const link = el.querySelector('a');
    expect(link.getAttribute('href')).toBe('https://example.test');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    expect(link.className).toContain('personal-action');
    expect(link.className).toContain('personal-action--primary');
    expect(link.className).toContain('page-action');
    expect(link.textContent).toBe('Apri <album>');
    expect(link.querySelector('album')).toBeNull();
  });

  it('supports the secondary and text action variants', async () => {
    const el = await render(
      <>
        <ActionLink href="/one">Uno</ActionLink>
        <ActionLink href="/two" variant="text">
          Due
        </ActionLink>
      </>,
    );
    expect(el.querySelectorAll('.personal-action--secondary')).toHaveLength(1);
    expect(el.querySelectorAll('.personal-action--text')).toHaveLength(1);
  });

  it.each(['status', 'alert'])('renders a titled %s message without injecting markup', async role => {
    const unsafeText = '<img src=x onerror=run()>';
    const el = await render(
      <StatusMessage role={role} title="Avviso">
        {unsafeText} Testo sicuro
      </StatusMessage>,
    );
    const message = el.querySelector('[role]');
    expect(message.getAttribute('role')).toBe(role);
    expect(message.classList.contains('personal-status')).toBe(true);
    expect(message.querySelector('h2')?.textContent).toBe('Avviso');
    expect(message.querySelector('img')).toBeNull();
    expect(message.textContent).toContain(unsafeText);
    expect(message.textContent).toContain('Testo sicuro');
  });
});
