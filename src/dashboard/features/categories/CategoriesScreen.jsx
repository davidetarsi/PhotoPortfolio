import { useState } from 'react';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { CATEGORY_MARKERS } from '../../../shared/content-rules.js';
import { moveItem } from '../../lib/sortable.js';
import { removeCategory } from '../../lib/categories.js';
import { useAlbums } from '../../api/drafts.jsx';
import { Button } from '../../ui/Button.jsx';
import { ConfirmDialog } from '../../ui/ConfirmDialog.jsx';
import { MoveButtons } from '../../ui/MoveButtons.jsx';
import { useSortable } from '../../ui/useSortable.js';
import { CategoryMarker } from './CategoryMarker.jsx';
import { CategorySheet } from './CategorySheet.jsx';
import './categories.css';

const t = texts.admin.categories;

const albumCount = n =>
  n === 0 ? t.albumCountNone : n === 1 ? t.albumCountOne : formatText(t.albumCountMany, { n });
const deleteBody = n =>
  n === 0 ? t.deleteBodyNone : n === 1 ? t.deleteBodyOne : formatText(t.deleteBody, { n });

/** The categories of the albums: create, rename, put in order, delete. */
export function CategoriesScreen() {
  const { albums, categories, setCategories, setAlbumsAndCategories, isPending } = useAlbums();
  // null: closed; 'new': creating; an object: editing that category.
  const [sheet, setSheet] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const list = categories ?? [];
  const full = list.length >= CATEGORY_MARKERS;
  const countOf = slug => (albums ?? []).filter(album => album.category === slug).length;

  const move = (from, to) => setCategories(prev => moveItem(prev, from, to));
  const listRef = useSortable(move);
  const save = category => {
    setCategories(prev =>
      sheet === 'new' ? [...prev, category] : prev.map(c => (c.slug === category.slug ? category : c)),
    );
    setSheet(null);
  };
  const remove = () => {
    setAlbumsAndCategories(state => removeCategory(state, deleting.slug), { now: true });
    setDeleting(null);
  };

  return (
    <section className="dash-categories" aria-labelledby="dash-categories-title">
      <div className="dash-screen-head">
        <h1 id="dash-categories-title" className="dash-screen-title">
          {t.sectionTitle}
        </h1>
        <div className="dash-screen-head__actions">
          <Button variant="primary" onClick={() => setSheet('new')} disabled={!categories || full}>
            {t.create}
          </Button>
        </div>
      </div>
      <p className="dash-hint">{full ? formatText(t.full, { n: CATEGORY_MARKERS }) : t.intro}</p>
      {!isPending && list.length === 0 && <p className="dash-empty">{t.empty}</p>}
      <ul ref={listRef} className="dash-category-list" aria-label={t.sectionTitle}>
        {list.map((category, index) => (
          <li key={category.slug} className="dash-category-row" draggable="true">
            <button type="button" className="dash-category-row__open" onClick={() => setSheet(category)}>
              <CategoryMarker marker={category.marker} />
              <span>{category.title}</span>
              <span className="dash-category-row__count">{albumCount(countOf(category.slug))}</span>
            </button>
            <MoveButtons
              index={index}
              total={list.length}
              onMove={move}
              earlierLabel={formatText(t.moveEarlier, { category: category.title })}
              laterLabel={formatText(t.moveLater, { category: category.title })}
              vertical
            />
          </li>
        ))}
      </ul>
      <CategorySheet
        open={sheet !== null}
        category={sheet === 'new' ? null : sheet}
        categories={list}
        onSave={save}
        onDelete={category => {
          setSheet(null);
          setDeleting(category);
        }}
        onClose={() => setSheet(null)}
      />
      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? formatText(t.deleteTitle, { category: deleting.title }) : ''}
        body={deleting ? deleteBody(countOf(deleting.slug)) : ''}
        confirmLabel={t.deleteConfirm}
        cancelLabel={t.cancel}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
