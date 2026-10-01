import { useState } from 'react';
import { primaryProjectAction } from '../software/project-pages.js';
import { ActionLink } from '../ui/ActionLink.jsx';
import { EditorialPanel } from '../ui/EditorialPanel.jsx';
import { SelectionButton } from '../ui/SelectionButton.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import './software-home.css';

function CircuitDecoration() {
  return (
    <svg className="software-home__circuit" viewBox="0 0 600 320" aria-hidden="true" focusable="false">
      <path d="M20 72h133l48 48h90l54-54h80l43 43h112M20 176h88l51-51h74l45 45h77l34-34h98l54 54h39M58 278h118l51-51h93l35 35h106l46-46h66" />
      <path d="M151 72v-48h61m192 85v-46h41m-257 62v54h-50m241-12v59h52m-245 47v43h-48" />
      <circle cx="153" cy="72" r="6" /><circle cx="345" cy="66" r="6" />
      <circle cx="159" cy="125" r="6" /><circle cx="384" cy="136" r="6" />
      <circle cx="227" cy="227" r="6" /><circle cx="507" cy="216" r="6" />
      <circle className="software-home__circuit-accent" cx="523" cy="109" r="8" />
      <circle className="software-home__circuit-accent" cx="409" cy="262" r="8" />
    </svg>
  );
}

function PhotographyCard({ site }) {
  return (
    <a className="software-home__photography" href="/fotografia">
      <span className="software-home__photo-copy">
        <span className="software-home__eyebrow">Un altro sguardo</span>
        <strong>Fotografia</strong>
        <span>Sport, viaggi e luoghi da ricordare.</span>
        <span className="software-home__text-link">Esplora le fotografie <span aria-hidden="true">↗</span></span>
      </span>
      {site?.heroUrl ? (
        <img src={site.heroUrl} alt="Fotografia di Davide: una selezione dal portfolio" loading="lazy" />
      ) : (
        <span className="software-home__photo-placeholder" aria-hidden="true">F</span>
      )}
    </a>
  );
}

function ProjectPanel({ project }) {
  if (!project) return null;
  const action = primaryProjectAction(project);
  const detailHref = `/software/${encodeURIComponent(project.slug)}`;
  return (
    <EditorialPanel className="software-home__project-panel" id="home-project-panel" labelledBy="home-project-title">
      <p className="software-home__eyebrow">Progetto selezionato</p>
      <h2 id="home-project-title">{project.title}</h2>
      <p className="software-home__summary">{project.summary}</p>
      {Array.isArray(project.technologies) && project.technologies.length > 0 && (
        <ul className="software-home__technologies" aria-label="Tecnologie">
          {project.technologies.map(technology => <li key={technology}>{technology}</li>)}
        </ul>
      )}
      <div className="software-home__project-actions">
        {action && <ActionLink className="software-home__primary-action" variant="primary" href={action.href}>{action.label} <span aria-hidden="true">↗</span></ActionLink>}
        <ActionLink className="software-home__detail-action" variant="text" href={detailHref}>Dettagli del progetto</ActionLink>
      </div>
    </EditorialPanel>
  );
}

function ProjectState({ status }) {
  if (status === 'loading') {
    return <StatusMessage className="software-home__state">Caricamento dei progetti software…</StatusMessage>;
  }
  if (status === 'error') {
    return <StatusMessage className="software-home__state" role="alert">Impossibile caricare i progetti software. Puoi consultare l’indice completo.</StatusMessage>;
  }
  return <StatusMessage className="software-home__state">Nessun progetto software pubblicato in evidenza al momento.</StatusMessage>;
}

export function SoftwareHome({ site = {}, projects = [], status = 'loading' }) {
  const [selectedSlug, setSelectedSlug] = useState(projects[0]?.slug ?? null);
  const selectedProject = projects.find(project => project.slug === selectedSlug) ?? projects[0] ?? null;
  const showProjects = status === 'ready' && projects.length > 0;
  const state = status === 'ready' && projects.length === 0 ? 'empty' : status;

  return (
    <main className="software-home personal-theme" data-personal-theme="software">
      <section className="software-home__hero" aria-labelledby="software-home-title">
        <div className="software-home__intro">
          <p className="software-home__eyebrow">Software · prodotti e progetti</p>
          <h1 id="software-home-title">Ciao, sono {site.name || 'Davide'}.</h1>
          <p className="software-home__lede">Sono uno sviluppatore software e fotografo. Progetto strumenti digitali chiari, utili e fatti per essere usati.</p>
          <div className="software-home__intro-links">
            <ActionLink className="software-home__all-projects" variant="text" href="/software">Tutti i progetti <span aria-hidden="true">→</span></ActionLink>
            <ActionLink className="software-home__about-link" variant="secondary" href="/about">About e contatti</ActionLink>
          </div>
        </div>
        <CircuitDecoration />
        <div className="software-home__work" aria-label="Progetti software in evidenza">
          {showProjects ? (
            <>
              <div className="software-home__project-list" role="group" aria-label="Seleziona un progetto">
                {projects.map(project => (
                  <SelectionButton
                    className="software-home__project-chip"
                    key={project.slug}
                    data-project-select
                    controls="home-project-panel"
                    selected={selectedProject?.slug === project.slug}
                    onSelect={() => setSelectedSlug(project.slug)}
                  >
                    <span className="software-home__chip-title">{project.title}</span>
                    {Array.isArray(project.technologies) && project.technologies.length > 0 && (
                      <span className="software-home__chip-tech">{project.technologies.join(' · ')}</span>
                    )}
                  </SelectionButton>
                ))}
              </div>
              <ProjectPanel project={selectedProject} />
            </>
          ) : <ProjectState status={state} />}
        </div>
      </section>
      <PhotographyCard site={site} />
    </main>
  );
}

export default SoftwareHome;
