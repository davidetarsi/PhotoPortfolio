import { useState } from 'react';
import { FallbackImage } from '../ui/FallbackImage.jsx';
import { TechnologyList } from '../ui/TechnologyList.jsx';
import { primaryProjectAction } from '../software/project-pages.js';
import { ActionLink } from '../ui/ActionLink.jsx';
import { EditorialPanel } from '../ui/EditorialPanel.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { CircuitArtwork } from './CircuitArtwork.jsx';
import { ProjectChip } from './ProjectChip.jsx';
import './software-home.css';
import { personalTexts } from '../texts.it.js';

const s = personalTexts.software;
const h = s.home;

function PhotographyFallback() {
  return (
    <span className="software-home__photo-placeholder" role="img" aria-label={h.photography.unavailable}>
      {h.photography.unavailable}
    </span>
  );
}

function PhotographyCard({ site }) {
  return (
    <a className="software-home__photography" href="/fotografia">
      <span className="software-home__photo-copy">
        <span className="software-home__eyebrow">{h.photography.eyebrow}</span>
        <strong>{h.photography.title}</strong>
        <span>{h.photography.body}</span>
        <span className="software-home__text-link">
          {h.photography.link} <span aria-hidden="true">↗</span>
        </span>
      </span>
      <FallbackImage
        src={site?.heroUrl}
        alt={h.photography.alt(site?.name)}
        loading="lazy"
        fallback={<PhotographyFallback />}
      />
    </a>
  );
}

function ProjectPanel({ project, onNext, showNext }) {
  if (!project) return null;
  const action = primaryProjectAction(project);
  const detailHref = `/software/${encodeURIComponent(project.slug)}`;
  return (
    <EditorialPanel
      className="software-home__project-panel"
      id="home-project-panel"
      labelledBy="home-project-title"
    >
      <p className="software-home__eyebrow">{h.selectedEyebrow}</p>
      <h2 id="home-project-title">{project.title}</h2>
      <p className="software-home__summary">{project.summary}</p>
      <TechnologyList
        technologies={project.technologies}
        className="software-home__technologies"
        label={personalTexts.common.technologies}
      />
      <div className="software-home__project-actions">
        {action && (
          <ActionLink className="software-home__primary-action" variant="primary" href={action.href}>
            {action.label} <span aria-hidden="true">↗</span>
          </ActionLink>
        )}
        <ActionLink className="software-home__detail-action" variant="text" href={detailHref}>
          {s.actions.details}
        </ActionLink>
        {showNext && (
          <button
            className="personal-action personal-action--secondary software-home__next"
            type="button"
            data-project-next
            onClick={onNext}
          >
            {s.actions.next} <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </EditorialPanel>
  );
}

function ProjectState({ status }) {
  if (status === 'loading') {
    return (
      <StatusMessage className="software-home__state" title={h.loadingTitle}>
        {h.loadingBody}
      </StatusMessage>
    );
  }
  if (status === 'error') {
    return (
      <StatusMessage className="software-home__state" title={h.errorTitle} role="alert">
        {h.errorBody}
      </StatusMessage>
    );
  }
  return (
    <StatusMessage className="software-home__state" title={h.emptyTitle}>
      {h.emptyBody}
    </StatusMessage>
  );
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
              <span>{h.terminalTitle}</span>
              <span className="software-home__terminal-state">
                <i /> {h.terminalState}
              </span>
            </div>
            <p className="software-home__eyebrow">{h.eyebrow}</p>
            <h1 id="software-home-title">{h.greeting(site.name)}</h1>
            <p className="software-home__lede">{h.lede}</p>
          </div>
          <div className="software-home__intro-links">
            <ActionLink className="software-home__all-projects" variant="text" href="/software">
              {s.allProjects} <span aria-hidden="true">→</span>
            </ActionLink>
            <ActionLink className="software-home__about-link" variant="secondary" href="/about">
              {personalTexts.common.aboutAndContacts}
            </ActionLink>
          </div>
        </div>
        <section className="software-home__work" aria-label={h.featuredLabel}>
          {showProjects ? (
            <>
              <div className="software-home__primary-scene">
                <div className="software-home__scene-heading">
                  <span className="software-home__eyebrow">{h.featuredEyebrow}</span>
                  <span className="software-home__scene-label" aria-hidden="true">
                    {h.sceneLabel}
                  </span>
                </div>
                <div className="software-home__art-layer" aria-hidden="true">
                  <CircuitArtwork />
                </div>
                <div className="software-home__project-list" role="group" aria-label={h.selectProject}>
                  {primaryProjects.map(project => (
                    <ProjectChip
                      key={project.slug}
                      project={project}
                      selected={selectedProject?.slug === project.slug}
                      onSelect={() => setSelectedSlug(project.slug)}
                    />
                  ))}
                </div>
              </div>
              {selectedProject && (
                <span className="software-home__selection-announcement" aria-live="polite" aria-atomic="true">
                  {selectedProject.title}
                </span>
              )}
              <ProjectPanel project={selectedProject} onNext={nextProject} showNext={projects.length > 1} />
              {moreProjects.length > 0 && (
                <div className="software-home__more-projects" role="group" aria-label={h.moreProjects}>
                  {moreProjects.map(project => (
                    <ProjectChip
                      key={project.slug}
                      project={project}
                      selected={selectedProject?.slug === project.slug}
                      onSelect={() => setSelectedSlug(project.slug)}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <ProjectState status={state} />
          )}
        </section>
      </section>
      <PhotographyCard site={site} />
    </main>
  );
}

export default SoftwareHome;
