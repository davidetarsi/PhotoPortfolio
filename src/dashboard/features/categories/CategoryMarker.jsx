/**
 * The marker of a category: a dot in one of the eight marker colours, with its number so
 * that it never relies on colour alone. Decorative for screen readers: the category's
 * name is always written next to it.
 * @param {{marker: number}} props
 */
export function CategoryMarker({ marker }) {
  return (
    <span className="dash-marker" data-marker={marker} aria-hidden="true">
      {marker}
    </span>
  );
}
