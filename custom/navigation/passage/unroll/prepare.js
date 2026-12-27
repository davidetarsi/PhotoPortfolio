import { fetchAlbumCollection } from '/src/api/index.js';
import { photographyArrival, photographyFontKey } from '../../../photography/arrival.js';
import { fetchAtlasGeometry } from '../../../photography/geo/useAtlasGeometry.js';
import { loadSiteContext } from '../../../site-context.js';
import { warmUp } from '../warm-up.js';
import { Unroll } from './Unroll.jsx';

/** The handwriting of the prints: the chart shown here has none, the page after it has. */
const PRINT_FONTS = ['500 1em Caveat', '700 1em Caveat'];

/** The font files this page has in, for the next one to ask for before it draws. */
const fontsIn = () =>
  [...(document.fonts ?? [])].filter(face => face.status === 'loaded').map(photographyFontKey);

/**
 * Gets the passage to the photography page ready: its code (this file), the chart, the albums.
 * @returns {Promise<object | null>} null when the albums cannot be read: a plain change of page.
 */
export async function preparePassage() {
  warmUp('/fotografia');
  for (const font of PRINT_FONTS) document.fonts?.load(font).catch(() => {});
  const [{ site, r2PublicUrl }, collection, geometry] = await Promise.all([
    loadSiteContext(),
    fetchAlbumCollection(),
    fetchAtlasGeometry(),
  ]);
  if (!collection.ok) return null;
  return {
    Passage: Unroll,
    // The chart takes a while to draw: it waits, rolled up, while the menu is open.
    early: true,
    data: { site, r2PublicUrl, collection: collection.data, geometry },
    leaveArrival: data => photographyArrival.leave({ ...data, fonts: fontsIn() }),
  };
}
