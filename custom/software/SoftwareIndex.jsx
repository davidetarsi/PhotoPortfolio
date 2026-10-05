import { useState } from 'react';
import { ActionLink } from '../ui/ActionLink.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';

function RecoveryLinks() {
  return (
    <nav className="software-page__recovery" aria-label="Altre sezioni del sito">
      <ActionLink variant="text" href="/about">About e contatti</ActionLink>
      <ActionLink variant="text" href="/fotografia">Fotografia</ActionLink>
    </nav>
  );
}

function ProjectCard({ project }) {
  const [coverFailed, setCoverFailed] = useState(false);
  const hasCover = typeof project.cover === 'string' && project.cover.length > 0 && !coverFailed;
  const monogram = project.title.trim().slice(0, 1).toLocaleUpperCase('it-IT');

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
          <span className="software-card__eyebrow">Progetto software</span>
          <h2 className="software-card__title">{project.title}</h2>
          <p className="software-card__summary">{project.summary}</p>
          {Array.isArray(project.technologies) && project.technologies.length > 0 && (
            <span className="software-card__technologies" aria-label="Tecnologie">
              {project.technologies.map((technology) => <span key={technology}>{technology}</span>)}
            </span>
          )}
          <span className="software-card__more">Scopri il progetto <span aria-hidden="true">→</span></span>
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
        <p className="software-page__eyebrow">Lavori e prodotti</p>
        <h1 id="software-index-title">Progetti software</h1>
        <p>Prodotti e strumenti che ho progettato e sviluppato. Ogni scheda racconta il progetto e come provarlo.</p>
      </header>

      {status === 'loading' ? (
        <StatusMessage className="software-page__message" title="Caricamento dei progetti">
          <p>Sto caricando i progetti software.</p>
          <RecoveryLinks />
        </StatusMessage>
      ) : status === 'error' ? (
        <StatusMessage className="software-page__message" role="alert" title="Progetti temporaneamente non disponibili">
          <p>Non è stato possibile caricare i progetti. Riprova tra qualche minuto.</p>
          <RecoveryLinks />
        </StatusMessage>
      ) : status === 'empty' || (status === 'ready' && safeProjects.length === 0) ? (
        <StatusMessage className="software-page__message" title="Nessun progetto pubblicato">
          <p>I progetti saranno raccolti qui quando saranno pronti per essere condivisi.</p>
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
