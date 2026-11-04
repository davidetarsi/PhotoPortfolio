import '/src/api/base.css';
import { createRoot } from 'react-dom/client';
import {
  fetchSite, fetchAlbums, fetchConfig, resolveSiteContent, resolveAlbums,
  albumsToCards, siteConfig, slot, texts,
} from '/src/api/index.js';
import { albums as seedAlbums } from '../../config/albums.config.js';
import { PhotoAtlas } from './PhotoAtlas.jsx';
import { parseAlbumSlug } from './album/album-history.js';

const atlasRoot = document.getElementById('photography-root');
const initialAlbumSlug = atlasRoot?.dataset.photographyEntry === 'album'
  ? parseAlbumSlug(window.location.pathname) : null;
const root = createRoot(atlasRoot);
root.render(<PhotoAtlas site={siteConfig} cards={[]} loading initialAlbumSlug={initialAlbumSlug} />);
let disposed = false;
let chromeHandles = [];

function destroyHandles(handles) {
  for (const handle of handles) handle?.destroy?.();
}

function onPageHide(event) {
  if (event.persisted === true || disposed) return;
  disposed = true;
  window.removeEventListener('pagehide', onPageHide);
  root.unmount();
  destroyHandles(chromeHandles);
  chromeHandles = [];
}

window.addEventListener('pagehide', onPageHide);

async function boot() {
  try {
    const [siteRes, albumsRes, configRes] = await Promise.all([fetchSite(), fetchAlbums(), fetchConfig()]);
    if (disposed) return;
    const r2PublicUrl = configRes.ok ? configRes.data.r2PublicUrl : siteConfig.r2PublicUrl;
    const site = resolveSiteContent(siteRes, { ...siteConfig, r2PublicUrl });
    const albums = resolveAlbums(albumsRes, seedAlbums);
    const albumSource = albums === null ? { ok: false, error: albumsRes.error } : { ok: true, data: albums };
    const implementation = await slot('footer');
    const handles = [implementation.mount(document.getElementById('site-footer'), { site, texts })];
    if (disposed) { destroyHandles(handles); return; }
    chromeHandles = handles;
    root.render(<PhotoAtlas site={site} albumSource={albumSource} r2PublicUrl={r2PublicUrl}
      cards={albums === null ? null : albumsToCards(albums, r2PublicUrl)}
      albumsError={albums === null ? albumsRes.error : null} loading={false} initialAlbumSlug={initialAlbumSlug} />);
  } catch {
    if (disposed) return;
    try {
      const implementation = await slot('footer');
      const handle = implementation.mount(document.getElementById('site-footer'), { site: siteConfig, texts });
      if (disposed) handle?.destroy?.();
      else chromeHandles = [handle];
    } catch { /* La navigazione della bussola resta disponibile anche senza chrome opzionale. */ }
    if (!disposed) root.render(<PhotoAtlas site={siteConfig} albumSource={{ ok: false, error: 'UNKNOWN' }}
      r2PublicUrl={siteConfig.r2PublicUrl} cards={null} albumsError="UNKNOWN" loading={false} initialAlbumSlug={initialAlbumSlug} />);
  }
}

await boot();
