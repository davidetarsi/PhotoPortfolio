import { TechnologyList } from '../ui/TechnologyList.jsx';
import { ProjectCover } from './ProjectCover.jsx';
import { ActionLink } from '../ui/ActionLink.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { personalTexts } from '../texts.it.js';

const s = personalTexts.software;
const t = s.index;

function RecoveryLinks() {
  return (
    <nav className="software-page__recovery" aria-label={personalTexts.common.otherSections}>
      <ActionLink variant="text" href="/about">
        {personalTexts.common.aboutAndContacts}
      </ActionLink>
      <ActionLink variant="text" href="/fotografia">
        {personalTexts.nav.photography}
      </ActionLink>
    </nav>
  );
}

function ProjectCard({ project }) {
  return (
    <article className="software-card" data-project-card>
      <a className="software-card__link" href={`/software/${project.slug}`}>
        <ProjectCover project={project} block="software-card" as="span" loading="lazy" />
        <span className="software-card__content">
          <span className="software-card__eyebrow">{s.projectEyebrow}</span>
          <h2 className="software-card__title">{project.title}</h2>
          <p className="software-card__summary">{project.summary}</p>
          <TechnologyList
            technologies={project.technologies}
            variant="tags"
            className="software-card__technologies"
            label={personalTexts.common.technologies}
          />
          <span className="software-card__more">
            {s.actions.discover} <span aria-hidden="true">→</span>
          </span>
        </span>
      </a>
    </article>
  );
}

export function SoftwareIndex({ projects = [], status = 'ready' }) {
  const safeProjects = Array.isArray(projects) ? projects : [];

  return (
    <section
      className="software-page software-index personal-theme"
      data-personal-theme="software"
      aria-labelledby="software-index-title"
    >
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
          {safeProjects.map(project => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      )}
    </section>
  );
}
