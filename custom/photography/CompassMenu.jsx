import { CompassArtwork } from './AtlasArtwork.jsx';

export function CompassMenu({ buttonRef, expanded, onOpen }) {
  return (
    <button ref={buttonRef} className="photo-atlas__compass-menu personal-action personal-action--secondary"
      type="button" data-compass-menu data-atlas-reserved="compass" aria-expanded={expanded} onClick={onOpen}>
      <CompassArtwork />
      <span>Menu</span>
    </button>
  );
}
