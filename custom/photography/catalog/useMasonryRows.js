import { useLayoutEffect } from 'react';

/** Height of one grid row in pixels; matches grid-auto-rows of the masonry list in photo-atlas.css. */
export const MASONRY_ROW = 4;

/**
 * Lays the list out like prints on a table: each item spans as many thin grid rows as it is
 * tall, so the grid places the next one under whichever column ends first. The list keeps its
 * order for keyboards and screen readers; without ResizeObserver it stays a plain grid.
 * @param {{current: HTMLElement|null}} listRef
 * @param {string} itemsKey - Changes when the items change (filter, new albums).
 */
export function useMasonryRows(listRef, itemsKey) {
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver !== 'function') return undefined;
    const items = [...list.children];
    const measure = () => {
      for (const item of items)
        item.style.gridRowEnd = `span ${Math.max(1, Math.ceil(item.getBoundingClientRect().height / MASONRY_ROW))}`;
      list.setAttribute('data-masonry', '');
    };
    const observer = new ResizeObserver(measure);
    items.forEach(item => observer.observe(item, { box: 'border-box' }));
    return () => observer.disconnect();
  }, [listRef, itemsKey]);
}
