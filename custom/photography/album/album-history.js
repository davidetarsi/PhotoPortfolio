import { RESERVED_SLUGS, SLUG_RE } from '/src/shared/content-rules.js';

const STATE_KEY = 'photographyAlbum';
let nextSession = 0;

function objectState(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
}

function pathnameFor(slug) {
  return `/${slug}`;
}

export function parseAlbumSlug(pathname) {
  const match = typeof pathname === 'string' ? /^\/([a-z0-9][a-z0-9-]*)\/?$/.exec(pathname) : null;
  const slug = match?.[1] ?? null;
  return slug &&
    SLUG_RE.test(slug) &&
    !RESERVED_SLUGS.includes(slug) &&
    !['software', 'fotografia'].includes(slug)
    ? slug
    : null;
}

export function createAlbumHistory({ window: targetWindow = window, allowedSlugs, onChange }) {
  const origin = new URL(targetWindow.location.href).origin;
  const sessionId = `photo-atlas-${Date.now().toString(36)}-${(++nextSession).toString(36)}`;
  let activeSlug = null;
  let sessionOriginUrl = null;
  let coldEntry = false;
  let closePending = false;
  let destroyed = false;

  const known = slug => typeof slug === 'string' && allowedSlugs().includes(slug);
  const currentState = () => targetWindow.history.state;
  const markerFrom = state => (state && typeof state === 'object' ? state[STATE_KEY] : null);
  const safeOriginUrl = value => {
    try {
      const url = new URL(value, targetWindow.location.href);
      return url.origin === origin && url.pathname === '/fotografia' ? url.href : `${origin}/fotografia`;
    } catch {
      return `${origin}/fotografia`;
    }
  };
  const ownsCurrentEntry = () => {
    const marker = markerFrom(currentState());
    return marker?.sessionId === sessionId &&
      typeof marker.slug === 'string' &&
      parseAlbumSlug(targetWindow.location.pathname) === marker.slug
      ? marker
      : null;
  };

  function restoreOwnEntry(marker) {
    const state = objectState(currentState());
    if (marker.hadPreviousNamespace) state[STATE_KEY] = marker.previousNamespace;
    else delete state[STATE_KEY];
    if (Object.hasOwn(marker, 'previousPrimitiveState') && Object.keys(state).length === 0) {
      targetWindow.history.replaceState(marker.previousPrimitiveState, '', marker.originUrl);
    } else {
      targetWindow.history.replaceState(state, '', marker.originUrl);
    }
  }

  function handlePopstate() {
    if (destroyed) return;
    closePending = false;
    const marker = ownsCurrentEntry();
    if (!marker) {
      activeSlug = null;
      onChange?.(null);
      return;
    }
    if (!known(marker.slug) && !coldEntry) {
      restoreOwnEntry(marker);
      activeSlug = null;
      onChange?.(null);
      return;
    }
    activeSlug = marker.slug;
    onChange?.(marker.slug);
  }

  function handlePagehide(event) {
    if (event.persisted !== true) destroy();
  }

  function open(slug) {
    if (destroyed || closePending || !known(slug)) return false;
    const currentMarker = ownsCurrentEntry();
    if (currentMarker) return replace(slug);

    const previousState = currentState();
    const state = objectState(previousState);
    const hadPreviousNamespace = Object.hasOwn(state, STATE_KEY);
    const originScroll =
      Number.isFinite(targetWindow.scrollX) &&
      targetWindow.scrollX >= 0 &&
      Number.isFinite(targetWindow.scrollY) &&
      targetWindow.scrollY >= 0
        ? { x: targetWindow.scrollX, y: targetWindow.scrollY }
        : null;
    const marker = {
      sessionId,
      slug,
      originUrl: safeOriginUrl(targetWindow.location.href),
      ...(originScroll ? { originScroll } : {}),
      hadPreviousNamespace,
      ...(hadPreviousNamespace ? { previousNamespace: state[STATE_KEY] } : {}),
      ...(!previousState || typeof previousState !== 'object' || Array.isArray(previousState)
        ? { previousPrimitiveState: previousState }
        : {}),
    };
    sessionOriginUrl = targetWindow.location.href;
    coldEntry = false;
    state[STATE_KEY] = marker;
    targetWindow.history.pushState(state, '', pathnameFor(slug));
    activeSlug = slug;
    onChange?.(slug);
    return true;
  }

  function resume(slug) {
    if (destroyed || parseAlbumSlug(targetWindow.location.pathname) !== slug) return false;
    const previousState = currentState();
    const previousMarker = markerFrom(previousState);
    const reusableMarker =
      previousMarker &&
      previousMarker.slug === slug &&
      typeof previousMarker.sessionId === 'string' &&
      typeof previousMarker.hadPreviousNamespace === 'boolean';
    const state = objectState(previousState);
    const hadPreviousNamespace = reusableMarker
      ? previousMarker.hadPreviousNamespace
      : Object.hasOwn(state, STATE_KEY);
    const originScroll =
      reusableMarker &&
      Number.isFinite(previousMarker.originScroll?.x) &&
      previousMarker.originScroll.x >= 0 &&
      Number.isFinite(previousMarker.originScroll?.y) &&
      previousMarker.originScroll.y >= 0
        ? previousMarker.originScroll
        : null;
    const previousMarkerWithoutScroll = { ...previousMarker };
    delete previousMarkerWithoutScroll.originScroll;
    const marker = reusableMarker
      ? {
          ...previousMarkerWithoutScroll,
          sessionId,
          originUrl: safeOriginUrl(previousMarker.originUrl),
          ...(originScroll ? { originScroll } : {}),
        }
      : {
          sessionId,
          slug,
          originUrl: `${origin}/fotografia`,
          hadPreviousNamespace,
          ...(hadPreviousNamespace ? { previousNamespace: state[STATE_KEY] } : {}),
          ...(!previousState || typeof previousState !== 'object' || Array.isArray(previousState)
            ? { previousPrimitiveState: previousState }
            : {}),
        };
    state[STATE_KEY] = marker;
    sessionOriginUrl = marker.originUrl;
    coldEntry = true;
    targetWindow.history.replaceState(state, '', targetWindow.location.href);
    activeSlug = slug;
    onChange?.(slug);
    return true;
  }

  function replace(slug) {
    if (destroyed || closePending || !known(slug)) return false;
    const marker = ownsCurrentEntry();
    if (!marker) return false;
    const state = objectState(currentState());
    state[STATE_KEY] = { ...marker, slug };
    targetWindow.history.replaceState(state, '', pathnameFor(slug));
    activeSlug = slug;
    onChange?.(slug);
    return true;
  }

  function close() {
    if (destroyed || closePending) return false;
    const marker = ownsCurrentEntry();
    const closingSlug = activeSlug;
    activeSlug = null;
    onChange?.(null);
    if (!marker) {
      // State may have been replaced by another feature while this UI was open.
      // Restore only our still-canonical album URL, preserving that foreign state.
      if (closingSlug && sessionOriginUrl && targetWindow.location.pathname === pathnameFor(closingSlug)) {
        targetWindow.history.replaceState(currentState(), '', sessionOriginUrl);
        return true;
      }
      return false;
    }
    if (coldEntry) {
      coldEntry = false;
      restoreOwnEntry(marker);
      return true;
    }
    if (!known(marker.slug)) {
      restoreOwnEntry(marker);
      return true;
    }
    closePending = true;
    try {
      targetWindow.history.back();
      return true;
    } catch {
      closePending = false;
      if (ownsCurrentEntry()) restoreOwnEntry(marker);
      return false;
    }
  }

  function reconcile() {
    if (activeSlug && !known(activeSlug)) close();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    targetWindow.removeEventListener('popstate', handlePopstate);
    targetWindow.removeEventListener('pagehide', handlePagehide);
  }

  targetWindow.addEventListener('popstate', handlePopstate);
  targetWindow.addEventListener('pagehide', handlePagehide);
  return { open, replace, resume, close, destroy, reconcile };
}
