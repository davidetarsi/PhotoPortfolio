import { DEMO_PHOTOS, DEMO_PROJECTS } from './fixtures.js';
import './preview.css';

const svgNS = 'http://www.w3.org/2000/svg';
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function decorativeTrack(kind) {
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 800 260');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('review-track', `review-track--${kind}`);
  const paths = kind === 'coast'
    ? ['M0 180 C110 130 150 80 260 115 S430 220 550 155 S690 95 800 120', 'M0 202 C112 151 153 103 264 137 S430 242 554 177 S693 117 800 142', 'M0 224 C115 173 155 126 268 159 S433 264 558 199 S696 139 800 164', 'M35 78 C115 35 198 47 252 84', 'M465 42 C545 8 617 18 670 55']
    : ['M0 190h130l48-60h130l56 55h140l45-80h160M178 130V45h80m151 140v48h95', 'M0 211h139l48-60h130l56 55h140l45-80h151', 'M294 130V83h72m216 22V62h77'];
  for (const d of paths) {
    const path = document.createElementNS(svgNS, 'path'); path.setAttribute('d', d); svg.append(path);
  }
  if (kind === 'coast') {
    for (const [cx, cy] of [[180, 150], [450, 125], [680, 100]]) {
      const pin = document.createElementNS(svgNS, 'circle'); pin.setAttribute('cx', String(cx)); pin.setAttribute('cy', String(cy)); pin.setAttribute('r', '6'); svg.append(pin);
    }
  }
  return svg;
}

function makeControl(label, attr, value, active) {
  const button = element('button', label, 'review-control');
  button.type = 'button';
  button.dataset[attr] = value;
  button.setAttribute('aria-pressed', String(active));
  return button;
}

