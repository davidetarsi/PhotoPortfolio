import { useState } from 'react';

/**
 * An image that shows `fallback` instead when its source is missing or fails to load.
 * A new `src` gets a new attempt: the failure is remembered per source, not forever.
 *
 * With `reveal`, the image is marked `data-reveal="pending"` until it is loaded and decoded,
 * then `"shown"`, so CSS can fade it in whole instead of letting it paint in strips. An image
 * already complete when it is attached (from the cache) is shown at once, with
 * `data-reveal-instant` and no fade.
 */
export function FallbackImage({ src, alt, fallback = null, reveal = false, onLoad, ...imgProps }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const [shown, setShown] = useState(null);
  if (!src || src === failedSrc) return fallback;

  const isShown = shown?.src === src;
  const show = instant => setShown(current => (current?.src === src ? current : { src, instant }));
  const revealProps = reveal
    ? {
        'data-reveal': isShown ? 'shown' : 'pending',
        'data-reveal-instant': isShown && shown.instant ? '' : undefined,
        ref: img => {
          if (img && !isShown && img.complete && img.naturalWidth > 0) show(true);
        },
      }
    : {};
  const handleLoad = event => {
    onLoad?.(event);
    if (!reveal) return;
    const img = event.currentTarget;
    const decoded = typeof img.decode === 'function' ? img.decode() : Promise.resolve();
    decoded.then(
      () => show(false),
      () => show(false),
    );
  };
  return (
    <img
      src={src}
      alt={alt}
      {...imgProps}
      {...revealProps}
      onLoad={onLoad || reveal ? handleLoad : undefined}
      onError={() => setFailedSrc(src)}
    />
  );
}
