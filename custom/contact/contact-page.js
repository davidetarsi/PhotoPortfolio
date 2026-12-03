import { mergeTexts } from '/src/api/index.js';
import { personalTexts } from '../texts.it.js';
import { backTarget, MAIN_PAGE } from './back-target.js';

const FIELDS = [
  ['name', 'namePlaceholder'],
  ['email', 'emailPlaceholder'],
  ['subject', 'subjectPlaceholder'],
  ['message', 'messagePlaceholder'],
];

function element(tag, { className, text, attrs = {} } = {}) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el;
}

/**
 * The cartouche labels its cells: each field of the template's form gets a visible label,
 * with the text the template used as placeholder, so no field relies on a placeholder.
 */
function labelFields(form, formTexts) {
  for (const [name, key] of FIELDS) {
    const field = form.querySelector(`[name="${name}"]`);
    if (!field) continue;
    field.id = `contact-${name}`;
    field.removeAttribute('placeholder');
    field.removeAttribute('aria-label');
    const label = element('label', { className: 'cartiglio__label', text: formTexts[key] });
    label.htmlFor = field.id;
    field.before(label);
  }
}

/**
 * The send button and its feedback share one cell of the cartouche, so the ruled grid
 * stays whole under the fields. The form keeps its own references to both: moving them
 * changes nothing in how it sends.
 */
function sendCell(form) {
  const cell = element('div', { className: 'cartiglio__send' });
  const submit = form.querySelector('.contact-form__submit');
  const feedback = form.querySelector('.contact-form__feedback');
  // The anti-spam check too: when Cloudflare keeps it invisible, it leaves no empty cell.
  const turnstile = form.querySelector('.contact-form__turnstile');
  if (!submit) return;
  submit.replaceWith(cell);
  if (turnstile) cell.append(turnstile);
  cell.append(submit);
  if (feedback) cell.append(feedback);
}

/**
 * Renders the contact page into `root`: the back link and the cartouche with the form.
 * Title, text and the message after sending come from the dashboard when it saved them.
 * @param {object} deps
 * @param {Element} deps.root
 * @param {{history: History, location: Location}} deps.win
 * @param {string} deps.referrer - document.referrer.
 * @param {object} deps.texts - config/texts.config.js.
 * @param {object} deps.siteConfig
 * @param {() => Promise<{site: object, turnstileSitekey?: string}>} deps.context
 * @param {(config: object, texts: object) => HTMLFormElement} deps.createForm
 * @returns {Promise<{site: object}>}
 */
export async function mountContactPage({ root, win, referrer, texts, siteConfig, context, createForm }) {
  const { site, turnstileSitekey } = await context();
  const pageTexts = mergeTexts(texts, site.texts);
  const copy = personalTexts.contact;

  const back = element('a', { className: 'contact-back', attrs: { href: MAIN_PAGE } });
  back.append(element('span', { text: '←', attrs: { 'aria-hidden': 'true' } }), ` ${copy.back}`);
  back.addEventListener('click', event => {
    // cmd, ctrl, shift or the middle button open the chart elsewhere: the browser does that.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const where = { referrer, origin: win.location.origin, historyLength: win.history.length };
    if (backTarget(where).kind !== 'history') return;
    event.preventDefault();
    win.history.back();
  });

  const sheet = element('section', {
    className: 'cartiglio',
    attrs: { 'aria-labelledby': 'contact-heading' },
  });
  const title = element('div', { className: 'cartiglio__title' });
  const heading = element('h1', {
    className: 'cartiglio__heading',
    text: pageTexts.about.heading,
    attrs: { id: 'contact-heading', 'data-field': 'texts.about.heading' },
  });
  const meta = element('p', { className: 'cartiglio__meta' });
  meta.append(element('span', { text: copy.sheet }), element('span', { text: copy.scale }));
  const body = element('p', {
    className: 'cartiglio__body',
    text: pageTexts.about.body,
    attrs: { id: 'contact-body', 'data-field': 'texts.about.body' },
  });
  title.append(heading, meta, body);

  const form = createForm(
    { ...siteConfig, turnstileSitekey: turnstileSitekey ?? siteConfig.turnstileSitekey },
    pageTexts,
  );
  form.classList.add('cartiglio__form');
  labelFields(form, pageTexts.about.form);
  sendCell(form);

  const foot = element('p', {
    className: 'cartiglio__foot',
    text: copy.author(new Date().getFullYear(), site.name),
  });

  sheet.append(title, form, foot);
  root.replaceChildren(back, sheet);
  return { site };
}

/**
 * Mounts the page and then tells it is ready, even when mounting failed: the dashboard
 * preview waits for that signal. The failure still surfaces, after the signal.
 * @param {{owner: {destroyed: boolean, ready: Function}, mount: () => Promise<{site: object}>}} deps
 */
export async function startContactPage({ owner, mount }) {
  let site = null;
  try {
    ({ site } = await mount());
  } finally {
    if (!owner.destroyed) owner.ready({ site });
  }
}
