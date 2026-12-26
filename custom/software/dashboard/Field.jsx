import { useEffect, useId, useRef, useState } from 'react';

const asText = value => value ?? '';
const asValue = text => text;

/**
 * A text field saved while it is typed. What cannot be saved stays in the field with its
 * reason, and the last good value stays in the document. While nobody is typing here the
 * field follows the document (a discard, another tab).
 * @param {{label: string, value: any, onSave: (value: any) => void,
 *   problem?: (value: any) => string|null, format?: Function, parse?: Function, rows?: number,
 *   hint?: string, hideLabel?: boolean, className?: string, revert?: boolean}} props
 *   `format` and `parse` turn the value into text and back. `revert`: a value that cannot be
 *   saved goes back to the last good one on leaving the field (a required title).
 */
export function Field({
  label,
  value,
  onSave,
  problem = () => null,
  format = asText,
  parse = asValue,
  rows,
  hint,
  hideLabel = false,
  className = '',
  revert = false,
  ...input
}) {
  const saved = format(value);
  const [text, setText] = useState(saved);
  const ref = useRef(null);
  const id = useId();
  const noteId = useId();
  useEffect(() => {
    if (ref.current !== document.activeElement) setText(saved);
  }, [saved]);

  const error = problem(parse(text));
  const note = error ?? hint;
  const Tag = rows ? 'textarea' : 'input';
  return (
    <div className="swd-field">
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : 'dash-label'}>
        {label}
      </label>
      <Tag
        {...input}
        ref={ref}
        id={id}
        rows={rows}
        className={`dash-input ${className}`.trim()}
        value={text}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={note ? noteId : undefined}
        onChange={event => {
          const next = parse(event.target.value);
          setText(event.target.value);
          if (!problem(next)) onSave(next);
        }}
        onBlur={() => {
          if (!error || revert) setText(saved);
        }}
      />
      {note && (
        <p id={noteId} className={error ? 'dash-form__error' : 'swd-hint'} role={error ? 'alert' : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}
