import { useState } from 'react';

/**
 * An image that shows `fallback` instead when its source is missing or fails to load.
 * A new `src` gets a new attempt: the failure is remembered per source, not forever.
 */
export function FallbackImage({ src, alt, fallback = null, ...imgProps }) {
  const [failedSrc, setFailedSrc] = useState(null);
  if (!src || src === failedSrc) return fallback;
  return <img src={src} alt={alt} {...imgProps} onError={() => setFailedSrc(src)} />;
}