export function mountReviewBoard(root) {
  if (!(root instanceof HTMLElement)) throw new TypeError('Review root must be an HTMLElement');
  let section = 'photography';
  let state = 'ready';
  let count = 4;
  let selected = 0;
  let notice = '';

  function render(restoreFocus) {
    const list = section === 'photography' ? DEMO_PHOTOS : DEMO_PROJECTS;
    const entries = state === 'ready' || state === 'long-title' || state === 'missing-cover' ? list.slice(0, count) : [];
    const messageTitle = state === 'empty' ? 'Nessuna voce dimostrativa' : state === 'loading'
      ? 'Caricamento dimostrativo' : 'Esempio di errore nel caricamento';
    const wrapper = element('div', undefined, `review-board review-board--${section}`);
    const banner = element('p', 'Proposta R1 — dati demo · revisione locale, non pagina pubblicata', 'review-banner');
    banner.setAttribute('role', 'note');
    wrapper.append(banner);

    const controls = element('section', undefined, 'review-controls');
    controls.setAttribute('aria-label', 'Controlli della tavola demo');
    const sections = element('div', undefined, 'review-control-group');
    sections.setAttribute('role', 'group'); sections.setAttribute('aria-label', 'Sezione');
    sections.append(makeControl('Photography', 'sectionControl', 'photography', section === 'photography'));
    sections.append(makeControl('Software', 'sectionControl', 'software', section === 'software'));
    const states = element('div', undefined, 'review-control-group');
    states.setAttribute('role', 'group'); states.setAttribute('aria-label', 'Stato');
    for (const name of ['ready', 'empty', 'loading', 'error', 'missing-cover', 'long-title']) {
      states.append(makeControl(name === 'missing-cover' ? 'Copertina mancante' : name === 'long-title' ? 'Titolo lungo' : name,
        'stateControl', name, state === name));
    }
    const counts = element('div', undefined, 'review-control-group');
    counts.setAttribute('role', 'group'); counts.setAttribute('aria-label', 'Numero di voci');
    for (const number of [1, 4, 8]) counts.append(makeControl(`${number} voci`, 'countControl', String(number), count === number));
    controls.append(sections, states, counts); wrapper.append(controls);

    if (entries.length) {
      const scene = element('section', undefined, 'review-scene');
      const title = section === 'photography' ? 'Taccuino nautico' : 'Terminale · progetti';
      scene.append(decorativeTrack(section === 'photography' ? 'coast' : 'circuit'));
      scene.append(element('p', `PROPOSTA · ${title}`, 'review-eyebrow'));
      scene.append(element('h1', section === 'photography' ? 'Atlante fotografico' : 'Software e progetti'));
      scene.append(element('p', section === 'photography' ? 'Una scena editoriale, con selezione sempre accessibile.' : 'Circuito decorativo; contenuti e azioni restano leggibili.', 'review-intro'));
      if (section === 'photography') {
        const note = element('aside', undefined, 'review-identity-note');
        note.append(element('span', 'TACCUINO DI DAVIDE', 'review-eyebrow'), element('p', 'Fotografie di viaggio, sport e luoghi da ricordare. Nota dimostrativa, non testo definitivo.'));
        scene.append(note);
        const compass = element('div', 'N', 'review-compass'); compass.setAttribute('aria-hidden', 'true');
        compass.append(element('span', 'E'), element('span', 'S'), element('span', 'O')); scene.append(compass);
      }
      const group = element('div', undefined, 'review-items');
      group.setAttribute('role', 'group'); group.setAttribute('aria-label', section === 'photography' ? 'Seleziona una serie demo' : 'Seleziona un progetto demo');
      const makeItem = (entry, index, onScene) => {
        const entryTitle = state === 'long-title' && index === 0 ? entry.longTitle : entry.title;
        const item = element('button', undefined, `review-item${onScene ? ' review-item--scene' : ''}`);
        item.type = 'button'; item.dataset.selectItem = String(index); item.dataset.title = entryTitle;
        item.setAttribute('aria-pressed', String(index === selected));
        item.setAttribute('aria-label', `${section === 'photography' ? 'Serie' : 'Progetto'}: ${entryTitle}`);
        const art = element('span', undefined, 'review-art'); art.setAttribute('aria-hidden', 'true');
        const artSvg = document.createElementNS(svgNS, 'svg'); artSvg.setAttribute('viewBox', '0 0 100 72'); artSvg.setAttribute('aria-hidden', 'true');
        const rect = document.createElementNS(svgNS, 'rect'); rect.setAttribute('x', '4'); rect.setAttribute('y', '4'); rect.setAttribute('width', '92'); rect.setAttribute('height', '64'); rect.setAttribute('rx', '3');
        const circle = document.createElementNS(svgNS, 'circle'); circle.setAttribute('cx', String(24 + index * 7)); circle.setAttribute('cy', '28'); circle.setAttribute('r', '14');
        const path = document.createElementNS(svgNS, 'path'); path.setAttribute('d', 'M8 60 39 31l18 18 13-13 22 24');
        artSvg.append(rect, circle, path); art.append(artSvg);
        const missingAsset = state === 'missing-cover' && index === 0;
        const artLabel = element('span', missingAsset ? section === 'photography' ? 'Copertina non disponibile · illustrazione demo' : 'Screenshot non disponibile · illustrazione demo' : 'Illustrazione demo', 'review-art-label');
        if (missingAsset) artLabel.dataset.coverFallback = '';
        item.append(art, artLabel, element('span', entryTitle, 'review-item-title'));
        if (section === 'software') item.append(element('span', entry.technology, 'review-item-meta'));
        return item;
      };
      entries.slice(0, 3).forEach((entry, index) => group.append(makeItem(entry, index, true)));
      scene.append(group); wrapper.append(scene);
      if (entries.length > 3) {
        const extra = element('section', undefined, 'review-extra');
        extra.setAttribute('aria-label', section === 'photography' ? 'Altre serie dimostrative' : 'Altri progetti dimostrativi');
        extra.append(element('h2', section === 'photography' ? 'Altre serie' : 'Altri progetti'));
        const extraList = element('ul', undefined, 'review-extra-list');
        entries.slice(3).forEach((entry, offset) => {
          const row = element('li'); row.append(makeItem(entry, offset + 3, false)); extraList.append(row);
        });
        extra.append(extraList); wrapper.append(extra);
      }
      const panel = element('section', undefined, 'review-panel');
      panel.setAttribute('aria-label', section === 'photography' ? 'Giornale di bordo' : 'Scheda tecnica');
      const selectedEntry = entries[selected] ?? entries[0];
      const selectedTitle = state === 'long-title' && selected === 0 ? selectedEntry.longTitle : selectedEntry.title;
      const heading = element('h2', selectedTitle); heading.dataset.panelTitle = '';
      const live = element('div', undefined, 'review-panel-live'); live.setAttribute('aria-live', 'polite'); live.setAttribute('aria-atomic', 'true'); live.append(heading);
      panel.append(element('p', section === 'photography' ? 'GIORNALE DI BORDO · DEMO' : 'SCHEDA TECNICA · DEMO', 'review-eyebrow'), live);
      panel.append(element('p', state === 'missing-cover' ? section === 'photography' ? 'Copertina non disponibile; contenuto testuale conservato.' : 'Screenshot non disponibile; il chip tecnico mantiene titolo e metadati.' : section === 'photography' ? selectedEntry.description : selectedEntry.summary, 'review-panel-copy'));
      if (state === 'missing-cover') panel.append(element('p', section === 'photography' ? 'Copertina non disponibile' : 'Screenshot non disponibile', 'review-cover-fallback'));
      const actions = element('div', undefined, 'review-actions');
      const demo = element('button', section === 'photography' ? 'Apri album demo' : 'Apri progetto demo', 'review-action'); demo.type = 'button'; demo.dataset.demoAction = 'open';
      const previewAction = element('button', section === 'photography' ? 'Sfoglia serie demo' : 'Vedi caso demo', 'review-action'); previewAction.type = 'button'; previewAction.dataset.demoAction = 'browse';
      const next = element('button', section === 'photography' ? 'Prossima serie →' : 'Prossimo progetto →', 'review-action'); next.type = 'button'; next.dataset.nextItem = '';
      next.disabled = entries.length < 2;
      actions.append(demo, previewAction, next); panel.append(actions);
      if (notice) { const message = element('p', notice, 'review-notice'); message.dataset.demoNotice = ''; message.setAttribute('role', 'status'); panel.append(message); }
      wrapper.append(panel);
      if (section === 'software') {
        const teaser = element('aside', undefined, 'review-teaser'); teaser.append(element('span', 'TEASER · PROPOSTA', 'review-eyebrow'), element('strong', 'Photography'), element('p', 'Blocco in flusso sotto la scheda; non copre la CTA Software.'));
        wrapper.append(teaser);
        const comparison = element('section', undefined, 'review-themes'); comparison.setAttribute('aria-label', 'Confronto proposto dei temi Software');
        const sample = (tone, eyebrow) => {
          const article = element('article', undefined, `review-editorial-sample review-editorial-sample--${tone}`);
          article.dataset.editorialSample = tone;
          article.append(element('p', eyebrow, 'review-eyebrow'));
          article.append(element('h3', 'Archivio tascabile'));
          const body = element('p', 'Un piccolo strumento per tenere insieme note, raccolte e percorsi digitali. Testo dimostrativo, non descrive un prodotto pubblicato.');
          body.dataset.sampleBody = ''; article.append(body);
          article.append(element('ul', undefined, 'review-sample-tags'));
          article.querySelector('ul').append(element('li', 'Raccolte'), element('li', 'Ricerca'));
          const link = element('span', 'Leggi il caso di studio ↗', 'review-sample-link'); link.dataset.sampleLink = ''; article.append(link);
          const code = element('code', '<a href="/software/demo">Leggi il caso</a>');
          const codeBlock = element('pre'); codeBlock.append(code); article.append(codeBlock);
          return article;
        };
        comparison.append(sample('dark', 'CAMPIONE SCURO · PROPOSTA'), sample('light', 'CAMPIONE CHIARO · ATTUALE'));
        wrapper.append(comparison);
      }
    } else {
      const empty = element('section', undefined, 'review-message');
      empty.append(decorativeTrack('coast'));
      const messageHeading = element('h1', messageTitle); messageHeading.dataset.panelTitle = '';
      empty.append(messageHeading);
      const message = element('p', state === 'empty' ? 'Non ci sono elementi da mostrare in questo esempio.' : state === 'loading' ? 'La tavola mostra qui uno stato di caricamento leggibile.' : 'Il contenuto non è disponibile. Questa tavola non invia richieste.');
      message.dataset.panelMessage = ''; empty.append(message); wrapper.append(empty);
      if (state === 'empty' || state === 'error') {
        const recovery = element('button', state === 'empty' ? 'Mostra di nuovo i dati demo' : 'Riprova esempio', 'review-action');
        recovery.type = 'button';
        if (state === 'empty') recovery.dataset.returnReady = '';
        else recovery.dataset.retry = '';
        empty.append(recovery);
      }
    }
    root.replaceChildren(wrapper);
    if (restoreFocus) root.querySelector(restoreFocus)?.focus();
  }

  function handleClick(event) {
    const target = event.target.closest('button');
    if (!target || !root.contains(target)) return;
    const focusAttr = target.dataset.sectionControl !== undefined ? 'section-control' : target.dataset.stateControl !== undefined ? 'state-control' : target.dataset.countControl !== undefined ? 'count-control' : target.dataset.selectItem !== undefined ? 'select-item' : target.dataset.nextItem !== undefined ? 'next-item' : target.dataset.demoAction !== undefined ? 'demo-action' : target.dataset.retry !== undefined ? 'retry' : target.dataset.returnReady !== undefined ? 'return-ready' : null;
    const focusValue = focusAttr === 'section-control' ? target.dataset.sectionControl : focusAttr === 'state-control' ? target.dataset.stateControl : focusAttr === 'count-control' ? target.dataset.countControl : focusAttr === 'select-item' ? target.dataset.selectItem : focusAttr === 'demo-action' ? target.dataset.demoAction : '';
    const focus = focusAttr ? `[data-${focusAttr}="${focusValue}"]` : null;
    if (target.dataset.sectionControl) { section = target.dataset.sectionControl; state = 'ready'; selected = 0; notice = ''; }
    else if (target.dataset.stateControl) { state = target.dataset.stateControl; selected = 0; notice = ''; }
    else if (target.dataset.countControl) { count = Number(target.dataset.countControl); selected = 0; notice = ''; }
    else if (target.dataset.selectItem !== undefined) { selected = Number(target.dataset.selectItem); notice = ''; }
    else if (target.dataset.nextItem !== undefined) { const max = Math.min(count, section === 'photography' ? DEMO_PHOTOS.length : DEMO_PROJECTS.length); selected = (selected + 1) % max; notice = ''; }
    else if (target.dataset.demoAction !== undefined) { notice = 'Azione dimostrativa: nessun album o progetto viene aperto.'; }
    else if (target.dataset.returnReady !== undefined || target.dataset.retry !== undefined) { state = 'ready'; selected = 0; notice = ''; }
    else return;
    render(target.dataset.retry !== undefined || target.dataset.returnReady !== undefined ? '[data-select-item="0"]' : focus);
  }
  root.addEventListener('click', handleClick);
  render();
  return { destroy() { root.removeEventListener('click', handleClick); } };
}

const reviewRoot = document.querySelector('[data-review-root]');
if (reviewRoot) mountReviewBoard(reviewRoot);
