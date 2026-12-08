import { mergeTexts } from '/src/api/index.js';
import { personalTexts } from '../texts.it.js';
import { backTarget, MAIN_PAGE } from './back-target.js';
import { contactSea } from './contact-sea.js';
import { CARTOUCHE_SEED, tornOutline } from '../photography/paper/torn.js';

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

// The message after sending, split for the hand: its first sentence, then the rest.
function thanksLines(message) {
  const match = /^(.*?[.!?])\s+(\S.*)$/s.exec(message.trim());
  return match ? [match[1], match[2]] : [message.trim()];
}

/**
 * Once the form says it sent the message, the sheet drops its fields and shows that message
 * written by hand. The form's own feedback stays the one read aloud; focus, which was on the
 * button now hidden, goes back to the title.
 */
function showThanksWhenSent({ sheet, form, heading, successMessage }) {
  const feedback = form.querySelector('.contact-form__feedback');
  const cell = form.querySelector('.cartiglio__send');
  if (!feedback || !cell || !successMessage) return;
  const observer = new MutationObserver(() => {
    if (feedback.textContent.trim() !== successMessage.trim()) return;
    observer.disconnect();
    const thanks = element('p', { className: 'cartiglio__thanks', attrs: { 'aria-hidden': 'true' } });
    thanks.append(...thanksLines(successMessage).map(line => element('span', { text: line })));
    cell.prepend(thanks);
    sheet.setAttribute('data-sent', '');
    heading.tabIndex = -1;
    heading.focus();
  });
  observer.observe(feedback, { childList: true, characterData: true, subtree: true });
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
  const meta = element('p', { className: 'cartiglio__meta', text: `${copy.sheet} · ${copy.scale}` });
  const body = element('p', {
    className: 'cartiglio__body',
    text: pageTexts.about.body,
    attrs: { id: 'contact-body', 'data-field': 'texts.about.body' },
  });
  title.append(meta, heading, body);

  // One torn sheet held by tape, as on the chart: the tear clips only the paper behind
  // the form, so focus rings stay whole. Phones get a deeper tear, as the sheet is narrower.
  const paper = element('span', { className: 'cartiglio__paper', attrs: { 'aria-hidden': 'true' } });
  paper.style.setProperty('--tear-wide', tornOutline(CARTOUCHE_SEED, 0.4));
  paper.style.setProperty('--tear-narrow', tornOutline(CARTOUCHE_SEED, 0.9));
  const tape = element('span', { className: 'cartiglio__tape', attrs: { 'aria-hidden': 'true' } });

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

  form.querySelector('.cartiglio__send')?.append(foot);
  showThanksWhenSent({ sheet, form, heading, successMessage: pageTexts.about.form.successMessage });

  sheet.append(paper, tape, title, form);
  if (!foot.isConnected) sheet.append(foot);
  root.replaceChildren(contactSea('wide'), contactSea('narrow'), back, sheet);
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
