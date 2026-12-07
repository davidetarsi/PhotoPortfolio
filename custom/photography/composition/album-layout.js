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

function candidateOffsets(slot, size, stageSize) {
  const scan = [];
  for (let top = 0; top + size.height <= stageSize.height; top += SCAN_STEP)
    for (let left = 0; left + size.width <= stageSize.width; left += SCAN_STEP)
      scan.push([
        left + size.width / 2 - slot.x * stageSize.width,
        top + size.height / 2 - slot.y * stageSize.height,
      ]);
  scan.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  return [...offsets, ...scan];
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

export function layoutAlbumPrints(
  cards,
  stageSize,
  printRects,
  composition,
  { reservedRects = [], compact = false } = {},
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
  const placed = [];
  const occupied = reservedRects.map(rect => expanded(rect, composition.focusMargin));
  const padding = composition.focusMargin;

  // The first print with no room ends the run: the chart shows the first albums or none of
  // the later ones, never a later album in place of an earlier one.
  // Compact screens have their own spots, when the composition gives them.
  const slots =
    compact && Array.isArray(composition.compactSlots) ? composition.compactSlots : composition.slots;
  for (const [index, card] of safeCards.slice(0, Math.min(composition.maxVisible, slots.length)).entries()) {
    const size = sizesBySlug.get(card.slug);
    if (!validRect({ left: 0, top: 0, width: size?.width, height: size?.height })) break;

    const slot = slots[index];
    let fitted = null;
    for (const [offsetX, offsetY] of candidateOffsets(slot, size, stageSize)) {
      const rect = {
        left: slot.x * stageSize.width - size.width / 2 + offsetX,
        top: slot.y * stageSize.height - size.height / 2 + offsetY,
        width: size.width,
        height: size.height,
      };
      const bounds = expanded(rect, padding);
      const inside =
        bounds.left >= 0 &&
        bounds.top >= 0 &&
        bounds.right <= stageSize.width &&
        bounds.bottom <= stageSize.height;
      if (!inside || occupied.some(other => overlapsWithGap(bounds, other, composition.gap))) continue;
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
