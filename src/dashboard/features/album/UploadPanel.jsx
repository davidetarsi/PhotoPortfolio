import { useEffect, useId, useRef, useState } from 'react';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { useIsPublishing } from '../../api/queries.js';
import { useUpload } from './upload-context.jsx';
import { Icon } from '../../ui/Icon.jsx';

const t = texts.admin.album;
const isFileDrag = event => Boolean(event.dataTransfer?.types?.includes('Files'));

/**
 * Uploads photos to the album and displays the job kept by the dashboard shell. The zone
 * opens the file picker; photos can also be dropped anywhere on the page, and a layer over
 * the page says so while they are dragged.
 */
export function UploadPanel({
  slug,
  setManifest,
  makeProcessFileImpl,
  disabled: unavailable = false,
  empty = false,
}) {
  const publishing = useIsPublishing();
  const { rows, summary, uploading, start } = useUpload(slug);
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const disabled = unavailable || publishing || uploading;
  const begin = files => start({ files, setManifest, makeProcessFileImpl });
  // The latest values, read by the page listeners without re-attaching them.
  const current = useRef({ disabled, begin });
  useEffect(() => {
    current.current = { disabled, begin };
  });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const over = event => {
      if (!isFileDrag(event)) return;
      // Always prevented: a file dropped by mistake must never replace the dashboard.
      event.preventDefault();
      if (!current.current.disabled) setDragging(true);
    };
    window.addEventListener('dragenter', over, { signal });
    window.addEventListener('dragover', over, { signal });
    window.addEventListener(
      'dragleave',
      event => {
        // Leaving the window: no element under the pointer any more.
        if (!event.relatedTarget) setDragging(false);
      },
      { signal },
    );
    window.addEventListener(
      'drop',
      event => {
        setDragging(false);
        if (!isFileDrag(event)) return;
        event.preventDefault();
        if (current.current.disabled || !event.dataTransfer.files?.length) return;
        current.current.begin(event.dataTransfer.files);
      },
      { signal },
    );
    return () => controller.abort();
  }, []);

  return (
    <div className={`dash-upload${empty ? ' dash-upload--empty' : ''}`}>
      <input
        id={inputId}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="visually-hidden dash-upload__input"
        aria-label={t.upload}
        disabled={disabled}
        onChange={event => {
          begin(event.target.files);
          event.target.value = '';
        }}
      />
      <label htmlFor={inputId} className={`dash-upload__zone${disabled ? ' is-disabled' : ''}`}>
        <Icon name="upload" size={28} />
        {empty && <span className="dash-upload__empty">{t.empty}</span>}
        <span className="dash-upload__call">
          {t.dropzoneLabel} <span className="dash-upload__browse">{t.dropzoneBrowse}</span>
        </span>
        <span className="dash-upload__constraints">{t.dropzoneConstraints}</span>
      </label>
      {dragging && (
        <div className="dash-upload__layer" aria-hidden="true">
          {t.dropHere}
        </div>
      )}
      {publishing && (
        <p className="dash-upload__hint" role="status">
          {t.uploadWaits}
        </p>
      )}
      {rows.length > 0 && (
        <ul className="dash-upload__rows" aria-live="polite">
          {rows.map(row => (
            <li key={row.name} className={`dash-upload__row dash-upload__row--${row.phase}`}>
              {formatText(t.uploadProgress, { nome: row.name, fase: t.uploadPhases[row.phase] ?? row.phase })}
            </li>
          ))}
        </ul>
      )}
      {summary && (
        <div
          className={`dash-upload__summary dash-upload__summary--${summary.tone}`}
          role={summary.tone === 'error' ? 'alert' : 'status'}
        >
          <p>{summary.text}</p>
          {summary.failures.length > 0 && (
            <ul>
              {summary.failures.map(line => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          {summary.retry.length > 0 && (
            <button
              type="button"
              className="dash-button dash-upload__retry"
              disabled={disabled}
              onClick={() => begin(summary.retry)}
            >
              {t.retry}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
