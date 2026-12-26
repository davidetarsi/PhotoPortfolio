import { filterHref, useAddressFilter } from '../../navigation/useAddressFilter.js';
import { albumAddress } from '../album/album-history.js';

const PARAM = 'categoria';
const categoryOf = card => card.category;

export function hrefFor(slug) {
  return filterHref(albumAddress.home, PARAM, slug);
}

/** The filter of the series, by category: /fotografia?categoria=<slug>. */
export function useCategoryFilter(categories = [], cards = []) {
  const { filteredItems, ...filter } = useAddressFilter({
    page: albumAddress.home,
    param: PARAM,
    stateKey: albumAddress.stateKey,
    categories,
    items: cards,
    categoryOf,
  });
  return { ...filter, filteredCards: filteredItems };
}
