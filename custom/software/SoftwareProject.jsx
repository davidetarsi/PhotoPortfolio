import { useState } from 'react';
import { primaryProjectAction } from './project-pages.js';
import './software-pages.css';

function Cover({ project }) {
  const [failed, setFailed] = useState(false);
  const hasCover = typeof project.cover === 'string' && project.cover.length > 0 && !failed;
  const monogram = project.title.trim().slice(0, 1).toLocaleUpperCase('it-IT');

  return (
    <div className="software-project__cover" aria-hidden="true">
      {hasCover ? (
        <img src={project.cover} alt="" fetchPriority="high" onError={() => setFailed(true)} />
      ) : (
        <span className="software-project__cover-fallback" data-cover-fallback>{monogram || 'S'}</span>
      )}
    </div>
  );
}

function ProjectMetadata({ project }) {
  const dates = [project.startedAt, project.completedAt].filter(Boolean);
  const years = [...new Set(dates.map((date) => date.slice(0, 4)))];
  const period = years.length === 2 ? `${years[0]}–${years[1]}` : years[0];

  if (!project.role && !period) return null;

  return (
    <dl className="software-project__metadata">
      {project.role && <div><dt>Il mio ruolo</dt><dd>{project.role}</dd></div>}
      {period && <div><dt>Periodo</dt><dd>{period}</dd></div>}
    </dl>
  );
}

export function SoftwareProject({ project, status = 'ready' }) {
  if (status === 'not-found' || !project) {
    return (
      <section className="software-page software-project" aria-labelledby="software-project-not-found" role="status">
        <h1 id="software-project-not-found">Progetto non trovato</h1>
        <p>Questo progetto non è disponibile o non esiste.</p>
        <a className="software-project__back" href="/software">Tutti i progetti</a>
      </section>
    );
  }

  if (status === 'error') {
    return (
      <section className="software-page software-project" aria-labelledby="software-project-error" role="alert">
        <h1 id="software-project-error">Progetto temporaneamente non disponibile</h1>
        <p>Non è stato possibile caricare il progetto. Riprova tra qualche minuto.</p>
        <a className="software-project__back" href="/software">Tutti i progetti</a>
      </section>
    );
  }

  const action = primaryProjectAction(project);
  const technologies = Array.isArray(project.technologies) ? project.technologies : [];
  const bodyHtml = typeof project.bodyHtml === 'string' ? project.bodyHtml : '';

  return (
    <article className="software-page software-project" aria-labelledby="software-project-title">
      <a className="software-project__back" href="/software">← Tutti i progetti</a>
      <header className="software-project__header">
        <div className="software-project__copy">
          <p className="software-page__eyebrow">Progetto software</p>
          <h1 id="software-project-title">{project.title}</h1>
          <p className="software-project__summary">{project.summary}</p>
          <ProjectMetadata project={project} />
          <div className="software-project__actions">
            {action && <a className="software-project__primary" href={action.href} target="_blank" rel="noreferrer">{action.label}</a>}
            {project.repositoryUrl && (
              <a className="software-project__repository" href={project.repositoryUrl} target="_blank" rel="noreferrer">
                Vedi il repository pubblico
              </a>
            )}
          </div>
        </div>
        <Cover project={project} />
      </header>

      {technologies.length > 0 && (
        <section className="software-project__technology-section" aria-labelledby="software-project-technologies">
          <h2 id="software-project-technologies">Tecnologie</h2>
          <ul className="software-project__technologies">
            {technologies.map((technology) => <li key={technology}>{technology}</li>)}
          </ul>
        </section>
      )}

      {/* bodyHtml proviene dagli artefatti M5 sanitizzati durante la build. */}
      {bodyHtml.trim() && (
        <section className="software-project__case-study" aria-label="Case study" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
      )}
    </article>
  );
}
