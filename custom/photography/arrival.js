import { createArrival } from '../navigation/passage/arrival.js';
import { isAtlasGeometry } from './geo/schema.js';

/**
 * What the software page leaves for this one: `{site, r2PublicUrl, collection, geometry,
 * fonts}`, with the albums as fetchAlbumCollection gives them. public/passage-hold.js reads it too:
 * the key, and `fonts` as photographyFontKey writes them.
 */
export const photographyArrival = createArrival(
  'photography-arrival',
  data =>
    typeof data?.site?.name === 'string' &&
    Array.isArray(data.collection?.albums) &&
    Array.isArray(data.collection.categories) &&
    isAtlasGeometry(data.geometry),
);

/** @returns {string} One font file of the page: the same family comes in many, by character. */
export const photographyFontKey = ({ family, style, weight, unicodeRange }) =>
  [family, style, weight, unicodeRange].join('|');
