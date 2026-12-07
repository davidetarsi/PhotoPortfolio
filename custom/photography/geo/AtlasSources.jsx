import { createPortal } from 'react-dom';
import { personalTexts } from '../../texts.it.js';

const t = personalTexts.photography.attribution;

/**
 * The chart's sources and limits, as "Fonti" in the site footer. Until the footer is
 * mounted (or if it fails) they stay at the end of the page, so the credits are never lost.
 */
export function AtlasSources({ geometry, geometryError = false }) {
  const sources = (
    <details className="photo-atlas__attribution">
      <summary>{t.summary}</summary>
      {geometry ? (
        <>
          <p>
            {geometry.attribution.land} {geometry.attribution.bathymetry}
            {geometry.attribution.stride > 0 && ` ${t.stride(geometry.attribution.stride)}`}
          </p>
          <p>{t.note}</p>
        </>
      ) : geometryError ? (
        <p>{t.unavailable}</p>
      ) : (
        <p>{t.loading}</p>
      )}
    </details>
  );
  const footer = typeof document === 'undefined' ? null : document.querySelector('#site-footer .site-footer');
  return footer ? createPortal(sources, footer) : sources;
}
