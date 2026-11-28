/**
 * The marker of a category: a dot in one of the eight marker colours. Decorative: the
 * category's name is always written next to it.
 * @param {{marker: number}} props
 */
export function CategoryMarker({ marker }) {
  return <span className="dash-marker" data-marker={marker} aria-hidden="true" />;
}
