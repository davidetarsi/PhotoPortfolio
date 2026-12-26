import './project-overlay.css';
import { useEffect } from 'react';
import { FallbackImage } from '../ui/FallbackImage.jsx';
import { PersonalDialog } from '../ui/PersonalDialog.jsx';
import { personalTexts } from '../texts.it.js';
import { projectHref } from './addresses.js';
import { isOpenSource, kicker, languageColor, projectPhotoUrl } from './data/public.js';

const t = personalTexts.software.page;
export const PROJECT_DIALOG = 'software-project';

function Links({ project }) {
  const { product, store, repository } = project.links;
  const links = [
    product && [product, t.links.product],
    store && [store, t.links.store],
    repository && [repository, isOpenSource(project) ? t.links.repository : t.code],
  ].filter(Boolean);
  if (links.length === 0) return null;
  return (
    <p className="software-project__links">
      {links.map(([href, text]) => (
        <a
          key={href + text}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t.newTab(text)}
        >
          {text}
        </a>
      ))}
    </p>
  );
}

function Block({ block, project, r2PublicUrl }) {
  if (block.type === 'text')
    return (
      <section className="software-project__block software-project__text">
        {block.heading && <h3>{block.heading}</h3>}
        {block.text && <p>{block.text}</p>}
      </section>
    );
  return (
    <figure
      className="software-project__block software-project__photo"
      data-upright={block.height > block.width ? '' : undefined}
    >
      <FallbackImage
        src={projectPhotoUrl(r2PublicUrl, project.slug, block.name)}
        fallback={<span className="software-project__missing">{t.photoMissing}</span>}
        alt={block.caption || t.photoAlt(project.title)}
        width={block.width}
        height={block.height}
        loading="lazy"
        decoding="async"
      />
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>
  );
}

function Project({ project, categories, r2PublicUrl }) {
  const { summary, language, technologies, blocks } = project;
  const line = kicker(project, categories);
  return (
    <>
      <div className="software-project__top">
        {line && <p className="software-project__kicker">{line}</p>}
        {summary && <p className="software-project__summary">{summary}</p>}
        {(language || technologies.length > 0) && (
          <p className="software-project__made">
            {language && (
              <span>
                <i
                  className="software-project__dot"
                  aria-hidden="true"
                  style={{ backgroundColor: languageColor(language) ?? undefined }}
                />
                {language}
              </span>
            )}
            {technologies.length > 0 && <span>{technologies.join(' · ')}</span>}
          </p>
        )}
        <Links project={project} />
      </div>
      {blocks.map(block => (
        <Block key={block.id} block={block} project={project} r2PublicUrl={r2PublicUrl} />
      ))}
    </>
  );
}

/**
 * The page of a project, over the board as an album is over the chart.
 * @param {object} props
 * @param {string} props.slug
 * @param {object} props.doc
 * @param {'loading' | 'error' | 'ready'} props.status
 * @param {string} props.r2PublicUrl
 * @param {string} props.siteName
 * @param {() => void} props.onClose
 * @param {() => void} props.onRetry
 * @param {HTMLElement | null} props.returnFocusTo
 * @param {{current: HTMLElement | null}} props.fallbackFocusRef
 */
export function ProjectOverlay({
  slug,
  doc,
  status,
  r2PublicUrl,
  siteName,
  onClose,
  onRetry,
  returnFocusTo,
  fallbackFocusRef,
}) {
  const project = doc.projects.find(item => item.slug === slug) ?? null;
  const title =
    project?.title ?? { loading: t.loadingTitle, error: t.errorTitle, ready: t.notFoundTitle }[status];

  const loading = !project && status === 'loading';
  useEffect(() => {
    // Until the projects are in, the Worker's title is the right one.
    if (!loading) document.title = `${title} — ${siteName}`;
  }, [title, siteName, loading]);
  // A direct link starts with the project's own title: back on the board it takes the board's.
  useEffect(
    () => () => {
      document.title = `${personalTexts.nav.software} — ${siteName}`;
    },
    [siteName],
  );

  return (
    <PersonalDialog
      id={PROJECT_DIALOG}
      title={title}
      theme="software"
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      fallbackFocusRef={fallbackFocusRef}
      closeLabel={t.close}
      closeIcon="×"
    >
      <div className="software-project" data-dialog-initial-focus tabIndex={-1}>
        {project ? (
          <Project project={project} categories={doc.categories} r2PublicUrl={r2PublicUrl} />
        ) : status === 'loading' ? (
          <p role="status">{t.loading}</p>
        ) : status === 'error' ? (
          <div role="alert">
            <p>{t.error}</p>
            <button className="software-list__button" type="button" onClick={onRetry}>
              {personalTexts.common.retry}
            </button>
          </div>
        ) : (
          <>
            <p>{t.notFound}</p>
            <a
              className="software-list__button"
              href={projectHref(null)}
              onClick={event => {
                event.preventDefault();
                onClose();
              }}
            >
              {t.backToList}
            </a>
          </>
        )}
      </div>
    </PersonalDialog>
  );
}
