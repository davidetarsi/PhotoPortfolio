import '/src/api/base.css';
import {
  fetchAlbumCollection,
  resolveAlbums,
  albumsToCards,
  siteConfig,
  slot,
  texts,
} from '/src/api/index.js';
import { albums as seedAlbums } from '../../config/albums.config.js';
import { PhotoAtlas } from './PhotoAtlas.jsx';
import { parseAlbumSlug } from './album/album-history.js';
import { legacyRedirectTarget } from '../data/legacy-album-redirects.js';
import { startReactPage } from '../page-shell.js';
import { loadSiteContext } from '../site-context.js';

const atlasRoot = document.getElementById('photography-root');
let initialAlbumSlug =
  atlasRoot?.dataset.photographyEntry === 'album' ? parseAlbumSlug(window.location.pathname) : null;
const { owner, render } = startReactPage('photography', atlasRoot);
render(<PhotoAtlas site={siteConfig} cards={[]} loading initialAlbumSlug={initialAlbumSlug} />);

async function mountFooter(site) {
  const implementation = await slot('footer');
  return implementation.mount(document.getElementById('site-footer'), { site, texts });
}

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
    const albumSource = albums === null ? { ok: false, error: albumsRes.error } : { ok: true, data: albums };
    const redirect = legacyRedirectTarget(initialAlbumSlug, albums, categories);
    if (redirect) {
      window.history.replaceState(null, '', redirect);
      initialAlbumSlug = null;
    }
    await owner.track(mountFooter(site));
    render(
      <PhotoAtlas
        // A new atlas for the redirect: the loading one already opened the old address as an album.
        key={redirect ? 'catalogue' : undefined}
        site={site}
        albumSource={albumSource}
        r2PublicUrl={r2PublicUrl}
        cards={albums === null ? null : albumsToCards(albums, r2PublicUrl)}
        categories={categories}
        albumsError={albums === null ? albumsRes.error : null}
        loading={false}
        initialAlbumSlug={initialAlbumSlug}
      />,
    );
  } catch {
    // The compass navigation stays available even without the optional chrome.
    await owner.track(mountFooter(siteConfig));
    render(
      <PhotoAtlas
        site={siteConfig}
        albumSource={{ ok: false, error: 'UNKNOWN' }}
        r2PublicUrl={siteConfig.r2PublicUrl}
        cards={null}
        albumsError="UNKNOWN"
        loading={false}
        initialAlbumSlug={initialAlbumSlug}
      />,
    );
  }
}

await boot();
