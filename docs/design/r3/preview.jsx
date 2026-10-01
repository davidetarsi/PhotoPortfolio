import '/src/api/base.css';
import '../../../custom/theme.css';
import '../../../custom/photography/photo-atlas.css';
import '../../../custom/navigation/nav-slot.js';
import { useState } from 'react';
import { mountPreview } from '../r2/preview-mount.js';
import { PhotoAtlas } from '../../../custom/photography/PhotoAtlas.jsx';
import navigation from '../../../custom/navigation/nav-slot.js';
import './preview.css';

const demoHero = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#b7d0d4"/><path d="M0 300Q180 210 320 290T640 250V420H0" fill="#e5d8b7"/><circle cx="450" cy="120" r="52" fill="#f4e3a5"/></svg>');
const previewSite = { name: 'Portfolio demo' };

const demoImage = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#c9dde0"/><path d="M0 300Q180 170 330 285T640 230V420H0" fill="#e5d8b7"/><circle cx="450" cy="120" r="52" fill="#f4e3a5"/></svg>');

function makeCards(count, coverMode) {
  if (count === 0) return [];
  return Array.from({ length: count }, (_, index) => ({
    slug: `demo-album-${index + 1}`,
    title: coverMode === 'long'
      ? `Serie dimostrativa ${index + 1} TitoloSenzaSpaziCheDeveAndareACapoPerVerificareIlFlussoSenzaSovrapposizioni`
      : `Serie demo ${index + 1}`,
    description: coverMode === 'long'
      ? 'DescrizioneSenzaSpaziCheDeveAndareACapoSenzaAllargareLaStampa o testo lungo con spazi per controllare la composizione.'
      : 'Descrizione dimostrativa locale.',
    coverUrl: coverMode === 'missing' ? null : coverMode === 'broken' ? 'data:image/png;base64,broken' : demoImage,
  }));
}

function PreviewApp() {
  const [count, setCount] = useState('3');
  const [coverMode, setCoverMode] = useState('normal');
  const [status, setStatus] = useState('ready');
  const [heroMode, setHeroMode] = useState('hero-normal');
  const cards = makeCards(Number(count), coverMode);
  const longIdentity = coverMode === 'long';
  const site = {
    name: longIdentity ? 'NomeSenzaSpaziPerVerificareIlRitornoACapoSenzaSovrapposizioni' : 'Portfolio demo',
    bio: longIdentity
      ? 'BioInteraSenzaSpaziPerVerificareIlFlussoNormaleEIlRitornoACapoAncheConIdentitaMoltoLunga'
      : 'R3A local atlas fixture — contenuti sintetici, senza località o fotografie reali.',
    heroUrl: heroMode === 'hero-missing' ? null : heroMode === 'hero-broken' ? 'data:image/png;base64,broken-hero' : demoHero,
  };

  return (
    <div className="r3-preview personal-theme" data-personal-theme="photography">
      <p className="r3-preview__notice">R3A local atlas fixture — demo locale, un solo atlante reale.</p>
      <div className="r3-preview__controls" aria-label="Controlli della preview locale">
        <label>Numero di serie
          <select value={count} onChange={event => setCount(event.target.value)}>
            <option value="0">0 serie</option><option value="1">1 serie</option>
            <option value="3">3 serie</option><option value="8">8 serie</option>
          </select>
        </label>
        <label>Copertina
          <select value={coverMode} onChange={event => setCoverMode(event.target.value)}>
            <option value="normal">Illustrazione locale</option><option value="long">Titolo lungo</option>
            <option value="missing">Assente</option><option value="broken">URL non valido</option>
          </select>
        </label>
        <label>Stato dei dati
          <select value={status} onChange={event => setStatus(event.target.value)}>
            <option value="ready">Disponibili</option><option value="network">Errore di rete</option>
          </select>
        </label>
        <label>Fotografia in evidenza
          <select value={heroMode} onChange={event => setHeroMode(event.target.value)}>
            <option value="hero-normal">Illustrazione locale</option><option value="hero-missing">Assente</option>
            <option value="hero-broken">URL non valido</option>
          </select>
        </label>
      </div>
      <PhotoAtlas site={site} cards={status === 'network' ? null : cards} albumsError={status === 'network' ? 'NETWORK' : null} />
    </div>
  );
}

const preview = mountPreview({
  navContainer: document.querySelector('#r3-preview-nav'),
  rootContainer: document.querySelector('#r3-preview-root'),
  navigation,
  site: previewSite,
  content: <PreviewApp />,
});

window.addEventListener('pagehide', () => preview.destroy(), { once: true });
