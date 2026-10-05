import '/src/api/base.css';
import { createRoot } from 'react-dom/client';
import {
  fetchSite, fetchAlbums, fetchConfig, resolveSiteContent, resolveAlbums,
  albumsToCards, siteConfig, slot, texts,
} from '/src/api/index.js';
import { albums as seedAlbums } from '../../config/albums.config.js';
import { PhotoAtlas } from './PhotoAtlas.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';

const root = createRoot(document.getElementById('photography-root'));
root.render(
  <StatusMessage className="photo-atlas__message" title="Caricamento delle serie fotografiche">
    <p>Sto caricando il portfolio fotografico.</p>
  </StatusMessage>,
);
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
    const handles = await Promise.all(['nav', 'footer'].map(async name => {
      const implementation = await slot(name);
      return implementation.mount(document.getElementById(`site-${name}`), { site, texts });
    }));
    if (disposed) { destroyHandles(handles); return; }
    chromeHandles = handles;
    root.render(<PhotoAtlas
      site={site}
      cards={albums === null ? null : albumsToCards(albums, r2PublicUrl)}
      albumsError={albums === null ? albumsRes.error : null}
    />);
  } catch {
    if (!disposed) root.render(<p role="alert">La pagina fotografica non è disponibile. Riprova più tardi.</p>);
  }
}

await boot();
