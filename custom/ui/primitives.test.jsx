import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionLink } from './ActionLink.jsx';
import { EditorialPanel } from './EditorialPanel.jsx';
import { SelectionButton } from './SelectionButton.jsx';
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

  it('renders a native selection button with controlled pressed state and click callback', async () => {
    const onSelect = vi.fn();
    const el = await render(
      <SelectionButton
        selected
        controls="panel"
        onSelect={onSelect}
        type="submit"
        aria-pressed="false"
        aria-label="Seleziona un progetto"
      >
        Titolo lungo
      </SelectionButton>,
    );
    const button = el.querySelector('button');
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe('panel');
    expect(button.getAttribute('aria-label')).toBe('Seleziona un progetto');
    expect(button.classList.contains('personal-selection')).toBe(true);
    await act(async () => button.click());
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('does not select when disabled', async () => {
    const onSelect = vi.fn();
    const el = await render(
      <SelectionButton disabled onSelect={onSelect}>
        Non disponibile
      </SelectionButton>,
    );
    const button = el.querySelector('button');
    expect(button.disabled).toBe(true);
    await act(async () => button.click());
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('forwards a native onClick alongside the selection callback', async () => {
    const onSelect = vi.fn();
    const onClick = vi.fn();
    const el = await render(
      <SelectionButton onSelect={onSelect} onClick={onClick}>
        Entrambe le callback
      </SelectionButton>,
    );
    await act(async () => el.querySelector('button').click());
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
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

  it('renders an editorial section with optional heading association but no live region', async () => {
    const el = await render(
      <EditorialPanel id="details" labelledBy="details-title" className="page-panel">
        <h2 id="details-title">Dettagli</h2>
        <p>Corpo esteso</p>
      </EditorialPanel>,
    );
    const panel = el.querySelector('section');
    expect(panel.id).toBe('details');
    expect(panel.getAttribute('aria-labelledby')).toBe('details-title');
    expect(panel.classList.contains('personal-editorial')).toBe(true);
    expect(panel.classList.contains('page-panel')).toBe(true);
    expect(panel.hasAttribute('aria-live')).toBe(false);
    expect(panel.getAttribute('role')).toBeNull();
  });
});
