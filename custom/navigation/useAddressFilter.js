import { useCallback, useEffect, useMemo, useState } from 'react';
import { isPlainPrimary } from './plain-click.js';

/** Address of a page with a filter on, or of the page alone with null. */
export function filterHref(page, param, slug) {
  return slug ? `${page}?${param}=${encodeURIComponent(slug)}` : page;
}

const same = href => href;

/**
 * The filter of a list by category, kept in the address: /fotografia?categoria=<slug>. A value
 * that names no category in use means All, so a stale or mistyped link still shows the work.
 * @param {object} options
 * @param {string} options.page - Path of the page with the list.
 * @param {string} options.param - Query parameter of the filter.
 * @param {string} options.stateKey - Where the overlays of the page keep the address they were
 *   opened from (overlay-history.js).
 * @param {Array<{slug: string, title: string}>} [options.categories]
 * @param {Array | null} [options.items]
 * @param {(item: object) => string | null} options.categoryOf
 * @param {(href: string) => string} [options.address] - Last touch to the addresses of the filters.
 */
export function useAddressFilter({
  page,
  param,
  stateKey,
  categories = [],
  items = [],
  categoryOf,
  address = same,
}) {
  const [requested, setRequested] = useState(() => readParam({ page, param, stateKey }));

  useEffect(() => {
    // What opens over the page has another address: keep the filter behind it, so closing it
    // finds the list as it was left.
    const onPopstate = () => {
      if (window.location.pathname === page) setRequested(readParam({ page, param, stateKey }));
    };
    window.addEventListener('popstate', onPopstate);
    return () => window.removeEventListener('popstate', onPopstate);
  }, [page, param, stateKey]);

  const visibleCategories = useMemo(() => {
    const used = new Set((items ?? []).map(categoryOf).filter(Boolean));
    return (categories ?? []).filter(category => used.has(category.slug));
  }, [categories, items, categoryOf]);

  const active = visibleCategories.some(category => category.slug === requested) ? requested : null;

  const filteredItems = useMemo(
    () => (active ? (items ?? []).filter(item => categoryOf(item) === active) : items),
    [active, items, categoryOf],
  );

  const hrefFor = useCallback(slug => address(filterHref(page, param, slug)), [address, page, param]);

  const select = useCallback(
    (slug, event) => {
      if (!isPlainPrimary(event)) return;
      event.preventDefault();
      if ((slug ?? null) === active) return;
      window.history.pushState(null, '', hrefFor(slug));
      setRequested(slug ?? null);
    },
    [active, hrefFor],
  );

  return { active, visibleCategories, filteredItems, hrefFor, select };
}

// On the page the address says it. On the address of something open over it, after a reload,
// its history entry still holds the list it was opened from: closing it goes back there, so
// the filter starts from it.
function readParam({ page, param, stateKey }) {
  const paramOf = url => url.searchParams.get(param) || null;
  const here = new URL(window.location.href);
  if (here.pathname === page) return paramOf(here);
  try {
    const origin = new URL(window.history.state?.[stateKey]?.originUrl, here);
    return origin.origin === here.origin && origin.pathname === page ? paramOf(origin) : null;
  } catch {
    return null;
  }
}
