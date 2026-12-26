const PINS = [18, 30, 42, 54, 66];

/** The chip that opens the menu, as the compass rose does on the chart. */
export function MenuChip() {
  return (
    <svg className="board-menu__chip" viewBox="0 0 92 92" aria-hidden="true">
      <g className="board-menu__pins">
        {PINS.map(at => (
          <path
            key={at}
            d={`M${at} 2 h5 v10 h-5 z M${at} 80 h5 v10 h-5 z M2 ${at} h10 v5 h-10 z M80 ${at} h10 v5 h-10 z`}
          />
        ))}
      </g>
      <rect className="board-menu__body" x="12" y="12" width="68" height="68" rx="5" />
      <circle className="board-menu__mark" cx="24" cy="24" r="4" />
      <path className="board-menu__lines" d="M34 38 H58 M34 46 H58 M34 54 H58" />
      <text className="board-menu__ref" x="56" y="74">
        U9
      </text>
    </svg>
  );
}
