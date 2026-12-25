import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { albumComposition } from '../../data/photography-layout.config.js';
import { AlbumPrint } from '../AlbumPrint.jsx';
import { chartCards, layoutAlbumPrints } from './album-layout.js';
import { sameRects } from '../geo/rects.js';
import { personalTexts } from '../../texts.it.js';

const sameSlug = (item, other) => item.slug === other.slug;
const sameSizes = (left, right) =>
  sameRects(left, right, { edges: ['width', 'height'], sameIdentity: sameSlug });
const samePlacements = (left, right) =>
  sameRects(left, right, { select: item => item.rect, sameIdentity: sameSlug });

// Phones, landscape phones and 200% zoom: matched in JS so the chart caps the prints, and in
// CSS so they shrink (see compactQuery).
export function useCompactScreen(query) {
  const [compact, setCompact] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return undefined;
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return compact;
}

export function AlbumComposition({
  cards = [],
  categories = [],
  stageSize,
  frame = null,
  reservedRects = [],
  onPlacementChange,
  selectedSlug,
  onSelect,
  dialogId,
}) {
  const probesRef = useRef(null);
  const callbackRef = useRef(onPlacementChange);
  const lastPlacementRef = useRef([]);
  const [printRects, setPrintRects] = useState([]);
  callbackRef.current = onPlacementChange;
  const compact = useCompactScreen(albumComposition.compactQuery);
  const candidates = useMemo(() => chartCards(cards, albumComposition, { compact }), [cards, compact]);
  const candidateKey = candidates
    .map(
      ({ slug, coverUrl, coverWidth, coverHeight, title, description, category }) =>
        `${slug}\u001f${coverUrl ?? ''}\u001f${coverWidth ?? ''}x${coverHeight ?? ''}\u001f${title}\u001f${description ?? ''}\u001f${category ?? ''}`,
    )
    .join('\u001e');

  const measure = useCallback(() => {
    const measured = [...(probesRef.current?.querySelectorAll('[data-layout-probe]') ?? [])].map(probe => {
      const { width, height } = probe.getBoundingClientRect();
      return { slug: probe.dataset.layoutProbe, width, height };
    });
    setPrintRects(previous => (sameSizes(previous, measured) ? previous : measured));
  }, []);

  useLayoutEffect(() => {
    let active = true;
    const update = () => {
      if (active) measure();
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    probesRef.current?.querySelectorAll('[data-layout-probe]').forEach(probe => observer?.observe(probe));
    if (!observer) window.addEventListener('resize', update);
    const fonts = document.fonts;
    fonts?.addEventListener?.('loadingdone', update);
    fonts?.ready?.then(update);
    update();
    return () => {
      active = false;
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', update);
      fonts?.removeEventListener?.('loadingdone', update);
    };
  }, [candidateKey, measure, stageSize?.width, stageSize?.height]);

  const layout = useMemo(
    () =>
      layoutAlbumPrints(candidates, stageSize, printRects, albumComposition, {
        reservedRects,
        compact,
        frame,
      }),
    [candidates, stageSize?.width, stageSize?.height, printRects, reservedRects, compact, frame],
  );

  useEffect(() => {
    if (samePlacements(lastPlacementRef.current, layout.placed)) return;
    lastPlacementRef.current = layout.placed;
    callbackRef.current?.(layout.placed.map(({ slug, rect }) => ({ slug, ...rect })));
  }, [layout.placed]);

  const cardsBySlug = useMemo(() => new Map(cards.map(card => [card.slug, card])), [cards]);
  const categoryOf = card => categories.find(category => category.slug === card.category) ?? null;

  return (
    <>
      <nav className="photo-atlas__routes" aria-label={personalTexts.photography.atlas.printsLabel}>
        {layout.placed.map(({ slug, rect }) => {
          const card = cardsBySlug.get(slug);
          if (!card) return null;
          return (
            <AlbumPrint
              key={`${slug}:${card.coverUrl ?? ''}`}
              card={card}
              category={categoryOf(card)}
              selected={selectedSlug === slug}
              onSelect={onSelect}
              dialogId={dialogId}
              style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
            />
          );
        })}
      </nav>
      <div className="photo-atlas__layout-probes" data-layout-probes aria-hidden="true" inert ref={probesRef}>
        {candidates.map(card => (
          <AlbumPrint
            key={`${card.slug}:${card.coverUrl ?? ''}`}
            card={card}
            category={categoryOf(card)}
            probe
          />
        ))}
      </div>
    </>
  );
}
