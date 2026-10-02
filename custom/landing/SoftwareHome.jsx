import { useState } from 'react';
import { primaryProjectAction } from '../software/project-pages.js';
import { ActionLink } from '../ui/ActionLink.jsx';
import { EditorialPanel } from '../ui/EditorialPanel.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { CircuitArtwork } from './CircuitArtwork.jsx';
import { ProjectChip } from './ProjectChip.jsx';
import './software-home.css';

function PhotographyFallback() {
  return <span className="software-home__photo-placeholder" role="img" aria-label="Fotografia non disponibile">Fotografia non disponibile</span>;
}

function PhotographyImage({ src }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <PhotographyFallback />
    : <img src={src} alt="Fotografia di Davide: una selezione dal portfolio" loading="lazy" onError={() => setFailed(true)} />;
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
      {site?.heroUrl ? <PhotographyImage key={site.heroUrl} src={site.heroUrl} /> : <PhotographyFallback />}
    </a>
  );
}

function ProjectPanel({ project, onNext, showNext }) {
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
        {showNext && <button className="personal-action personal-action--secondary software-home__next" type="button" data-project-next onClick={onNext}>Prossimo progetto <span aria-hidden="true">→</span></button>}
      </div>
    </EditorialPanel>
  );
}

function ProjectState({ status }) {
  if (status === 'loading') {
    return <StatusMessage className="software-home__state" title="Caricamento dei progetti">Attendi qualche istante mentre preparo la selezione Software.</StatusMessage>;
  }
  if (status === 'error') {
    return <StatusMessage className="software-home__state" title="Progetti software non disponibili" role="alert">Non è stato possibile caricare la selezione. Puoi consultare l’indice completo.</StatusMessage>;
  }
  return <StatusMessage className="software-home__state" title="Nessun progetto in evidenza">Al momento non ci sono progetti software pubblicati in questa selezione.</StatusMessage>;
}

export function SoftwareHome({ site = {}, projects = [], status = 'loading' }) {
  const [selectedSlug, setSelectedSlug] = useState(projects[0]?.slug ?? null);
  const selectedProject = projects.find(project => project.slug === selectedSlug) ?? projects[0] ?? null;
  const showProjects = status === 'ready' && projects.length > 0;
  const state = status === 'ready' && projects.length === 0 ? 'empty' : status;
  const primaryProjects = projects.slice(0, 3);
  const moreProjects = projects.slice(3);
  const nextProject = () => {
    const current = projects.findIndex(project => project.slug === selectedProject?.slug);
    setSelectedSlug(projects[(current + 1) % projects.length]?.slug ?? null);
  };

  return (
    <main className="software-home personal-theme" data-personal-theme="software">
      <section className="software-home__hero" aria-labelledby="software-home-title">
        <div className="software-home__intro">
          <div className="software-home__terminal">
            <div className="software-home__terminal-bar" aria-hidden="true">
              <span>DT // PORTFOLIO</span><span className="software-home__terminal-state"><i /> SESSIONE PERSONALE</span>
            </div>
            <p className="software-home__eyebrow">Software · prodotti e progetti</p>
            <h1 id="software-home-title">Ciao, sono {site.name || 'Davide'}.</h1>
            <p className="software-home__lede">Sono uno sviluppatore software e fotografo. Progetto strumenti digitali chiari, utili e fatti per essere usati.</p>
          </div>
          <div className="software-home__intro-links">
            <ActionLink className="software-home__all-projects" variant="text" href="/software">Tutti i progetti <span aria-hidden="true">→</span></ActionLink>
            <ActionLink className="software-home__about-link" variant="secondary" href="/about">About e contatti</ActionLink>
          </div>
        </div>
        <section className="software-home__work" aria-label="Progetti software in evidenza">
          {showProjects ? (
            <>
              <div className="software-home__primary-scene">
                <div className="software-home__scene-heading">
                  <span className="software-home__eyebrow">Selezione in evidenza</span>
                  <span className="software-home__scene-label" aria-hidden="true">CIRCUITO // A</span>
                </div>
                <div className="software-home__art-layer" aria-hidden="true"><CircuitArtwork /></div>
                <div className="software-home__project-list" role="group" aria-label="Seleziona un progetto">
                  {primaryProjects.map(project => <ProjectChip key={project.slug} project={project} selected={selectedProject?.slug === project.slug} onSelect={() => setSelectedSlug(project.slug)} />)}
                </div>
              </div>
              {selectedProject && <span className="software-home__selection-announcement" aria-live="polite" aria-atomic="true">{selectedProject.title}</span>}
              <ProjectPanel project={selectedProject} onNext={nextProject} showNext={projects.length > 1} />
              {moreProjects.length > 0 && (
                <div className="software-home__more-projects" role="group" aria-label="Altri progetti">
                  {moreProjects.map(project => <ProjectChip key={project.slug} project={project} selected={selectedProject?.slug === project.slug} onSelect={() => setSelectedSlug(project.slug)} />)}
                </div>
              )}
            </>
          ) : <ProjectState status={state} />}
        </section>
      </section>
      <PhotographyCard site={site} />
    </main>
  );
}

export default SoftwareHome;
