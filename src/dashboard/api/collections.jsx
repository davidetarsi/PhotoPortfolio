/**
 * A fork's collection (docs/dashboard-extensions.md) as its screens see it: one document,
 * read and changed through the same save queue as the albums, and the upload of its photos.
 */
import { useIsMutating, useQuery, useQueryClient } from '@tanstack/react-query';
import { texts } from '../../../config/texts.config.js';
import { formatText } from '../../shared/formatText.js';
import { normalizeFilename } from '../lib/naming.js';
import { partitionBySupport } from '../lib/pipeline.js';
import { attachBeforeUnloadGuard } from '../lib/upload-manager.js';
import { makeProcessFile, uploadFailureReason } from '../features/album/upload-context.jsx';
import { request, upload } from './client.js';
import { useSaveQueue } from './drafts.jsx';
import { keys } from './queries.js';

const t = texts.admin.album;

/**
 * The document in the draft, and a setter that shows the change at once and saves it.
 * `setDoc(next, options)` takes a document or a function of the latest one: two quick
 * changes never lose each other. Until the document has loaded there is nothing to change:
 * the setter then does nothing and returns false. `{ now: true }` saves without waiting.
 * @param {string} name - The collection's name, as in custom/worker.js.
 */
export function useCollection(name) {
  const client = useQueryClient();
  const queue = useSaveQueue();
  const queryKey = keys.collection(name);
  const query = useQuery({
    queryKey,
    queryFn: () => request(`/api/admin/draft/collections/${name}`),
    refetchOnWindowFocus: () => !queue.busy(),
  });
  const setDoc = (next, options) => {
    const current = client.getQueryData(queryKey);
    if (!current) return false;
    const doc = typeof next === 'function' ? next(current) : next;
    // A fetch already running would answer with the old document: drop it.
    client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, doc);
    queue.set(`collection:${name}`, doc, options);
    return true;
  };
  return { ...query, doc: query.data, setDoc };
}

const photoPath = (name, slug, photo) => `collections/${name}/${slug}/${encodeURIComponent(photo)}`;

/** Where the dashboard shows a collection's photo: the one waiting to be published, else the published one. */
export const collectionPhotoSrc = (name, slug, photo) =>
  `/api/admin/preview/photo/${photoPath(name, slug, photo)}`;

/** Removes a photo from the waiting area; a published one goes when the draft is published. */
export const removeStagedPhoto = (name, slug, photo) =>
  request(`/api/admin/staging/${photoPath(name, slug, photo)}`, { method: 'DELETE' }).catch(() => {});

// Six random characters at the end: a name is never used twice, so a new photo can never
// take the place of a published one, or be hidden by a browser that kept the old one.
function uniqueName(file) {
  const random = [...crypto.getRandomValues(new Uint8Array(6))]
    .map(byte => (byte % 36).toString(36))
    .join('');
  return normalizeFilename(file.name).replace(/\.webp$/, `-${random}.webp`);
}

/**
 * Uploads photos for one item of a collection, compressed as the albums' are.
 * `upload()` goes on when its screen closes; publishing waits for it. For each photo, in the
 * order of the files, `onUploaded({ name, width, height })` puts it in the document; when it
 * returns false (the item is gone) the photo is removed from the waiting area.
 * @param {string} name - The collection's name.
 * @returns {{uploading: boolean, upload: (job: {slug: string, files: Iterable<File>,
 *   onUploaded: Function}) => Promise<{errors: string[]}>}} `errors`: one line per file left out.
 */
export function useCollectionUpload(name, { makeProcessFileImpl = makeProcessFile } = {}) {
  const client = useQueryClient();
  const mutationKey = ['draft-save', 'upload', `collection:${name}`];
  const uploading = useIsMutating({ mutationKey }) > 0;

  const start = ({ slug, files, onUploaded }) =>
    client
      .getMutationCache()
      .build(client, {
        mutationKey,
        mutationFn: async () => {
          const { supported, unsupported } = partitionBySupport([...files]);
          const errors = unsupported.length
            ? [formatText(t.unsupportedFormat, { elenco: unsupported.map(file => file.name).join(', ') })]
            : [];
          if (supported.length === 0) return { errors };
          const detach = attachBeforeUnloadGuard();
          try {
            const processOne = await makeProcessFileImpl();
            for (const file of supported) {
              try {
                const { blob, width, height } = await processOne(file);
                const photo = uniqueName(file);
                await upload(`/api/admin/staging/${photoPath(name, slug, photo)}`, blob);
                if (onUploaded({ name: photo, width, height }) === false)
                  await removeStagedPhoto(name, slug, photo);
              } catch (error) {
                errors.push(
                  formatText(t.uploadFailedItem, { nome: file.name, motivo: uploadFailureReason(error, t) }),
                );
              }
            }
          } finally {
            detach();
          }
          return { errors };
        },
      })
      .execute();

  return { uploading, upload: start };
}
