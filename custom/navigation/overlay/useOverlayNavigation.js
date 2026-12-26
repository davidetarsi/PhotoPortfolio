import { useCallback, useEffect, useRef, useState } from 'react';
import { isPlainPrimary } from '../plain-click.js';
import { createOverlayHistory } from './overlay-history.js';

/**
 * Opens and closes items over a page, each with its own address (overlay-history.js), and gives
 * focus and scroll back where they were. The address options are read once, on mount.
 * @param {object} options
 * @param {string[]} options.slugs - What can be opened.
 * @param {string | null} [options.initialSlug] - The item of a direct link, not checked against `slugs`.
 * @param {boolean} [options.loading]
 * @param {() => void} [options.onOpen]
 * @param {(info: {coldEntry: boolean}) => void} [options.focusFallback] - When the opener is gone.
 * @param {string} options.stateKey
 * @param {string} options.home
 * @param {(slug: string | null) => string} options.pathFor
 * @param {(pathname: string) => string | null} options.parseSlug
 */
export function useOverlayNavigation({
  slugs,
  initialSlug = null,
  loading = false,
  onOpen,
  focusFallback,
  stateKey,
  home,
  pathFor,
  parseSlug,
}) {
  const [selectedSlug, setSelectedSlug] = useState(null);
  const controllerRef = useRef(null);
  const returnFocusTo = useRef(null);
  const returnFocusPath = useRef(null);
  const returnScrollPosition = useRef(null);
  const coldEntry = useRef(false);
  const coldScrollRestored = useRef(false);
  const wasOpen = useRef(false);
  const allowedSlugsRef = useRef([]);
  const slugKey = slugs.join('\u001f');
  allowedSlugsRef.current = slugs;

  useEffect(() => {
    const controller = createOverlayHistory({
      window,
      allowedSlugs: () => allowedSlugsRef.current,
      onChange: setSelectedSlug,
      stateKey,
      home,
      pathFor,
      parseSlug,
    });
    controllerRef.current = controller;
    if (initialSlug) {
      const marker = window.history.state?.[stateKey];
      try {
        const origin = new URL(marker?.originUrl, window.location.href);
        if (origin.origin === window.location.origin && origin.pathname === home) {
          returnFocusPath.current = origin.pathname;
          const scroll = marker.originScroll;
          returnScrollPosition.current =
            Number.isFinite(scroll?.x) && scroll.x >= 0 && Number.isFinite(scroll?.y) && scroll.y >= 0
              ? scroll
              : null;
        }
      } catch {
        /* Un marker non valido usa la pagina di partenza come origine sicura. */
      }
      if (controller.resume(initialSlug)) {
        returnFocusPath.current = home;
        coldEntry.current = true;
      }
    }
    return () => {
      controller.destroy();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (selectedSlug && !allowedSlugsRef.current.includes(selectedSlug) && !coldEntry.current)
      controllerRef.current?.close();
  }, [slugKey, selectedSlug]);

  useEffect(() => {
    if (!selectedSlug || loading || !coldEntry.current || coldScrollRestored.current) return undefined;
    const scroll = returnScrollPosition.current;
    if (!scroll || !Number.isFinite(scroll.x) || scroll.x < 0 || !Number.isFinite(scroll.y) || scroll.y < 0) {
      coldScrollRestored.current = true;
      return undefined;
    }
    const restoreScroll = () => {
      window.scrollTo({ left: scroll.x, top: scroll.y, behavior: 'instant' });
      coldScrollRestored.current = true;
    };
    if (typeof window.requestAnimationFrame === 'function') {
      const frame = window.requestAnimationFrame(restoreScroll);
      return () => window.cancelAnimationFrame(frame);
    }
    const timer = window.setTimeout(restoreScroll, 0);
    return () => window.clearTimeout(timer);
  }, [selectedSlug, loading, slugKey]);

  useEffect(() => {
    if (selectedSlug) {
      wasOpen.current = true;
      return undefined;
    }
    if (!wasOpen.current) return undefined;
    wasOpen.current = false;
    let timer;
    let attempts = 0;
    const restoreFocus = () => {
      if (document.querySelector('dialog[open]')) return;
      // History.back() dispatches popstate asynchronously; wait for its URL restore
      // instead of focusing while Chrome is still completing native dialog close.
      if (window.location.pathname !== returnFocusPath.current) {
        if (attempts++ < 20) timer = window.setTimeout(restoreFocus, 16);
        return;
      }
      if (
        document.activeElement !== document.body &&
        document.activeElement !== document.documentElement &&
        !coldEntry.current
      )
        return;
      const opener = returnFocusTo.current;
      if (opener?.isConnected && !opener.closest('[inert]')) {
        opener.focus({ preventScroll: true });
        if (document.activeElement === opener) return;
      }
      const scroll = returnScrollPosition.current;
      if (scroll && Number.isFinite(scroll.x) && Number.isFinite(scroll.y)) {
        window.scrollTo({ left: scroll.x, top: scroll.y, behavior: 'instant' });
      }
      focusFallback?.({ coldEntry: coldEntry.current });
      coldEntry.current = false;
    };
    timer = window.setTimeout(restoreFocus, 0);
    return () => window.clearTimeout(timer);
  }, [selectedSlug, focusFallback]);

  const openFromEvent = useCallback(
    (slug, event) => {
      if (!isPlainPrimary(event) || !allowedSlugsRef.current.includes(slug)) return false;
      const originPath = window.location.pathname;
      const opened = controllerRef.current?.open(slug) ?? false;
      if (!opened) return false;
      returnFocusTo.current = event.currentTarget ?? null;
      returnFocusPath.current = originPath;
      returnScrollPosition.current = null;
      event.preventDefault();
      onOpen?.();
      return true;
    },
    [onOpen],
  );

  const close = useCallback(() => controllerRef.current?.close(), []);
  return { selectedSlug, openFromEvent, close, returnFocusTo };
}
