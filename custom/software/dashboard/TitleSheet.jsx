import { useId, useState } from 'react';
import { Button, Sheet } from '/src/dashboard/extension.js';
import { t } from './texts.it.js';

/**
 * Asks for one name: a new project, a new category, a category to rename.
 * @param {{open: boolean, heading: string, label: string, initial?: string, confirmLabel: string,
 *   problem: (title: string) => string|null, onSave: (title: string) => void, onClose: Function,
 *   onDelete?: Function, deleteLabel?: string}} props - `problem` returns the reason to show.
 */
export function TitleSheet({ open, heading, onClose, ...form }) {
  return (
    <Sheet open={open} onClose={onClose} title={heading}>
      {/* Mounted at each opening: it always starts from the current name. */}
      {open && <TitleForm onClose={onClose} {...form} />}
    </Sheet>
  );
}

function TitleForm({ label, initial = '', confirmLabel, problem, onSave, onClose, onDelete, deleteLabel }) {
  const [title, setTitle] = useState(initial);
  const [error, setError] = useState(null);
  const id = useId();
  const errorId = useId();
  return (
    <form
      className="dash-form"
      onSubmit={event => {
        event.preventDefault();
        const reason = problem(title);
        if (reason) setError(reason);
        else onSave(title);
      }}
    >
      <label htmlFor={id} className="dash-label">
        {label}
      </label>
      <input
        id={id}
        className="dash-input"
        value={title}
        autoComplete="off"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={event => {
          setTitle(event.target.value);
          setError(null);
        }}
      />
      {error && (
        <p id={errorId} className="dash-form__error" role="alert">
          {error}
        </p>
      )}
      <div className="swd-actions">
        {onDelete && (
          <Button variant="danger" onClick={onDelete}>
            {deleteLabel}
          </Button>
        )}
        <Button onClick={onClose}>{t.cancel}</Button>
        <Button type="submit" variant="primary">
          {confirmLabel}
        </Button>
      </div>
    </form>
  );
}
