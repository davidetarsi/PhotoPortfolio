const EDGES = ['left', 'top', 'width', 'height'];

/**
 * True when two lists hold the same rectangles, to within `tolerance` pixels: used to
 * skip a state update when a measurement only moved by rounding noise.
 * @param {{tolerance?: number, edges?: string[], select?: Function, sameIdentity?: Function}} [options]
 *   `edges` to compare (all four by default), `select` to read the rectangle of an item,
 *   `sameIdentity` to require the same item at each position.
 */
export function sameRects(
  previous,
  next,
  { tolerance = 0.05, edges = EDGES, select = item => item, sameIdentity = () => true } = {},
) {
  return (
    previous.length === next.length &&
    previous.every((item, index) => {
      const other = next[index];
      if (!other || !sameIdentity(item, other)) return false;
      const a = select(item);
      const b = select(other);
      return edges.every(edge => Math.abs(a[edge] - b[edge]) < tolerance);
    })
  );
}

/** True when two rectangles overlap; each may give right/bottom or width/height. */
export function overlaps(a, b) {
  const edges = rect => ({
    left: rect.left,
    top: rect.top,
    right: rect.right ?? rect.left + rect.width,
    bottom: rect.bottom ?? rect.top + rect.height,
  });
  const first = edges(a);
  const second = edges(b);
  return (
    first.left < second.right &&
    first.right > second.left &&
    first.top < second.bottom &&
    first.bottom > second.top
  );
}
