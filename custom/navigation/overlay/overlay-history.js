let nextSession = 0;

function objectState(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
}

/**
 * The history behind something that opens over a page and has its own address: an album over the
 * chart, a project over the board. Opening pushes an entry marked in `history.state[stateKey]`,
 * closing goes back to where it was opened from; after a direct link, closing lands on `home`.
 * @param {object} options
 * @param {Window} [options.window]
 * @param {() => string[]} options.allowedSlugs
 * @param {(slug: string | null) => void} [options.onChange]
 * @param {string} options.stateKey
 * @param {string} options.home - Path of the page underneath.
 * @param {(slug: string | null) => string} options.pathFor - Address of an item, of the page with null.
 * @param {(pathname: string) => string | null} options.parseSlug
 */
export function createOverlayHistory({
  window: targetWindow = window,
  allowedSlugs,
  onChange,
  stateKey,
  home,
  pathFor,
  parseSlug,
}) {
  const origin = new URL(targetWindow.location.href).origin;
  const sessionId = `${stateKey}-${Date.now().toString(36)}-${(++nextSession).toString(36)}`;
  let activeSlug = null;
  let sessionOriginUrl = null;
  let coldEntry = false;
  let closePending = false;
  let destroyed = false;

  const homeUrl = () => new URL(pathFor(null), origin).href;
  const known = slug => typeof slug === 'string' && allowedSlugs().includes(slug);
  const currentState = () => targetWindow.history.state;
  const markerFrom = state => (state && typeof state === 'object' ? state[stateKey] : null);
  const safeOriginUrl = value => {
    try {
      const url = new URL(value, targetWindow.location.href);
      return url.origin === origin && url.pathname === home ? url.href : homeUrl();
    } catch {
      return homeUrl();
    }
  };
  const ownsCurrentEntry = () => {
    const marker = markerFrom(currentState());
    return marker?.sessionId === sessionId &&
      typeof marker.slug === 'string' &&
      parseSlug(targetWindow.location.pathname) === marker.slug
      ? marker
      : null;
  };

  function restoreOwnEntry(marker) {
    const state = objectState(currentState());
    if (marker.hadPreviousNamespace) state[stateKey] = marker.previousNamespace;
    else delete state[stateKey];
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
    const hadPreviousNamespace = Object.hasOwn(state, stateKey);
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
      ...(hadPreviousNamespace ? { previousNamespace: state[stateKey] } : {}),
      ...(!previousState || typeof previousState !== 'object' || Array.isArray(previousState)
        ? { previousPrimitiveState: previousState }
        : {}),
    };
    sessionOriginUrl = targetWindow.location.href;
    coldEntry = false;
    state[stateKey] = marker;
    targetWindow.history.pushState(state, '', pathFor(slug));
    activeSlug = slug;
    onChange?.(slug);
    return true;
  }

  function resume(slug) {
    if (destroyed || parseSlug(targetWindow.location.pathname) !== slug) return false;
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
      : Object.hasOwn(state, stateKey);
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
          originUrl: homeUrl(),
          hadPreviousNamespace,
          ...(hadPreviousNamespace ? { previousNamespace: state[stateKey] } : {}),
          ...(!previousState || typeof previousState !== 'object' || Array.isArray(previousState)
            ? { previousPrimitiveState: previousState }
            : {}),
        };
    state[stateKey] = marker;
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
    state[stateKey] = { ...marker, slug };
    targetWindow.history.replaceState(state, '', pathFor(slug));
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
      // Restore only our still-canonical address, preserving that foreign state.
      if (closingSlug && sessionOriginUrl && parseSlug(targetWindow.location.pathname) === closingSlug) {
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
