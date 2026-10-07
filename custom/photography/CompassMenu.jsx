import { CompassArtwork } from './AtlasArtwork.jsx';

export function CompassMenu({ buttonRef, expanded, onOpen }) {
  return (
    <button ref={buttonRef} className="photo-atlas__compass-menu"
      type="button" data-compass-menu data-atlas-reserved="compass" aria-expanded={expanded} onClick={onOpen}>
      <CompassArtwork />
      <span>Menu</span>
    </button>
  );
}
