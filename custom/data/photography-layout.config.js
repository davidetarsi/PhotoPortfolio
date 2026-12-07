export const albumComposition = Object.freeze({
  maxVisible: 5,
  // Albums on the chart when none is featured.
  fallbackVisible: 3,
  // Phones, small tablets in landscape and 200% zoom: prints shrink to cover and title, and
  // only the first compactVisible appear. photo-atlas.css repeats this query.
  compactQuery: '(max-width: 600px), (max-height: 560px), (max-width: 1023px) and (max-height: 760px)',
  compactVisible: 3,
  // Where each album's island is (design "isole degli album", 07/12/2026): the centre of the
  // print on island N, as a share of the chart. The layout moves a print off its spot only
  // when the title block, the scale, the rose or another print is there.
  slots: Object.freeze([
    Object.freeze({ x: 0.2, y: 0.63 }),
    Object.freeze({ x: 0.39, y: 0.36 }),
    Object.freeze({ x: 0.57, y: 0.7 }),
    Object.freeze({ x: 0.74, y: 0.34 }),
    Object.freeze({ x: 0.9, y: 0.64 }),
  ]),
  // Phones and other compact screens: three islands, the first higher and the third lower
  // for some air, and a small free islet.
  compactSlots: Object.freeze([
    Object.freeze({ x: 0.29, y: 0.48 }),
    Object.freeze({ x: 0.72, y: 0.41 }),
    Object.freeze({ x: 0.62, y: 0.79 }),
  ]),
  isletSlot: Object.freeze({ x: 0.88, y: 0.62 }),
  gap: 8,
  focusMargin: 4,
});
