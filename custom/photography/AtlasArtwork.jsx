export function AtlasArtwork() {
  return (
    <svg
      className="photo-atlas__cartography"
      viewBox="0 0 1200 760"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMinYMax meet"
    >
      <path className="photo-atlas__sea" d="M0 0h1200v760H0z" />
      <path className="photo-atlas__coast" d="M0 400c71-18 132-7 176 35 43 40 54 100 109 124 53 22 98 9 145 53 35 32 66 89 127 148H0z" />
      <path className="photo-atlas__contour" d="M-20 447c95-28 157-4 202 42s59 99 112 119 98 12 147 61 72 91 126 112" />
      <path className="photo-atlas__contour" d="M-20 490c99-25 163-2 208 42s64 92 116 111 101 18 151 63 73 80 122 102" />
      <path className="photo-atlas__contour" d="M-20 535c104-22 170 1 217 43s69 85 122 104 104 24 155 66 75 69 119 91" />
      <path className="photo-atlas__route" d="M84 327c143-79 208 36 340-17s197-100 307-35 168 5 278-70" />
      {[{ x: 255, y: 305 }, { x: 641, y: 284 }, { x: 1009, y: 205 }].map(({ x, y }) => (
        <g className="photo-atlas__pin" key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <path d="M0 18C-3 11-12 3-12-5a12 12 0 1 1 24 0c0 8-9 16-12 23z" />
          <circle cy="-5" r="3.5" />
        </g>
      ))}
    </svg>
  );
}

export function CompassArtwork() {
  return (
    <div className="photo-atlas__chart-decoration-space">
      <svg className="photo-atlas__compass-artwork" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <g className="photo-atlas__compass-rose" transform="translate(50 50)">
          <circle className="photo-atlas__compass-ring" r="46" />
          <circle className="photo-atlas__compass-inner" r="34" />
          <path className="photo-atlas__compass-cardinal" d="M0-30 7 0 0 30-7 0z" />
          <path className="photo-atlas__compass-cross" d="M-28 0h56M0-28v56" />
          <circle className="photo-atlas__compass-center" r="4" />
        </g>
      </svg>
    </div>
  );
}
