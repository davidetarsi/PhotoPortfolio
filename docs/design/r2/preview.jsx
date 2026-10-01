import '/src/api/base.css';
import '../../../custom/theme.css';
import '../../../custom/software/software-pages.css';
import { createRoot } from 'react-dom/client';
import { SoftwareHome } from '../../../custom/landing/SoftwareHome.jsx';
import { PhotoAtlas } from '../../../custom/photography/PhotoAtlas.jsx';
import { SoftwareIndex } from '../../../custom/software/SoftwareIndex.jsx';
import { SoftwareProject } from '../../../custom/software/SoftwareProject.jsx';
import nav from '../../../custom/navigation/nav-slot.js';
import './preview.css';

const previewItems = Array.from({ length: 8 }, (_, index) => ({
  slug: `demo-project-${index + 1}`,
  title: `Progetto demo ${index + 1} con titolo lungo per verificare la composizione e il ritorno a capo`,
  summary: 'Dati sintetici per controllare la gerarchia e la leggibilità dei componenti.',
  technologies: ['TypeScript', 'CSS'],
}));

const albums = previewItems.map((item, index) => ({
  slug: `demo-album-${index + 1}`,
  title: `Serie demo ${index + 1} con titolo lungo per verificare la scheda selezionata`,
  description: 'Descrizione dimostrativa; nessuna fotografia o località reale.',
  coverUrl: null,
}));

const caseStudyHtml = '<h2 id="case-study-example">Case study dimostrativo</h2><p>Markup statico e sintetico per verificare i titoli, i link e i blocchi di codice.</p><p><a href="#case-study-example">Link interno di esempio</a> e <code>const demo = true;</code>.</p><pre><code>function esempio() {\n  return "solo demo";\n}</code></pre>';
const sampleProject = { ...previewItems[0], bodyHtml: caseStudyHtml };
const site = { name: 'Portfolio demo', bio: 'Dati dimostrativi locali per la review R2.', heroUrl: null };

function DemoSection({ title, children }) {
  return <section className="r2-preview__section"><h2 className="r2-preview__label">{title}</h2>{children}</section>;
}

const container = document.querySelector('#r2-preview-root');
const chrome = document.createElement('div');
chrome.className = 'r2-preview__chrome';
container.append(chrome);
const navHandle = nav.mount(chrome, { site });
const root = createRoot(container);

root.render(
  <div className="r2-preview">
    <p className="r2-preview__notice">R2 — dati demo, componenti reali, non pubblicati</p>
    <div className="r2-preview__grid">
      <DemoSection title="Home Software — otto selezioni">
        <SoftwareHome site={site} projects={previewItems} status="ready" />
      </DemoSection>
      <DemoSection title="Atlante Photography — otto copertine assenti">
        <PhotoAtlas site={site} cards={albums} albumsError={null} />
      </DemoSection>
      <DemoSection title="Indice Software — otto schede">
        <SoftwareIndex projects={previewItems} status="ready" />
      </DemoSection>
      <DemoSection title="Dettaglio Software — testo, link e codice">
        <SoftwareProject project={sampleProject} status="ready" />
      </DemoSection>
    </div>
  </div>,
);

window.addEventListener('pagehide', () => {
  root.unmount();
  navHandle.destroy();
}, { once: true });
