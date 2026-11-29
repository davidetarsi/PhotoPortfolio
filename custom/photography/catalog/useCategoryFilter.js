import { useCallback, useEffect, useMemo, useState } from 'react';

const PAGE = '/fotografia';
const PARAM = 'categoria';

function isPlainPrimary(event) {
  return (
    !!event &&
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

function paramOf(url) {
  return url.searchParams.get(PARAM) || null;
}

// On /fotografia the address says it. On an album address, after a reload, the album's
// history entry still holds the catalogue it was opened from: closing the album goes back
// there, so the filter starts from it.
function readParam() {
  const here = new URL(window.location.href);
  if (here.pathname === PAGE) return paramOf(here);
  try {
    const origin = new URL(window.history.state?.photographyAlbum?.originUrl, here);
    return origin.origin === here.origin && origin.pathname === PAGE ? paramOf(origin) : null;
  } catch {
    return null;
  }
}

export function hrefFor(slug) {
  return slug ? `${PAGE}?${PARAM}=${encodeURIComponent(slug)}` : PAGE;
}

// The catalogue filter lives in the address: /fotografia?categoria=<slug>. A value that
// names no category with albums means All, so a stale or mistyped link still shows the work.
export function useCategoryFilter(categories = [], cards = []) {
  const [requested, setRequested] = useState(readParam);

  useEffect(() => {
    // An album opened from the catalogue sits on /<slug>: keep the filter behind it, so
    // closing the album finds the catalogue as it was left.
    const onPopstate = () => {
      if (window.location.pathname === PAGE) setRequested(readParam());
    };
    window.addEventListener('popstate', onPopstate);
    return () => window.removeEventListener('popstate', onPopstate);
  }, []);

  const visibleCategories = useMemo(() => {
    const used = new Set((cards ?? []).map(card => card.category).filter(Boolean));
    return (categories ?? []).filter(category => used.has(category.slug));
  }, [categories, cards]);

  const active = visibleCategories.some(category => category.slug === requested) ? requested : null;

  const filteredCards = useMemo(
    () => (active ? (cards ?? []).filter(card => card.category === active) : cards),
    [active, cards],
  );

  const select = useCallback(
    (slug, event) => {
      if (!isPlainPrimary(event)) return;
      event.preventDefault();
      if ((slug ?? null) === active) return;
      window.history.pushState(null, '', hrefFor(slug));
      setRequested(slug ?? null);
    },
    [active],
  );

  return { active, visibleCategories, filteredCards, hrefFor, select };
}
