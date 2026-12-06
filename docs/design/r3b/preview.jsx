import '/src/api/base.css';
import '../../../custom/theme.css';
import '../../../custom/navigation/nav-slot.js';
import { useState } from 'react';
import { mountPreview } from '../r2/preview-mount.js';
import { SoftwareHome } from '../../../custom/landing/SoftwareHome.jsx';
import navigation from '../../../custom/navigation/nav-slot.js';
import './preview.css';

const demoHero = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#102b3d"/><path d="M0 300h640v120H0z" fill="#28667a"/><path d="M70 290 280 115l220 175" fill="none" stroke="#8bd5dc" stroke-width="18"/><circle cx="500" cy="110" r="42" fill="#d48db8"/></svg>');

function makeProjects(count, contentMode, actionMode) {
  return Array.from({ length: Number(count) }, (_, index) => {
    const long = contentMode === 'long';
    const project = {
      slug: `fixture-project-${index + 1}`,
      title: long
        ? `ProgettoSenzaSpazi${index + 1}PerVerificareIlRitornoACapoInUnaSchedaMoltoStretta`
        : `Progetto demo ${index + 1}`,
      summary: long
        ? 'SintesiSenzaSpaziPerVerificareIlTestoLungoDentroAlPannelloSenzaOverflowOrizzontale'
        : `Descrizione dimostrativa locale del progetto ${index + 1}.`,
      technologies: long
        ? ['TecnologiaSenzaSpaziMoltoLunga', 'TypeScript']
        : ['TypeScript', 'Vite'],
    };
    const destination = `https://example.com/${actionMode}/${index + 1}`;
    if (actionMode === 'product') project.productUrl = destination;
    if (actionMode === 'store') project.storeUrl = destination;
    if (actionMode === 'case-study') project.caseStudyUrl = destination;
    return project;
  });
}

function PreviewApp() {
  const [count, setCount] = useState('3');
  const [contentMode, setContentMode] = useState('normal');
  const [actionMode, setActionMode] = useState('product');
  const [status, setStatus] = useState('ready');
  const [heroMode, setHeroMode] = useState('normal');
  const long = contentMode === 'long';
  const site = {
    name: long ? 'DavideTarsiNomeMoltoLungoSenzaSpaziPerVerificareIlFlusso' : 'Portfolio demo',
    heroUrl: heroMode === 'missing' ? null : heroMode === 'broken' ? 'data:image/png;base64,broken-fixture' : demoHero,
  };
  const projects = makeProjects(count, contentMode, actionMode);

  return (
    <div className="r3b-preview">
      <p className="r3b-preview__notice">R3B local software fixture — dati sintetici, senza chiamate remote.</p>
      <div className="r3b-preview__controls" aria-label="Controlli della preview locale">
        <label>Numero di progetti
          <select name="project-count" value={count} onChange={event => setCount(event.target.value)}>
            <option value="0">0 progetti</option><option value="1">1 progetto</option>
            <option value="3">3 progetti</option><option value="8">8 progetti</option>
          </select>
        </label>
        <label>Lunghezza dei contenuti
          <select name="content-length" value={contentMode} onChange={event => setContentMode(event.target.value)}>
            <option value="normal">Testi brevi</option><option value="long">Testi lunghi senza spazi</option>
          </select>
        </label>
        <label>Azione primaria
          <select name="project-action" value={actionMode} onChange={event => setActionMode(event.target.value)}>
            <option value="product">Prodotto</option><option value="store">Store</option>
            <option value="case-study">Case study</option><option value="none">Assente</option>
          </select>
        </label>
        <label>Stato dei dati
          <select name="data-status" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="ready">Disponibili</option><option value="loading">Caricamento</option>
            <option value="error">Errore</option>
          </select>
        </label>
        <label>Fotografia in evidenza
          <select name="hero-state" value={heroMode} onChange={event => setHeroMode(event.target.value)}>
            <option value="normal">Illustrazione SVG locale</option><option value="missing">Assente</option>
            <option value="broken">URL non valido</option>
          </select>
        </label>
      </div>
      <SoftwareHome site={site} projects={projects} status={status} />
    </div>
  );
}

const preview = mountPreview({
  navContainer: document.querySelector('#r3b-preview-nav'),
  rootContainer: document.querySelector('#r3b-preview-root'),
  navigation,
  site: { name: 'Portfolio demo' },
  content: <PreviewApp />,
});

window.addEventListener('pagehide', () => preview.destroy(), { once: true });
