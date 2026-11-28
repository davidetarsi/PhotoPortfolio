import { useState } from 'react';
import { ActionLink } from '../ui/ActionLink.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { personalTexts } from '../texts.it.js';

const s = personalTexts.software;
const t = s.index;

function RecoveryLinks() {
  return (
    <nav className="software-page__recovery" aria-label={personalTexts.common.otherSections}>
      <ActionLink variant="text" href="/about">{personalTexts.common.aboutAndContacts}</ActionLink>
      <ActionLink variant="text" href="/fotografia">{personalTexts.nav.photography}</ActionLink>
    </nav>
  );
}

function ProjectCard({ project }) {
  const [coverFailed, setCoverFailed] = useState(false);
  const hasCover = typeof project.cover === 'string' && project.cover.length > 0 && !coverFailed;
  const monogram = project.title.trim().slice(0, 1).toLocaleUpperCase(personalTexts.locale);

  return (
    <article className="software-card" data-project-card>
      <a className="software-card__link" href={`/software/${project.slug}`}>
        <span className="software-card__cover" aria-hidden="true">
          {hasCover ? (
            <img src={project.cover} alt="" loading="lazy" onError={() => setCoverFailed(true)} />
          ) : (
            <span className="software-card__cover-fallback" data-cover-fallback>{monogram || 'S'}</span>
          )}
        </span>
        <span className="software-card__content">
          <span className="software-card__eyebrow">{s.projectEyebrow}</span>
          <h2 className="software-card__title">{project.title}</h2>
          <p className="software-card__summary">{project.summary}</p>
          {Array.isArray(project.technologies) && project.technologies.length > 0 && (
            <span className="software-card__technologies" aria-label={personalTexts.common.technologies}>
              {project.technologies.map((technology) => <span key={technology}>{technology}</span>)}
            </span>
          )}
          <span className="software-card__more">{s.actions.discover} <span aria-hidden="true">→</span></span>
        </span>
      </a>
    </article>
  );
}

export function SoftwareIndex({ projects = [], status = 'ready' }) {
  const safeProjects = Array.isArray(projects) ? projects : [];

  return (
    <section className="software-page software-index personal-theme" data-personal-theme="software" aria-labelledby="software-index-title">
      <header className="software-page__intro">
        <p className="software-page__eyebrow">{t.eyebrow}</p>
        <h1 id="software-index-title">{t.title}</h1>
        <p>{t.intro}</p>
      </header>

      {status === 'loading' ? (
        <StatusMessage className="software-page__message" title={t.loadingTitle}>
          <p>{t.loadingBody}</p>
          <RecoveryLinks />
        </StatusMessage>
      ) : status === 'error' ? (
        <StatusMessage className="software-page__message" role="alert" title={t.errorTitle}>
          <p>{t.errorBody}</p>
          <RecoveryLinks />
        </StatusMessage>
      ) : status === 'empty' || (status === 'ready' && safeProjects.length === 0) ? (
        <StatusMessage className="software-page__message" title={t.emptyTitle}>
          <p>{t.emptyBody}</p>
          <RecoveryLinks />
        </StatusMessage>
      ) : (
        <div className="software-index__grid">
          {safeProjects.map((project) => <ProjectCard key={project.slug} project={project} />)}
        </div>
      )}
    </section>
  );
}
