import { useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  Button,
  ConfirmDialog,
  removeStagedPhoto,
  useCollectionUpload,
  useIsPublishing,
} from '/src/dashboard/extension.js';
import { isHttpsUrl, LIMITS, LINKS, software, STATUSES } from '../data/collection.js';
import { removeProject, updateProject } from '../data/edit.js';
import { Field } from './Field.jsx';
import { ProjectBlocks } from './ProjectBlocks.jsx';
import { WithSoftware } from './WithSoftware.jsx';
import { t } from './texts.it.js';

const s = t.project;
const atMost = max => value => (value.length > max ? t.tooLong(max) : null);
const titleProblem = title => (title ? atMost(LIMITS.title)(title) : t.required);
const linkProblem = value => (value === null || isHttpsUrl(value) ? null : s.linkProblem);
const technologiesProblem = list =>
  list.length > LIMITS.technologies || list.some(item => item.length > LIMITS.technology)
    ? s.technologiesProblem
    : null;
const trim = text => text.trim();
const toLink = text => text.trim() || null;
const toList = text => text.split(',').map(trim).filter(Boolean);
const fromList = list => list.join(', ');

/** One project: what the board and the list say of it, then its page, block by block. */
export function ProjectScreen() {
  const { slug } = useParams();
  return (
    <WithSoftware>
      {(doc, setDoc) => {
        const project = doc.projects.find(item => item.slug === slug);
        return (
          <section aria-label={project?.title ?? t.projects}>
            <Link to="/software" className="swd-back">
              {s.back}
            </Link>
            {project ? (
              <Project key={slug} project={project} doc={doc} setDoc={setDoc} />
            ) : (
              <p className="dash-empty" role="alert">
                {s.notFound}
              </p>
            )}
          </section>
        );
      }}
    </WithSoftware>
  );
}

function Project({ project, doc, setDoc }) {
  const { slug, links } = project;
  const navigate = useNavigate();
  const publishing = useIsPublishing();
  const photos = useCollectionUpload(software.name);
  const [deleting, setDeleting] = useState(false);
  const ids = { category: useId(), status: useId(), featured: useId() };
  const save = fields => setDoc(prev => updateProject(prev, slug, fields));
  const featuredTotal = doc.projects.filter(({ featured }) => featured).length;
  const featuredFull = !project.featured && featuredTotal >= LIMITS.featured;

  const remove = () => {
    for (const photo of software.photos({ projects: [project] }))
      removeStagedPhoto(software.name, slug, photo.name);
    setDoc(prev => removeProject(prev, slug), { now: true });
    navigate('/software');
  };

  return (
    <>
      <h1 className="visually-hidden">{project.title}</h1>
      <div className="swd-project">
        <div className="swd-fields">
          <Field
            label={s.title}
            className="swd-title"
            value={project.title}
            parse={trim}
            problem={titleProblem}
            onSave={title => save({ title })}
            revert
          />
          <Field
            label={s.summary}
            rows={2}
            value={project.summary}
            parse={trim}
            problem={atMost(LIMITS.summary)}
            onSave={summary => save({ summary })}
          />
          <div className="swd-pair">
            <div className="swd-field">
              <label htmlFor={ids.category} className="dash-label">
                {s.category}
              </label>
              <select
                id={ids.category}
                className="dash-input"
                value={project.category ?? ''}
                onChange={event => save({ category: event.target.value || null })}
              >
                <option value="">{s.noCategory}</option>
                {doc.categories.map(category => (
                  <option key={category.slug} value={category.slug}>
                    {category.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="swd-field">
              <label htmlFor={ids.status} className="dash-label">
                {s.status}
              </label>
              <select
                id={ids.status}
                className="dash-input"
                value={project.status ?? ''}
                onChange={event => save({ status: event.target.value || null })}
              >
                {STATUSES.map(status => (
                  <option key={status ?? ''} value={status ?? ''}>
                    {t.status[status ?? 'none']}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="swd-check">
              <input
                type="checkbox"
                checked={project.featured}
                disabled={featuredFull}
                aria-describedby={ids.featured}
                onChange={event => save({ featured: event.target.checked })}
              />
              <span>{s.featured}</span>
            </label>
            <p id={ids.featured} className="swd-hint">
              {featuredFull ? s.featuredFull : s.featuredCount(featuredTotal)}
            </p>
          </div>
          <Field
            label={s.language}
            value={project.language}
            parse={trim}
            problem={atMost(LIMITS.language)}
            onSave={language => save({ language })}
          />
          <Field
            label={s.technologies}
            hint={s.technologiesHint}
            value={project.technologies}
            format={fromList}
            parse={toList}
            problem={technologiesProblem}
            onSave={technologies => save({ technologies })}
          />
          {LINKS.map(kind => (
            <Field
              key={kind}
              label={s.links[kind]}
              type="url"
              inputMode="url"
              placeholder="https://"
              value={links[kind]}
              parse={toLink}
              problem={linkProblem}
              onSave={link => save(prev => ({ links: { ...prev.links, [kind]: link } }))}
            />
          ))}
        </div>
        <ProjectBlocks
          slug={slug}
          blocks={project.blocks}
          setDoc={setDoc}
          disabled={publishing}
          photos={photos}
        />
      </div>
      <div className="swd-danger">
        <Button variant="danger" onClick={() => setDeleting(true)} disabled={publishing || photos.uploading}>
          {s.deleteProject}
        </Button>
      </div>
      <ConfirmDialog
        open={deleting}
        title={s.deleteTitle(project.title)}
        body={s.deleteBody}
        confirmLabel={s.delete}
        cancelLabel={t.cancel}
        onConfirm={remove}
        onCancel={() => setDeleting(false)}
      />
    </>
  );
}
