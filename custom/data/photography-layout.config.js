export const albumComposition = Object.freeze({
  maxVisible: 5,
  // Albums on the chart when none is featured.
  fallbackVisible: 3,
  // Phones, small tablets in landscape and 200% zoom: prints shrink to cover and title, and
  // only the first compactVisible appear. photo-atlas.css repeats this query.
  compactQuery: '(max-width: 600px), (max-height: 560px), (max-width: 1023px) and (max-height: 760px)',
  compactVisible: 3,
  // Phones held upright: the chart is a fixed sheet, the same on every phone, grown or shrunk
  // to the screen (Davide, 25/12/2026; docs/design/carta-telefono-fissa.md). Inside
  // compactQuery, so phones keep their spots and their three prints.
  sheetQuery: '(max-width: 600px) and (orientation: portrait)',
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
  // Phones and other compact screens: three islands in a zig-zag, right, left, right, the
  // first just under the title block (Davide, 14/12/2026). It uses the sea under the title,
  // so three prints fit also on a phone that Safari's bars leave about 660 px high.
  compactSlots: Object.freeze([
    Object.freeze({ x: 0.7, y: 0.34 }),
    Object.freeze({ x: 0.26, y: 0.49 }),
    Object.freeze({ x: 0.7, y: 0.63 }),
  ]),
  // A small free islet under the second print: tall phones show it, short ones leave it out.
  isletSlot: Object.freeze({ x: 0.2, y: 0.76 }),
  gap: 8,
  focusMargin: 4,
});
