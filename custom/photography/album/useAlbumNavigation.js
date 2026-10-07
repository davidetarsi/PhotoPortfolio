import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createAlbumHistory } from './album-history.js';

function isPlainPrimary(event) {
  return !!event && !event.defaultPrevented && event.button === 0
    && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function useAlbumNavigation({ cards = [], onCloseMenu, focusFallback } = {}) {
  const [selectedSlug, setSelectedSlug] = useState(null);
  const controllerRef = useRef(null);
  const returnFocusTo = useRef(null);
  const returnFocusPath = useRef(null);
  const wasOpen = useRef(false);
  const allowedSlugsRef = useRef([]);
  const slugs = useMemo(() => cards.map(({ slug }) => slug), [cards]);
  const slugKey = slugs.join('\u001f');
  allowedSlugsRef.current = slugs;

  useEffect(() => {
    const controller = createAlbumHistory({
      window,
      allowedSlugs: () => allowedSlugsRef.current,
      onChange: setSelectedSlug,
    });
    controllerRef.current = controller;
    return () => {
      controller.destroy();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (selectedSlug && !allowedSlugsRef.current.includes(selectedSlug)) controllerRef.current?.close();
  }, [slugKey, selectedSlug]);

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
      if (document.activeElement !== document.body && document.activeElement !== document.documentElement) return;
      const opener = returnFocusTo.current;
      if (opener?.isConnected && !opener.closest('[inert]')) {
        opener.focus({ preventScroll: true });
        if (document.activeElement === opener) return;
      }
      focusFallback?.();
    };
    timer = window.setTimeout(restoreFocus, 0);
    return () => window.clearTimeout(timer);
  }, [selectedSlug, focusFallback]);

  const openFromEvent = useCallback((slug, event) => {
    if (!isPlainPrimary(event) || !allowedSlugsRef.current.includes(slug)) return false;
    const originPath = window.location.pathname;
    const opened = controllerRef.current?.open(slug) ?? false;
    if (!opened) return false;
    returnFocusTo.current = event.currentTarget ?? null;
    returnFocusPath.current = originPath;
    event.preventDefault();
    onCloseMenu?.();
    return true;
  }, [onCloseMenu]);

  const close = useCallback(() => controllerRef.current?.close(), []);
  const next = useCallback(() => {
    if (!selectedSlug || slugs.length <= 1) return false;
    const index = slugs.indexOf(selectedSlug);
    if (index < 0) return false;
    return controllerRef.current?.replace(slugs[(index + 1) % slugs.length]) ?? false;
  }, [selectedSlug, slugKey]);

  return { selectedSlug, openFromEvent, close, next, returnFocusTo };
}
