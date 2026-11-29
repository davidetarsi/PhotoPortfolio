import { albumComposition } from '../../data/photography-layout.config.js';

const offsets = [
  [0, 0],
  [24, 0],
  [-24, 0],
  [0, 24],
  [0, -24],
];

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

export function layoutAlbumPrints(cards, stageSize, printRects, composition, { reservedRects = [] } = {}) {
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

  safeCards.slice(0, composition.maxVisible).forEach((card, index) => {
    const size = sizesBySlug.get(card.slug);
    if (!validRect({ left: 0, top: 0, width: size?.width, height: size?.height })) return;

    const slot = composition.slots[index];
    for (const [offsetX, offsetY] of offsets) {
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

      placed.push({ slug: card.slug, rect });
      occupied.push(bounds);
      break;
    }
  });

  const placedSlugs = new Set(placed.map(({ slug }) => slug));
  return {
    placed,
    unplaced: safeCards.filter(({ slug }) => !placedSlugs.has(slug)).map(({ slug }) => slug),
  };
}

/**
 * The albums the chart shows: the featured ones, in the order given, up to
 * albumComposition.maxVisible; with none featured, the first three.
 */
export function chartCards(cards) {
  const list = Array.isArray(cards) ? cards : [];
  const featured = list.filter(card => card.featured === true);
  return featured.length ? featured.slice(0, albumComposition.maxVisible) : list.slice(0, 3);
}
