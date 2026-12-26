import { useId, useRef, useState } from 'react';
import {
  Button,
  collectionPhotoSrc,
  ConfirmDialog,
  Icon,
  moveItem,
  MoveButtons,
  removeStagedPhoto,
} from '/src/dashboard/extension.js';
import { LIMITS, software } from '../data/collection.js';
import { addBlock, photoBlock, textBlock, updateBlocks } from '../data/edit.js';
import { Field } from './Field.jsx';
import { t } from './texts.it.js';

const s = t.project;
const atMost = max => value => (value.length > max ? t.tooLong(max) : null);
const isEmpty = block => block.type === 'text' && !block.heading.trim() && !block.text.trim();

/**
 * The page of a project: texts and photos, one under the other. An empty text can stay in
 * the draft: the site does not show it.
 * @param {{slug: string, blocks: Array, setDoc: Function, disabled: boolean,
 *   photos: {uploading: boolean, upload: Function}}} props - `disabled`: a publication is running.
 */
export function ProjectBlocks({ slug, blocks, setDoc, disabled, photos }) {
  const { uploading, upload } = photos;
  const [errors, setErrors] = useState([]);
  const [deleting, setDeleting] = useState(null);
  const addRef = useRef(null);
  const room = LIMITS.blocks - blocks.length;
  const busy = disabled || uploading;

  const change = (update, options) => setDoc(prev => updateBlocks(prev, slug, update), options);
  const changeBlock = (id, fields) =>
    change(list => list.map(block => (block.id === id ? { ...block, ...fields } : block)));
  const move = (from, to) => change(list => moveItem(list, from, to));
  const remove = block => {
    change(list => list.filter(({ id }) => id !== block.id));
    if (block.type === 'photo') removeStagedPhoto(software.name, slug, block.name);
    setDeleting(null);
    addRef.current?.focus();
  };

  // Puts an uploaded photo in the document as it is by then: false when its place is gone
  // (the project or the block deleted meanwhile), and the photo is thrown away.
  const place = update => {
    let placed = false;
    const saved = setDoc(
      prev => {
        const next = update(prev);
        placed = next !== prev;
        return next;
      },
      { now: true },
    );
    return saved && placed;
  };
  const send = async (files, onUploaded) => {
    setErrors([]);
    const outcome = await upload({ slug, files, onUploaded });
    setErrors(outcome.errors);
  };
  const addPhotos = async files => {
    const chosen = [...files];
    await send(chosen.slice(0, room), photo => place(doc => addBlock(doc, slug, photoBlock(photo))));
    if (chosen.length > room) setErrors(list => [...list, s.blocksFull]);
  };
  const replacePhoto = (block, files) =>
    send([...files].slice(0, 1), photo => {
      const placed = place(doc => {
        const project = doc.projects.find(item => item.slug === slug);
        if (!project?.blocks.some(({ id }) => id === block.id)) return doc;
        return updateBlocks(doc, slug, list =>
          list.map(item => (item.id === block.id ? { ...item, ...photo } : item)),
        );
      });
      if (placed) removeStagedPhoto(software.name, slug, block.name);
      return placed;
    });

  return (
    <section className="swd-page" aria-labelledby="swd-page">
      <h2 id="swd-page">{s.page}</h2>
      {blocks.length === 0 && <p className="dash-empty">{s.pageEmpty}</p>}
      <ol className="swd-blocks">
        {blocks.map((block, index) => {
          const n = index + 1;
          return (
            <li key={block.id} className="swd-block">
              <div className="swd-block__head">
                <span className="dash-label">{block.type === 'photo' ? s.photo : s.text}</span>
                <span className="swd-move">
                  <MoveButtons
                    index={index}
                    total={blocks.length}
                    onMove={move}
                    earlierLabel={t.moveUp(s.blockName(n))}
                    laterLabel={t.moveDown(s.blockName(n))}
                    vertical
                  />
                  <button
                    type="button"
                    className="swd-move__delete"
                    aria-label={s.deleteBlock(n)}
                    disabled={disabled}
                    onClick={() => (isEmpty(block) ? remove(block) : setDeleting(block))}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </span>
              </div>
              {block.type === 'text' ? (
                <>
                  <Field
                    label={s.headingLabel(n)}
                    hideLabel
                    placeholder={s.heading}
                    value={block.heading}
                    problem={atMost(LIMITS.heading)}
                    onSave={heading => changeBlock(block.id, { heading })}
                  />
                  <Field
                    label={s.textLabel(n)}
                    hideLabel
                    rows={5}
                    value={block.text}
                    problem={atMost(LIMITS.text)}
                    onSave={text => changeBlock(block.id, { text })}
                  />
                </>
              ) : (
                <div className="swd-photo">
                  <img
                    src={collectionPhotoSrc(software.name, slug, block.name)}
                    alt={block.caption}
                    width={block.width}
                    height={block.height}
                    loading="lazy"
                  />
                  <div className="swd-photo__fields">
                    <Field
                      label={s.caption}
                      value={block.caption}
                      problem={atMost(LIMITS.caption)}
                      onSave={caption => changeBlock(block.id, { caption })}
                    />
                    <FileButton
                      label={s.replaceLabel(n)}
                      disabled={busy}
                      onFiles={files => replacePhoto(block, files)}
                    >
                      {s.replace}
                    </FileButton>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="swd-add">
        <Button
          ref={addRef}
          disabled={disabled || room <= 0}
          onClick={() => setDoc(prev => addBlock(prev, slug, textBlock()))}
        >
          {s.addText}
        </Button>
        <FileButton label={s.addPhoto} multiple disabled={busy || room <= 0} onFiles={addPhotos}>
          {s.addPhoto}
        </FileButton>
      </div>
      {room <= 0 && <p className="swd-hint">{s.blocksFull}</p>}
      <p className="swd-hint" role="status">
        {uploading && s.uploading}
      </p>
      {errors.length > 0 && (
        <ul className="swd-errors" role="alert">
          {errors.map(error => (
            <li key={error} className="dash-form__error">
              {error}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={s.deleteBlockTitle}
        body={s.deleteBlockBody}
        confirmLabel={s.delete}
        cancelLabel={t.cancel}
        onConfirm={() => remove(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}

/** A button that chooses photos: the real control is the file input before it. */
function FileButton({ label, children, disabled, multiple = false, onFiles }) {
  const id = useId();
  return (
    <span className="swd-file">
      <input
        id={id}
        type="file"
        className="visually-hidden"
        accept="image/jpeg,image/png,image/webp"
        aria-label={label}
        multiple={multiple}
        disabled={disabled}
        onChange={event => {
          // Copied: emptying the input, so the same file can be chosen again, empties its list.
          const files = [...event.target.files];
          event.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
      <label htmlFor={id} className="dash-button">
        {children}
      </label>
    </span>
  );
}
