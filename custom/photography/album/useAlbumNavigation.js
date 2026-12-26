import { useMemo } from 'react';
import { useOverlayNavigation } from '../../navigation/overlay/useOverlayNavigation.js';
import { albumAddress } from './album-history.js';

export function useAlbumNavigation({
  cards = [],
  onCloseMenu,
  focusFallback,
  initialAlbumSlug = null,
  loading = false,
} = {}) {
  const slugs = useMemo(() => cards.map(({ slug }) => slug), [cards]);
  return useOverlayNavigation({
    slugs,
    initialSlug: initialAlbumSlug,
    loading,
    onOpen: onCloseMenu,
    focusFallback,
    ...albumAddress,
  });
}
