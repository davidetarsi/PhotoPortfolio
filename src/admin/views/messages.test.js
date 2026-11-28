import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderMessages } from './messages.js';
import { texts } from '../../../config/texts.config.js';

const M = [
  { id: 'b', name: 'Lucia', email: 'l@e.it', message: 'Secondo', receivedAt: 2000 },
  { id: 'a', name: 'Mario', email: 'm@e.it', subject: 'Matrimonio', message: 'Primo', receivedAt: 1000 },
];

let root, deps;
beforeEach(() => {
  root = document.createElement('div');
  deps = {
    api: { listMessages: vi.fn(async () => ({ ok: true, data: { messages: M } })),
           deleteMessage: vi.fn(async () => ({ ok: true })) },
    confirm: () => true,
    say: vi.fn(),
  };
});

describe('renderMessages', () => {
  it('mostra un elemento per messaggio, con nome e testo', async () => {
    await renderMessages(root, deps, texts);
    expect(root.querySelectorAll('.admin-message')).toHaveLength(2);
    expect(root.textContent).toContain('Lucia');
    expect(root.textContent).toContain('Secondo');
  });

  it('mostra il subject quando c e', async () => {
    await renderMessages(root, deps, texts);
    expect(root.textContent).toContain('Matrimonio');
  });

  it('offre un mailto per rispondere', async () => {
    await renderMessages(root, deps, texts);
    const link = root.querySelector('a[href^="mailto:"]');
    expect(link.getAttribute('href')).toContain('l@e.it');
  });

  it('mostra come testo il markup scritto da un visitatore', async () => {
    deps.api.listMessages = vi.fn(async () => ({ ok: true, data: { messages: [{
      id: 'x', name: '<meta http-equiv="refresh" content="0;url=https://evil.test">Eva',
      email: 'e@e.it', subject: '<a href="https://evil.test">Fattura</a>',
      message: '<img src=x onerror="alert(1)"><b>ciao</b>', receivedAt: 1,
    }] } }));
    await renderMessages(root, deps, texts);
    expect(root.querySelector('meta, img, b, a[href^="https://"]')).toBeNull();
    expect(root.querySelector('.admin-message__name').textContent).toContain('<meta');
    expect(root.querySelector('.admin-message__subject').textContent).toBe('<a href="https://evil.test">Fattura</a>');
    expect(root.querySelector('.admin-message__body').textContent).toContain('onerror');
  });

  it('non lascia uscire l email dall attributo del mailto', async () => {
    deps.api.listMessages = vi.fn(async () => ({ ok: true, data: { messages: [{
      id: 'x', name: 'Eva', email: 'a"onfocus="alert(1)@e.it', message: 'ciao', receivedAt: 1,
    }] } }));
    await renderMessages(root, deps, texts);
    const link = root.querySelector('.admin-message__reply');
    expect(link.hasAttribute('onfocus')).toBe(false);
    expect(link.getAttribute('href')).toBe('mailto:a%22onfocus%3D%22alert(1)@e.it');
  });

  it('elimina un messaggio e lo toglie dall elenco', async () => {
    await renderMessages(root, deps, texts);
    root.querySelector('.admin-message__delete').click();
    await vi.waitFor(() => expect(deps.api.deleteMessage).toHaveBeenCalledWith('b'));
  });

  it('non elimina se l utente annulla', async () => {
    deps.confirm = () => false;
    await renderMessages(root, deps, texts);
    root.querySelector('.admin-message__delete').click();
    expect(deps.api.deleteMessage).not.toHaveBeenCalled();
  });

  it('mostra il messaggio di elenco vuoto', async () => {
    deps.api.listMessages = async () => ({ ok: true, data: { messages: [] } });
    await renderMessages(root, deps, texts);
    expect(root.textContent).toContain(texts.admin.messages.empty);
  });

  it('avvisa se il caricamento fallisce', async () => {
    deps.api.listMessages = async () => ({ ok: false });
    await renderMessages(root, deps, texts);
    expect(deps.say).toHaveBeenCalledWith(texts.admin.messages.loadError, true);
  });
});
