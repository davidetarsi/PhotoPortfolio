import '/src/api/base.css';
import { flushSync } from 'react-dom';
import { fetchAlbumCollection, resolveAlbums, albumsToCards, isPreview, siteConfig } from '/src/api/index.js';
import { albums as seedAlbums } from '../../config/albums.config.js';
import { PhotoAtlas } from './PhotoAtlas.jsx';
import { photographyArrival } from './arrival.js';
import { parseAlbumSlug } from './album/album-history.js';
import { legacyAlbumRedirects, legacyRedirectTarget } from '../data/legacy-album-redirects.js';
import { mountSiteFooter } from '../navigation/footer/site-footer.js';
import { startReactPage } from '../page-shell.js';
import { loadSiteContext } from '../site-context.js';

const atlasRoot = document.getElementById('photography-root');
let initialAlbumSlug =
  atlasRoot?.dataset.photographyEntry === 'album' ? parseAlbumSlug(window.location.pathname) : null;
// An old section address (/sport…) may become a redirect once the albums are known: it opens
// nothing while they load, and the atlas mounts again (key) with the album or the catalogue.
const legacyAddress = initialAlbumSlug !== null && Object.hasOwn(legacyAlbumRedirects, initialAlbumSlug);
const { owner, render } = startReactPage('photography', atlasRoot);
const arrival = initialAlbumSlug === null && !isPreview() ? photographyArrival.take() : null;

/** The page with its albums; `albums` is null when they could not be read. */
function atlas({ site, r2PublicUrl, albums, categories = [], error = null, key }) {
  return (
    <PhotoAtlas
      key={key}
      site={site}
      albumSource={albums === null ? { ok: false, error } : { ok: true, data: albums }}
      r2PublicUrl={r2PublicUrl}
      cards={albums === null ? null : albumsToCards(albums, r2PublicUrl)}
      categories={categories}
      albumsError={error}
      loading={false}
      initialAlbumSlug={initialAlbumSlug}
      geometry={arrival?.geometry}
      arrived={arrival !== null}
    />
  );
}
const arrivedAtlas = () => atlas({ ...arrival, ...arrival.collection });

// After the passage the page is drawn before the script ends: the browser waits for that
// (public/passage-hold.js), so the chart that unrolled never leaves the screen.
if (arrival) flushSync(() => render(arrivedAtlas()));
else
  render(
    <PhotoAtlas
      site={siteConfig}
      cards={[]}
      loading
      initialAlbumSlug={legacyAddress ? null : initialAlbumSlug}
    />,
  );

async function boot() {
  try {
    const [{ site, r2PublicUrl }, collection] = await Promise.all([
      loadSiteContext(),
      fetchAlbumCollection(),
    ]);
    if (owner.destroyed) return;
    const albumsRes = collection.ok ? { ok: true, data: collection.data.albums } : collection;
    const categories = collection.ok ? collection.data.categories : [];
    const albums = resolveAlbums(albumsRes, seedAlbums);
    const redirect = legacyRedirectTarget(initialAlbumSlug, albums, categories);
    if (redirect) {
      window.history.replaceState(null, '', redirect);
      initialAlbumSlug = null;
    }
    await owner.track(mountSiteFooter(site, 'main'));
    if (arrival && albums === null) {
      render(arrivedAtlas());
      return;
    }
    render(
      atlas({
        key: legacyAddress ? (redirect ? 'catalogue' : 'album') : undefined,
        site,
        r2PublicUrl,
        albums,
        categories,
        error: albums === null ? albumsRes.error : null,
      }),
    );
  } catch {
    // The compass navigation stays available even without the optional chrome.
    await owner.track(mountSiteFooter(arrival?.site ?? siteConfig, 'main'));
    render(
      arrival
        ? arrivedAtlas()
        : atlas({
            key: legacyAddress ? 'album' : undefined,
            site: siteConfig,
            r2PublicUrl: siteConfig.r2PublicUrl,
            albums: null,
            error: 'UNKNOWN',
          }),
    );
  }
}

await boot();
