const STATE_KEY = 'photographyAlbum';
let nextSession = 0;

function objectState(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
}

function pathnameFor(slug) {
  return `/${slug}`;
}

export function createAlbumHistory({ window: targetWindow = window, allowedSlugs, onChange }) {
  const sessionId = `photo-atlas-${Date.now().toString(36)}-${(++nextSession).toString(36)}`;
  let activeSlug = null;
  let sessionOriginUrl = null;
  let closePending = false;
  let destroyed = false;

  const known = slug => typeof slug === 'string' && allowedSlugs().includes(slug);
  const currentState = () => targetWindow.history.state;
  const markerFrom = state => state && typeof state === 'object' ? state[STATE_KEY] : null;
  const ownsCurrentEntry = () => {
    const marker = markerFrom(currentState());
    return marker?.sessionId === sessionId && typeof marker.slug === 'string'
      && targetWindow.location.pathname === pathnameFor(marker.slug) ? marker : null;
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
    if (!known(marker.slug)) {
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
    const marker = {
      sessionId,
      slug,
      originUrl: targetWindow.location.href,
      hadPreviousNamespace,
      ...(hadPreviousNamespace ? { previousNamespace: state[STATE_KEY] } : {}),
      ...(!previousState || typeof previousState !== 'object' || Array.isArray(previousState)
        ? { previousPrimitiveState: previousState } : {}),
    };
    sessionOriginUrl = targetWindow.location.href;
    state[STATE_KEY] = marker;
    targetWindow.history.pushState(state, '', pathnameFor(slug));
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
  return { open, replace, close, destroy, reconcile };
}
