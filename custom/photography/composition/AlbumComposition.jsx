import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { albumComposition } from '../../data/photography-layout.config.js';
import { AlbumPrint } from '../AlbumPrint.jsx';
import { layoutAlbumPrints } from './album-layout.js';
import { personalTexts } from '../../texts.it.js';

function sameRects(left, right) {
  return left.length === right.length && left.every((rect, index) => rect.slug === right[index]?.slug
    && Math.abs(rect.width - right[index].width) < 0.05
    && Math.abs(rect.height - right[index].height) < 0.05);
}

function samePlacements(left, right) {
  return left.length === right.length && left.every((item, index) => {
    const other = right[index];
    return item.slug === other?.slug && ['left', 'top', 'width', 'height']
      .every((key) => Math.abs(item.rect[key] - other.rect[key]) < 0.05);
  });
}

export function AlbumComposition({
  cards = [],
  stageSize,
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
  const candidates = useMemo(() => cards.slice(0, albumComposition.maxVisible), [cards]);
  const candidateKey = candidates.map(({ slug, coverUrl, title, description }) =>
    `${slug}\u001f${coverUrl ?? ''}\u001f${title}\u001f${description ?? ''}`).join('\u001e');

  const measure = useCallback(() => {
    const measured = [...(probesRef.current?.querySelectorAll('[data-layout-probe]') ?? [])]
      .map((probe) => {
        const { width, height } = probe.getBoundingClientRect();
        return { slug: probe.dataset.layoutProbe, width, height };
      });
    setPrintRects((previous) => sameRects(previous, measured) ? previous : measured);
  }, []);

  useLayoutEffect(() => {
    let active = true;
    const update = () => { if (active) measure(); };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    probesRef.current?.querySelectorAll('[data-layout-probe]').forEach((probe) => observer?.observe(probe));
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

  const layout = useMemo(() => layoutAlbumPrints(cards, stageSize, printRects, albumComposition, { reservedRects }),
    [cards, stageSize?.width, stageSize?.height, printRects, reservedRects]);

  useEffect(() => {
    if (samePlacements(lastPlacementRef.current, layout.placed)) return;
    lastPlacementRef.current = layout.placed;
    callbackRef.current?.(layout.placed.map(({ slug, rect }) => ({ slug, ...rect })));
  }, [layout.placed]);

  const cardsBySlug = useMemo(() => new Map(cards.map((card) => [card.slug, card])), [cards]);

  return (
    <>
      <nav className="photo-atlas__routes" aria-label={personalTexts.photography.atlas.printsLabel}>
        {layout.placed.map(({ slug, rect }) => {
          const card = cardsBySlug.get(slug);
          if (!card) return null;
          return <AlbumPrint key={`${slug}:${card.coverUrl ?? ''}`} card={card} selected={selectedSlug === slug}
            onSelect={onSelect} dialogId={dialogId}
            style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }} />;
        })}
      </nav>
      <div className="photo-atlas__layout-probes" data-layout-probes aria-hidden="true" inert ref={probesRef}>
        {candidates.map((card) => <AlbumPrint key={`${card.slug}:${card.coverUrl ?? ''}`} card={card} probe />)}
      </div>
    </>
  );
}
