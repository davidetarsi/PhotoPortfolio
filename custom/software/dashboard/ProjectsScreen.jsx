import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, Icon, moveItem, MoveButtons, useSortable } from '/src/dashboard/extension.js';
import { addProject, projectProblem, slugFor } from '../data/edit.js';
import { TitleSheet } from './TitleSheet.jsx';
import { WithSoftware } from './WithSoftware.jsx';
import { t } from './texts.it.js';

const s = t.list;

/** The projects in the order of the site's list: create, open, put in order. */
export function ProjectsScreen() {
  return <WithSoftware>{(doc, setDoc) => <Projects doc={doc} setDoc={setDoc} />}</WithSoftware>;
}

function Projects({ doc, setDoc }) {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const move = (from, to) => setDoc(prev => ({ ...prev, projects: moveItem(prev.projects, from, to) }));
  const listRef = useSortable(move);
  const categories = new Map(doc.categories.map(({ slug, title }) => [slug, title]));
  const { projects } = doc;

  return (
    <section aria-labelledby="swd-projects">
      <div className="dash-screen-head">
        <h1 id="swd-projects" className="dash-screen-title">
          {t.projects}
        </h1>
        <Button variant="primary" onClick={() => setCreating(true)}>
          {s.create}
        </Button>
      </div>
      <p className={projects.length ? 'dash-hint' : 'dash-empty'}>
        {projects.length ? s.hint(projects.filter(({ featured }) => featured).length) : s.empty}
      </p>
      <ul ref={listRef} className="swd-list" aria-label={t.projects}>
        {projects.map(({ slug, title, category, status, featured }, index) => (
          <li key={slug} className="swd-row" draggable="true">
            <Link to={`/software/project/${slug}`} className="swd-row__open" draggable="false">
              <span className="swd-row__star">
                {featured && (
                  <>
                    <Icon name="star" size={18} />
                    <span className="visually-hidden">{s.featured}</span>
                  </>
                )}
              </span>
              <span className="swd-row__title">{title}</span>
              <span className="swd-row__note">
                {[categories.get(category) ?? s.noCategory, status && t.status[status].toLowerCase()]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </Link>
            <span className="swd-move">
              <MoveButtons
                index={index}
                total={projects.length}
                onMove={move}
                earlierLabel={t.moveUp(title)}
                laterLabel={t.moveDown(title)}
                vertical
              />
            </span>
          </li>
        ))}
      </ul>
      <TitleSheet
        open={creating}
        heading={s.create}
        label={s.title}
        confirmLabel={s.createConfirm}
        problem={title => s.problems[projectProblem(title, doc)] ?? null}
        onSave={title => {
          setDoc(prev => (projectProblem(title, prev) ? prev : addProject(prev, title)), { now: true });
          navigate(`/software/project/${slugFor(title)}`);
        }}
        onClose={() => setCreating(false)}
      />
    </section>
  );
}
