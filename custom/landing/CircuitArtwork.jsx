export function CircuitArtwork() {
  return (
    <svg
      className="software-home__circuit"
      viewBox="0 0 1000 260"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <g className="software-home__circuit-desktop">
        <path d="M12 70h112l34 34h126l34-34h128m42 0h136l32 32h122l30-32h174" />
        <path d="M12 218h112l34-34h126l34 34h128m42 0h136l32-32h122l30 32h174" />
        <path d="M174 104v38h72m-14 42v-32h60m180-82v38h44m-20 42v48h72m134-128v40h60m-24 42v46h82" />
        <circle cx="124" cy="70" r="7" />
        <circle cx="308" cy="104" r="7" />
        <circle cx="492" cy="70" r="7" />
        <circle cx="632" cy="218" r="7" />
        <circle cx="818" cy="70" r="7" />
        <circle className="software-home__circuit-accent" cx="928" cy="70" r="9" />
        <circle className="software-home__circuit-accent" cx="754" cy="218" r="9" />
      </g>
      <g className="software-home__circuit-compact">
        <path d="M22 12v232m956-232v232" />
        <path d="M22 88h48l20 20h40m-108 32h62l20-20h44m870-32h-48l-20 20h-40m108 32h-62l-20-20h-44" />
        <circle cx="22" cy="36" r="7" />
        <circle cx="978" cy="36" r="7" />
        <circle cx="22" cy="220" r="7" />
        <circle className="software-home__circuit-accent" cx="978" cy="220" r="9" />
      </g>
    </svg>
  );
}
