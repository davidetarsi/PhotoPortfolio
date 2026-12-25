import { useState } from 'react';
import { Button, ConfirmDialog, moveItem, MoveButtons, useSortable } from '/src/dashboard/extension.js';
import { LIMITS } from '../data/collection.js';
import { addCategory, categoryProblem, removeCategory, renameCategory } from '../data/edit.js';
import { TitleSheet } from './TitleSheet.jsx';
import { WithSoftware } from './WithSoftware.jsx';
import { t } from './texts.it.js';

const s = t.category;

/** The filters of the site's list: create, rename, put in order, delete. */
export function CategoriesScreen() {
  return <WithSoftware>{(doc, setDoc) => <Categories doc={doc} setDoc={setDoc} />}</WithSoftware>;
}

function Categories({ doc, setDoc }) {
  // null: closed; {}: a new one; a category: renaming it.
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const move = (from, to) => setDoc(prev => ({ ...prev, categories: moveItem(prev.categories, from, to) }));
  const listRef = useSortable(move);
  const { categories, projects } = doc;
  const countOf = slug => projects.filter(({ category }) => category === slug).length;
  const full = categories.length >= LIMITS.categories;

  return (
    <section aria-labelledby="swd-categories">
      <div className="dash-screen-head">
        <h1 id="swd-categories" className="dash-screen-title">
          {t.categories}
        </h1>
        <Button variant="primary" onClick={() => setEditing({})} disabled={full}>
          {s.create}
        </Button>
      </div>
      <p className={categories.length ? 'dash-hint' : 'dash-empty'}>
        {full ? s.full : categories.length ? s.hint : s.empty}
      </p>
      <ul ref={listRef} className="swd-list" aria-label={t.categories}>
        {categories.map((category, index) => (
          <li key={category.slug} className="swd-row" draggable="true">
            <button type="button" className="swd-row__open" onClick={() => setEditing(category)}>
              <span className="swd-row__title">{category.title}</span>
              <span className="swd-row__note">{s.count(countOf(category.slug))}</span>
            </button>
            <span className="swd-move">
              <MoveButtons
                index={index}
                total={categories.length}
                onMove={move}
                earlierLabel={t.moveUp(category.title)}
                laterLabel={t.moveDown(category.title)}
                vertical
              />
            </span>
          </li>
        ))}
      </ul>
      <TitleSheet
        open={editing !== null}
        heading={editing?.slug ? s.edit : s.create}
        label={s.title}
        initial={editing?.title}
        confirmLabel={t.save}
        problem={title => s.problems[categoryProblem(title, categories, editing?.slug)] ?? null}
        onSave={title => {
          const { slug } = editing;
          setDoc(prev => (slug ? renameCategory(prev, slug, title) : addCategory(prev, title)));
          setEditing(null);
        }}
        onClose={() => setEditing(null)}
        deleteLabel={s.delete}
        onDelete={
          editing?.slug
            ? () => {
                setDeleting(editing);
                setEditing(null);
              }
            : undefined
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? s.deleteTitle(deleting.title) : ''}
        body={deleting ? s.deleteBody(countOf(deleting.slug)) : ''}
        confirmLabel={s.delete}
        cancelLabel={t.cancel}
        onConfirm={() => {
          setDoc(prev => removeCategory(prev, deleting.slug), { now: true });
          setDeleting(null);
        }}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
