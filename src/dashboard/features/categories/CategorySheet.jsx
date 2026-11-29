import { useId, useState } from 'react';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { Button } from '../../ui/Button.jsx';
import { Sheet } from '../../ui/Sheet.jsx';
import { CategoryMarker } from './CategoryMarker.jsx';
import { editCategory, freeMarkers, newCategory } from '../../lib/categories.js';
import { CATEGORY_MARKERS, MAX_CATEGORY_TITLE } from '../../../shared/content-rules.js';

const t = texts.admin.categories;

/**
 * Creates a category (title and one of the free markers) or edits one: title and marker,
 * any of the eight; a marker used by another category is swapped with it. The address
 * (slug) never changes.
 * @param {{open: boolean, category: object|null, categories: Array, onSave: Function,
 *   onDelete: Function, onClose: Function}} props - `category` null means a new one.
 *   `onSave(update)` gets a function from the categories to the new categories.
 */
export function CategorySheet({ open, category, categories, onSave, onDelete, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title={category ? t.editTitle : t.newTitle}>
      {/* A new key on each opening: the form starts again from the category, or empty. */}
      <CategoryForm
        key={open ? (category?.slug ?? 'new') : 'closed'}
        category={category}
        categories={categories}
        onSave={onSave}
        onDelete={onDelete}
        onClose={onClose}
      />
    </Sheet>
  );
}

function CategoryForm({ category, categories, onSave, onDelete, onClose }) {
  const editing = Boolean(category);
  const free = freeMarkers(categories);
  // Editing offers all the markers: one in use is swapped with the category that has it.
  const choices = editing ? Array.from({ length: CATEGORY_MARKERS }, (_, i) => i + 1) : free;
  const [title, setTitle] = useState(category?.title ?? '');
  const [marker, setMarker] = useState(category?.marker ?? free[0] ?? null);
  const [error, setError] = useState(null);
  const inputId = useId();
  const errorId = useId();
  const swapWith = editing
    ? categories.find(other => other.slug !== category.slug && other.marker === marker)
    : null;

  const submit = event => {
    event.preventDefault();
    if (editing) {
      const values = { title, marker };
      const result = editCategory(category, values, categories);
      if (!result.ok) return setError(result.error);
      // Applied to the categories as they are when saving, so a refetch in between is kept.
      return onSave(current => {
        const next = editCategory(category, values, current);
        return next.ok ? next.categories : current;
      });
    }
    const result = newCategory(title, marker, categories);
    if (!result.ok) {
      setError(result.error);
      // A marker taken meanwhile: offer the first one still free.
      if (result.error === t.markerTaken) setMarker(free[0] ?? null);
      return;
    }
    onSave(current => [...current, result.category]);
  };

  return (
    <form className="dash-form" onSubmit={submit}>
      <label htmlFor={inputId} className="dash-label">
        {t.titleLabel}
      </label>
      <input
        id={inputId}
        className="dash-input"
        value={title}
        autoComplete="off"
        maxLength={MAX_CATEGORY_TITLE}
        onChange={event => {
          setTitle(event.target.value);
          setError(null);
        }}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <p id={errorId} className="dash-form__error" role="alert">
          {error}
        </p>
      )}
      <fieldset className="dash-marker-choice">
        <legend className="dash-label">{t.markerLabel}</legend>
        {choices.map(n => (
          <label key={n}>
            <input
              type="radio"
              name="marker"
              value={n}
              checked={marker === n}
              onChange={() => setMarker(n)}
              aria-label={formatText(t.markerOption, { n })}
            />
            <CategoryMarker marker={n} />
          </label>
        ))}
      </fieldset>
      <p className="dash-hint" aria-live="polite">
        {swapWith &&
          formatText(t.markerSwap, {
            category: title.trim() || category.title,
            other: swapWith.title,
            n: marker,
            m: category.marker,
          })}
      </p>
      <div className="dash-confirm__actions">
        {editing && (
          <Button variant="danger" onClick={() => onDelete(category)}>
            {t.delete}
          </Button>
        )}
        <Button onClick={onClose}>{t.cancel}</Button>
        <Button type="submit" variant="primary">
          {t.save}
        </Button>
      </div>
    </form>
  );
}
