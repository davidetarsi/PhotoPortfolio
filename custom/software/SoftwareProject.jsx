import { useState } from 'react';
import { primaryProjectAction } from './project-pages.js';
import { ActionLink } from '../ui/ActionLink.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { personalTexts } from '../texts.it.js';

const s = personalTexts.software;
const t = s.project;

function Cover({ project }) {
  const [failed, setFailed] = useState(false);
  const hasCover = typeof project.cover === 'string' && project.cover.length > 0 && !failed;
  const monogram = project.title.trim().slice(0, 1).toLocaleUpperCase(personalTexts.locale);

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
      {project.role && <div><dt>{t.role}</dt><dd>{project.role}</dd></div>}
      {period && <div><dt>{t.period}</dt><dd>{period}</dd></div>}
    </dl>
  );
}

export function SoftwareProject({ project, status = 'ready' }) {
  if (status === 'loading') {
    return (
      <StatusMessage className="software-page software-project personal-theme" data-personal-theme="software" aria-labelledby="software-project-loading" role="status">
        <h1 id="software-project-loading">{t.loadingTitle}</h1>
        <p>{t.loadingBody}</p>
        <ActionLink className="software-project__back" variant="text" href="/software">{s.allProjects}</ActionLink>
      </StatusMessage>
    );
  }

  if (status === 'error') {
    return (
      <StatusMessage className="software-page software-project personal-theme" data-personal-theme="software" aria-labelledby="software-project-error" role="alert">
        <h1 id="software-project-error">{t.errorTitle}</h1>
        <p>{t.errorBody}</p>
        <ActionLink className="software-project__back" variant="text" href="/software">{s.allProjects}</ActionLink>
      </StatusMessage>
    );
  }

  if (status === 'not-found' || !project) {
    return (
      <StatusMessage className="software-page software-project personal-theme" data-personal-theme="software" aria-labelledby="software-project-not-found" role="status">
        <h1 id="software-project-not-found">{t.notFoundTitle}</h1>
        <p>{t.notFoundBody}</p>
        <ActionLink className="software-project__back" variant="text" href="/software">{s.allProjects}</ActionLink>
      </StatusMessage>
    );
  }

  const action = primaryProjectAction(project);
  const technologies = Array.isArray(project.technologies) ? project.technologies : [];
  const bodyHtml = typeof project.bodyHtml === 'string' ? project.bodyHtml : '';

  return (
    <article className="software-page software-project personal-theme" data-personal-theme="software" aria-labelledby="software-project-title">
      <ActionLink className="software-project__back" variant="text" href="/software">← {s.allProjects}</ActionLink>
      <header className="software-project__header">
        <div className="software-project__copy">
          <p className="software-page__eyebrow">{s.projectEyebrow}</p>
          <h1 id="software-project-title">{project.title}</h1>
          <p className="software-project__summary">{project.summary}</p>
          <ProjectMetadata project={project} />
          <div className="software-project__actions">
            {action && <ActionLink className="software-project__primary" variant="primary" href={action.href} target="_blank" rel="noreferrer">{action.label}</ActionLink>}
            {project.repositoryUrl && (
              <ActionLink className="software-project__repository" variant="secondary" href={project.repositoryUrl} target="_blank" rel="noreferrer">
                {s.actions.repository}
              </ActionLink>
            )}
          </div>
        </div>
        <Cover project={project} />
      </header>

      {technologies.length > 0 && (
        <section className="software-project__technology-section" aria-labelledby="software-project-technologies">
          <h2 id="software-project-technologies">{personalTexts.common.technologies}</h2>
          <ul className="software-project__technologies">
            {technologies.map((technology) => <li key={technology}>{technology}</li>)}
          </ul>
        </section>
      )}

      {/* bodyHtml proviene dagli artefatti M5 sanitizzati durante la build. */}
      {bodyHtml.trim() && (
        <section className="software-project__case-study" aria-label={t.caseStudy} dangerouslySetInnerHTML={{ __html: bodyHtml }} />
      )}
    </article>
  );
}
