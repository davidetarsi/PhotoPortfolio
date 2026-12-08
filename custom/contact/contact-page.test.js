import { afterEach, describe, expect, it, vi } from 'vitest';
import { texts } from '../../config/texts.config.js';
import { mountContactPage, startContactPage } from './contact-page.js';

const ORIGIN = window.location.origin;

function fakeForm() {
  // The template's form: four fields with placeholders, no labels.
  const form = document.createElement('form');
  form.innerHTML = `
    <input name="name" placeholder="x"><input name="email" placeholder="x">
    <input name="subject" placeholder="x"><textarea name="message" placeholder="x"></textarea>
    <div class="contact-form__turnstile"></div>
    <button class="contact-form__submit" type="submit">Spedisci</button>
    <p class="contact-form__feedback"></p>`;
  return form;
}

async function mount({ siteTexts = {}, referrer = '', historyLength = 2 } = {}) {
  const root = document.createElement('main');
  document.body.replaceChildren(root);
  const win = { history: { back: vi.fn(), length: historyLength }, location: { origin: ORIGIN } };
  const createForm = vi.fn(fakeForm);
  await mountContactPage({
    root,
    win,
    referrer,
    texts,
    siteConfig: { turnstileSitekey: '' },
    context: async () => ({ site: { name: 'Davide Tarsi', texts: siteTexts }, turnstileSitekey: 'key-1' }),
    createForm,
  });
  return { root, win, createForm };
}

afterEach(() => document.body.replaceChildren());

describe('mountContactPage', () => {
  it('shows the title and the text, both editable from the dashboard', async () => {
    const { root } = await mount();
    const heading = root.querySelector('h1');
    expect(heading.textContent).toBe('Scrivimi');
    expect(heading.dataset.field).toBe('texts.about.heading');
    const body = root.querySelector('[data-field="texts.about.body"]');
    expect(body.textContent).toBe(
      "Hai un'idea da propormi? Che sia un progetto, una collaborazione o una birra, ti risponderò il prima possibile (soprattutto se è per una birra).",
    );
  });

  it('shows the title saved in the dashboard over the default', async () => {
    const { root } = await mount({ siteTexts: { 'about.heading': 'Ciao' } });
    expect(root.querySelector('h1').textContent).toBe('Ciao');
  });

  it('builds the form with the runtime anti-spam key and the merged texts', async () => {
    const { createForm } = await mount({ siteTexts: { 'about.form.successMessage': 'Arrivato!' } });
    const [config, pageTexts] = createForm.mock.calls[0];
    expect(config.turnstileSitekey).toBe('key-1');
    expect(pageTexts.about.form.successMessage).toBe('Arrivato!');
  });

  it('gives every field a visible label instead of a placeholder', async () => {
    const { root } = await mount();
    const labels = [...root.querySelectorAll('label')];
    expect(labels.map(l => l.textContent)).toEqual([
      'Il tuo nome',
      'La tua email',
      'Di cosa si tratta',
      'Il tuo messaggio',
    ]);
    for (const [label, name] of labels.map((l, i) => [l, ['name', 'email', 'subject', 'message'][i]])) {
      const field = root.querySelector(`#${label.htmlFor}`);
      expect(field.name).toBe(name);
      expect(field.hasAttribute('placeholder')).toBe(false);
    }
  });

  it('shows the cartouche of the chart: sheet, scale and author', async () => {
    const { root } = await mount();
    expect(root.textContent).toContain('Carta n. 02');
    expect(root.textContent).toContain('Scala 1:1');
    expect(root.textContent).toContain(`© ${new Date().getFullYear()} Davide Tarsi`);
  });

  it('keeps the send button and its feedback in one cell of the cartouche', async () => {
    const { root } = await mount();
    const cell = root.querySelector('.cartiglio__send');
    expect(cell.querySelector('.contact-form__submit')).not.toBeNull();
    expect(cell.querySelector('.contact-form__feedback')).not.toBeNull();
  });

  it('keeps the anti-spam check in the send cell, so an invisible one leaves no empty cell', async () => {
    const { root } = await mount();
    expect(root.querySelector('.cartiglio__send .contact-form__turnstile')).not.toBeNull();
  });

  it('has one link only, back to the chart', async () => {
    const { root } = await mount();
    const links = root.querySelectorAll('a[href]');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/fotografia');
    expect(links[0].textContent).toContain('Torna alla carta');
  });

  it('goes back in history when the visitor came from the site', async () => {
    const { root, win } = await mount({ referrer: `${ORIGIN}/fotografia` });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    root.querySelector('a[href]').dispatchEvent(click);
    expect(win.history.back).toHaveBeenCalledOnce();
    expect(click.defaultPrevented).toBe(true);
  });

  it.each([
    ['cmd', { metaKey: true }],
    ['ctrl', { ctrlKey: true }],
    ['shift', { shiftKey: true }],
    ['alt', { altKey: true }],
    ['the middle button', { button: 1 }],
  ])('leaves a click with %s to the browser, to open the chart elsewhere', async (_name, init) => {
    const { root, win } = await mount({ referrer: `${ORIGIN}/fotografia` });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
    root.querySelector('a[href]').dispatchEvent(click);
    expect(win.history.back).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(false);
  });

  it('follows the link in a new tab opened from the site', async () => {
    const { root, win } = await mount({ referrer: `${ORIGIN}/fotografia`, historyLength: 1 });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    root.querySelector('a[href]').dispatchEvent(click);
    expect(win.history.back).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(false);
  });

  it('follows the link when the page was opened directly', async () => {
    const { root, win } = await mount({ referrer: '' });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    root.querySelector('a[href]').dispatchEvent(click);
    expect(win.history.back).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(false);
  });
});

