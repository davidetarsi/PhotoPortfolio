import { personalTexts } from '../texts.it.js';
import { useAddressFilter } from '../navigation/useAddressFilter.js';
import { keepPreview, projectAddress, projectHref } from './addresses.js';
import { languageColor } from './data/public.js';

const t = personalTexts.software.list;
const statusTexts = personalTexts.software.status;
const categoryOf = project => project.category;

function Filters({ filter }) {
  const all = { slug: null, title: t.allCategories };
  const active = filter.visibleCategories.find(({ slug }) => slug === filter.active) ?? all;
  return (
    <>
      <nav className="software-list__filters" aria-label={t.filtersLabel}>
        {[all, ...filter.visibleCategories].map(({ slug, title }) => (
          <a
            key={slug ?? ''}
            className="software-list__filter"
            href={filter.hrefFor(slug)}
            aria-current={slug === active.slug ? 'true' : undefined}
            onClick={event => filter.select(slug, event)}
          >
            {title}
          </a>
        ))}
      </nav>
      <p className="software-list__filter-status" role="status">
        {t.filterStatus(active.title, filter.filteredItems.length)}
      </p>
    </>
  );
}

function Row({ project, selected, onSelect, dialogId }) {
  const { slug, title, status, summary, language } = project;
  return (
    <li>
      <a
        className="software-list__row"
        href={projectHref(slug)}
        data-project={slug}
        aria-haspopup={onSelect ? 'dialog' : undefined}
        aria-controls={onSelect && selected ? dialogId : undefined}
        aria-expanded={onSelect ? selected : undefined}
        onClick={onSelect ? event => onSelect(slug, event) : undefined}
      >
        <span className="software-list__top">
          <span className="software-list__name">{title}</span>
          {status && <span className="software-list__status">{statusTexts[status]}</span>}
        </span>
        {summary && <span className="software-list__line">{summary}</span>}
        {language && <Language name={language} />}
      </a>
    </li>
  );
}

/** A language with its dot: GitHub's colour, or a plain one. */
export function Language({ name }) {
  return (
    <span className="software-list__language">
      <i
        className="software-list__dot"
        aria-hidden="true"
        style={{ backgroundColor: languageColor(name) ?? undefined }}
      />
      {name}
    </span>
  );
}

/**
 * Every project, one row each, with the filters by category.
 * @param {object} props
 * @param {Array} props.projects
 * @param {Array<{slug: string, title: string}>} props.categories
 * @param {'loading' | 'error' | 'ready'} props.status
 * @param {string | null} [props.selectedSlug]
 * @param {(slug: string, event: object) => void} [props.onSelect]
 * @param {string} [props.dialogId]
 * @param {() => void} props.onRetry
 * @param {string | null} props.githubUrl
 */
export function ProjectList({
  projects,
  categories,
  status,
  selectedSlug = null,
  onSelect,
  dialogId,
  onRetry,
  githubUrl,
}) {
  const filter = useAddressFilter({
    page: projectAddress.home,
    param: 'categoria',
    stateKey: projectAddress.stateKey,
    categories,
    items: projects,
    categoryOf,
    address: keepPreview,
  });
  return (
    <section className="software-list" id="progetti" aria-labelledby="progetti-title">
      <h2 id="progetti-title" tabIndex={-1}>
        {t.title}
      </h2>
      {status === 'loading' && <p className="software-list__message">{t.loading}</p>}
      {status === 'error' && (
        <div className="software-list__message" role="alert">
          <p>{t.error}</p>
          <button className="software-list__button" type="button" onClick={onRetry}>
            {personalTexts.common.retry}
          </button>
        </div>
      )}
      {status === 'ready' && projects.length === 0 && <p className="software-list__message">{t.empty}</p>}
      {status === 'ready' && projects.length > 0 && (
        <>
          {filter.visibleCategories.length > 1 && <Filters filter={filter} />}
          <ul className="software-list__rows">
            {filter.filteredItems.map(project => (
              <Row
                key={project.slug}
                project={project}
                selected={selectedSlug === project.slug}
                onSelect={onSelect}
                dialogId={dialogId}
              />
            ))}
          </ul>
        </>
      )}
      {githubUrl && (
        <p className="software-list__foot">
          <a
            className="software-list__button"
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.githubLabel}
          >
            {t.github}
          </a>
        </p>
      )}
    </section>
  );
}
