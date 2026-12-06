// The eight category marks of the nautical chart, drawn like the signs printed on a real
// one: lateral buoys, cardinal and danger marks, light flares, anchorages, wrecks. Each
// has its colour token (--personal-marker-n in the photography theme,
// custom/design-system/themes.css).
const SYMBOLS = {
  // Port-hand can buoy.
  1: <path d="M6 4h8v12H6z" />,
  // Starboard-hand cone buoy.
  2: <path d="M10 3l6 13H4z" />,
  // Cardinal mark: two cones, one above the other.
  3: <path d="M10 2l4.5 6.5h-9zM10 10l4.5 6.5h-9z" />,
  // Light flare.
  4: <path d="M10 2c3 4 5 7 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10z" />,
  // Isolated danger: two spheres.
  5: (
    <>
      <circle cx="10" cy="6" r="3.25" />
      <circle cx="10" cy="14" r="3.25" />
    </>
  ),
  // Anchorage.
  6: (
    <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="10" cy="4.5" r="2" />
      <path d="M10 6.5v10M6.5 9.5h7M4 12.5c1 3 3.5 4.5 6 4.5s5-1.5 6-4.5" />
    </g>
  ),
  // Wreck.
  7: (
    <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M2.5 10h15M6.5 6.5v7M10 5v10M13.5 6.5v7" />
    </g>
  ),
  // Compass star.
  8: <path d="M10 1.5l2.2 6.3 6.3 2.2-6.3 2.2-2.2 6.3-2.2-6.3-6.3-2.2 6.3-2.2z" />,
};

/**
 * A category on the chart and in the catalogue: its symbol, in its colour, and its name.
 * The symbol is decorative; the name is always there, at least for screen readers.
 * @param {{marker: number, label: string, showLabel?: boolean}} props
 */
export function CategoryMark({ marker, label, showLabel = true }) {
  return (
    <span
      className="photo-category-mark"
      data-marker={marker}
      style={{ '--photo-category-color': `var(--personal-marker-${marker})` }}
    >
      <svg className="photo-category-mark__symbol" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <g data-symbol={marker} fill="currentColor">
          {SYMBOLS[marker]}
        </g>
      </svg>
      <span className={`photo-category-mark__label${showLabel ? '' : ' photo-category-mark__label--hidden'}`}>
        {label}
      </span>
    </span>
  );
}
