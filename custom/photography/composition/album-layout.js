const offsets = [
  [0, 0],
  [24, 0],
  [-24, 0],
  [0, 24],
  [0, -24],
];

// When a slot is taken, a print tries the rest of the chart on this grid, nearest first.
const SCAN_STEP = 12;

const finitePositive = value => Number.isFinite(value) && value > 0;
const finiteNonNegative = value => Number.isFinite(value) && value >= 0;

function validRect(rect) {
  return (
    rect &&
    Number.isFinite(rect.left) &&
    Number.isFinite(rect.top) &&
    finitePositive(rect.width) &&
    finitePositive(rect.height)
  );
}

function expanded(rect, margin) {
  return {
    left: rect.left - margin,
    top: rect.top - margin,
    right: rect.left + rect.width + margin,
    bottom: rect.top + rect.height + margin,
  };
}

function overlapsWithGap(a, b, gap) {
  return a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;
}

function candidateOffsets(anchor, size, stageSize, unit) {
  const scan = [];
  const step = SCAN_STEP * unit;
  for (let top = 0; top + size.height <= stageSize.height; top += step)
    for (let left = 0; left + size.width <= stageSize.width; left += step)
      scan.push([left + size.width / 2 - anchor.x, top + size.height / 2 - anchor.y]);
  scan.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  return [...offsets.map(([x, y]) => [x * unit, y * unit]), ...scan];
}

function validComposition(composition) {
  return (
    composition &&
    Number.isInteger(composition.maxVisible) &&
    composition.maxVisible >= 0 &&
    composition.maxVisible <= 5 &&
    Array.isArray(composition.slots) &&
    composition.slots.length >= composition.maxVisible &&
    composition.slots.every(
      slot =>
        slot &&
        typeof slot === 'object' &&
        Number.isFinite(slot.x) &&
        Number.isFinite(slot.y) &&
        slot.x >= 0 &&
        slot.x <= 1 &&
        slot.y >= 0 &&
        slot.y <= 1,
    ) &&
    finiteNonNegative(composition.gap) &&
    finiteNonNegative(composition.focusMargin)
  );
}

/**
 * Where the featured prints go: each on its slot, nudged or moved along the chart when the slot
 * is taken. Slots are shares of `frame`: the whole stage, or on phones the fixed sheet
 * (geo/sheet.js), whose `unit` also scales the nudges and the gaps, so the prints keep the same
 * spots on every phone. Prints stay inside the stage and off `reservedRects`.
 */
export function layoutAlbumPrints(
  cards,
  stageSize,
  printRects,
  composition,
  { reservedRects = [], compact = false, frame = null } = {},
) {
  const safeCards = Array.isArray(cards) ? cards : [];
  const unplaced = safeCards.map(({ slug }) => slug);
  if (
    !Array.isArray(cards) ||
    !Array.isArray(printRects) ||
    !Array.isArray(reservedRects) ||
    !finitePositive(stageSize?.width) ||
    !finitePositive(stageSize?.height) ||
    !validComposition(composition) ||
    reservedRects.some(rect => !validRect(rect))
  ) {
    return { placed: [], unplaced };
  }

  const sizesBySlug = new Map(
    printRects
      .filter(rect => rect && typeof rect === 'object' && typeof rect.slug === 'string')
      .map(rect => [rect.slug, rect]),
  );
  const area = frame ?? { left: 0, top: 0, width: stageSize.width, height: stageSize.height, unit: 1 };
  const unit = area.unit;
  const placed = [];
  const padding = composition.focusMargin * unit;
  const gap = composition.gap * unit;
  const occupied = reservedRects.map(rect => expanded(rect, padding));

  // The first print with no room ends the run: the chart shows the first albums or none of
  // the later ones, never a later album in place of an earlier one.
  // Compact screens have their own spots, when the composition gives them.
  const slots =
    compact && Array.isArray(composition.compactSlots) ? composition.compactSlots : composition.slots;
  for (const [index, card] of safeCards.slice(0, Math.min(composition.maxVisible, slots.length)).entries()) {
    const size = sizesBySlug.get(card.slug);
    if (!validRect({ left: 0, top: 0, width: size?.width, height: size?.height })) break;

    const slot = slots[index];
    const anchor = { x: area.left + slot.x * area.width, y: area.top + slot.y * area.height };
    let fitted = null;
    for (const [offsetX, offsetY] of candidateOffsets(anchor, size, stageSize, unit)) {
      const rect = {
        left: anchor.x - size.width / 2 + offsetX,
        top: anchor.y - size.height / 2 + offsetY,
        width: size.width,
        height: size.height,
      };
      const bounds = expanded(rect, padding);
      const inside =
        bounds.left >= 0 &&
        bounds.top >= 0 &&
        bounds.right <= stageSize.width &&
        bounds.bottom <= stageSize.height;
      if (!inside || occupied.some(other => overlapsWithGap(bounds, other, gap))) continue;
      fitted = { rect, bounds };
      break;
    }
    if (!fitted) break;
    placed.push({ slug: card.slug, rect: fitted.rect });
    occupied.push(fitted.bounds);
  }

  const placedSlugs = new Set(placed.map(({ slug }) => slug));
  return {
    placed,
    unplaced: safeCards.filter(({ slug }) => !placedSlugs.has(slug)).map(({ slug }) => slug),
  };
}

/**
 * The albums the chart shows: the featured ones, in the order given, up to
 * composition.maxVisible; with none featured, the first composition.fallbackVisible.
 * On compact screens neither goes past composition.compactVisible.
 */
export function chartCards(cards, composition, { compact = false } = {}) {
  const list = Array.isArray(cards) ? cards : [];
  const featured = list.filter(card => card.featured === true);
  const cap = compact && Number.isInteger(composition.compactVisible) ? composition.compactVisible : Infinity;
  return featured.length
    ? featured.slice(0, Math.min(composition.maxVisible, cap))
    : list.slice(0, Math.min(composition.fallbackVisible, cap));
}