describe('startContactPage', () => {
  it('tells the page is ready with the site once mounted', async () => {
    const owner = { destroyed: false, ready: vi.fn() };
    await startContactPage({ owner, mount: async () => ({ site: { name: 'Davide' } }) });
    expect(owner.ready).toHaveBeenCalledWith({ site: { name: 'Davide' } });
  });

  it('still tells the page is ready when mounting fails, so the dashboard preview does not wait forever', async () => {
    const owner = { destroyed: false, ready: vi.fn() };
    const failure = new Error('broken');
    await expect(startContactPage({ owner, mount: async () => Promise.reject(failure) })).rejects.toBe(
      failure,
    );
    expect(owner.ready).toHaveBeenCalledWith({ site: null });
  });

  it('says nothing once the page is gone', async () => {
    const owner = { destroyed: true, ready: vi.fn() };
    await startContactPage({ owner, mount: async () => ({ site: {} }) });
    expect(owner.ready).not.toHaveBeenCalled();
  });
});

describe('contact page on the chart (anteprima del 08/12/2026)', () => {
  it('lays the chart sea behind the sheet: grid, depths and free islands, hidden from readers', async () => {
    const { root } = await mount();
    const seas = [...root.querySelectorAll('[data-contact-sea]')];
    // One drawing for wide screens and one for phones, each with its own islands.
    expect(seas.map(sea => sea.dataset.contactSea)).toEqual(['wide', 'narrow']);
    for (const sea of seas) {
      expect(sea.getAttribute('aria-hidden')).toBe('true');
      expect(sea.querySelectorAll('[data-island]').length).toBeGreaterThan(0);
      expect(sea.querySelectorAll('[data-depth]').length).toBeGreaterThan(0);
      expect(sea.querySelector('[data-island] path').getAttribute('d')).toMatch(/^M[\d.-]+,[\d.-]+L/);
    }
  });

  it('keeps the depths apart, so no two numbers overlap', async () => {
    const { root } = await mount();
    for (const sea of root.querySelectorAll('[data-contact-sea]')) {
      const points = [...sea.querySelectorAll('[data-depth]')].map(d => [
        Number(d.getAttribute('x')),
        Number(d.getAttribute('y')),
      ]);
      for (const [i, [x, y]] of points.entries())
        for (const [x2, y2] of points.slice(i + 1))
          expect(Math.hypot(x - x2, y - y2)).toBeGreaterThanOrEqual(60);
    }
  });

  it('draws the same sea at every visit', async () => {
    const first = (await mount()).root.querySelector('[data-contact-sea]').innerHTML;
    const second = (await mount()).root.querySelector('[data-contact-sea]').innerHTML;
    expect(second).toBe(first);
  });

  it('puts the form on one torn sheet held by tape, upright', async () => {
    const { root } = await mount();
    const sheet = root.querySelector('.cartiglio');
    const paper = sheet.querySelector(':scope > .cartiglio__paper');
    expect(paper.getAttribute('aria-hidden')).toBe('true');
    // contact.css picks the tear by width: lighter on wide screens, deeper on phones.
    expect(paper.style.getPropertyValue('--tear-wide')).toMatch(/^polygon\(/);
    expect(paper.style.getPropertyValue('--tear-narrow')).toMatch(/^polygon\(/);
    expect(sheet.querySelector(':scope > .cartiglio__tape')).not.toBeNull();
    expect(root.querySelector('.cartiglio__meta').textContent).toBe('Carta n. 02 · Scala 1:1');
  });

  it('after sending, swaps the fields for the thanks written by hand, and moves focus there', async () => {
    const { root } = await mount();
    const sheet = root.querySelector('.cartiglio');
    const feedback = root.querySelector('.contact-form__feedback');
    feedback.textContent = 'Messaggio arrivato, grazie. Ti rispondo presto.';
    await vi.waitFor(() => expect(sheet.hasAttribute('data-sent')).toBe(true));
    const thanks = root.querySelector('.cartiglio__thanks');
    expect([...thanks.children].map(line => line.textContent)).toEqual([
      'Messaggio arrivato, grazie.',
      'Ti rispondo presto.',
    ]);
    // The live feedback already speaks the message: the hand-written copy is for the eyes,
    // and focus goes back to the sheet's title, since the button it was on is gone.
    expect(thanks.getAttribute('aria-hidden')).toBe('true');
    expect(document.activeElement).toBe(root.querySelector('#contact-heading'));
  });

  it('stays on the form when sending fails', async () => {
    const { root } = await mount();
    root.querySelector('.contact-form__feedback').textContent = texts.about.form.errorMessage;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(root.querySelector('.cartiglio').hasAttribute('data-sent')).toBe(false);
  });
});
