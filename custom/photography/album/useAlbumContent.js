import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchManifest, photosFromManifest, resolveAlbumPage } from '/src/api/index.js';

const initialState = { status: 'loading', album: null, photos: [], error: null };

export function useAlbumContent({
  slug,
  albumSource,
  r2PublicUrl,
  loading = false,
  loadManifest = fetchManifest,
}) {
  const [state, setState] = useState(initialState);
  const [retryVersion, setRetryVersion] = useState(0);
  const generation = useRef(0);
  const retry = useCallback(() => setRetryVersion(value => value + 1), []);

  useEffect(() => {
    if (loading) {
      setState(initialState);
      return undefined;
    }
    const current = ++generation.current;
    let active = true;
    setState(initialState);
    Promise.resolve()
      .then(() => loadManifest(slug))
      .then(manifestResult => {
        if (!active || current !== generation.current) return;
        const resolved = resolveAlbumPage(slug, albumSource, manifestResult);
        if (resolved.kind === 'not_found') {
          setState({ status: 'not_found', album: null, photos: [], error: null });
          return;
        }
        if (resolved.kind === 'error') {
          setState({ status: 'error', album: null, photos: [], error: resolved.code });
          return;
        }
        if (resolved.kind === 'empty') {
          setState({ status: 'empty', album: resolved.album, photos: [], error: null });
          return;
        }
        const photos = photosFromManifest(resolved.entries, slug, r2PublicUrl);
        if (resolved.entries.length > 0 && photos.length === 0) {
          setState({ status: 'no_image_url', album: resolved.album, photos: [], error: null });
          return;
        }
        setState({ status: 'ready', album: resolved.album, photos, error: null });
      })
      .catch(() => {
        if (active && current === generation.current) {
          setState({ status: 'error', album: null, photos: [], error: 'unknown' });
        }
      });

    return () => {
      active = false;
    };
  }, [slug, albumSource, r2PublicUrl, loading, loadManifest, retryVersion]);

  return { ...state, retry };
}
