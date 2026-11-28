import { useEffect, useState } from 'react';
import { fitAtlasViewport } from './projection.js';

export function useAtlasViewport(ref, frame, options = {}) {
  const [viewport, setViewport] = useState(null);

  useEffect(() => {
    const element = ref?.current;
    if (!element || !frame) {
      setViewport(null);
      return undefined;
    }
    let active = true;
    const measure = (width, height) => {
      if (!active) return;
      setViewport(fitAtlasViewport({ width, height }, frame, options));
    };
    const measureElement = () => {
      const rect = element.getBoundingClientRect();
      measure(rect.width, rect.height);
    };
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(entries => {
            const entry = entries.find(({ target }) => target === element);
            if (!entry) return;
            const borderBox = Array.isArray(entry.borderBoxSize)
              ? entry.borderBoxSize[0]
              : entry.borderBoxSize;
            if (borderBox && Number.isFinite(borderBox.inlineSize) && Number.isFinite(borderBox.blockSize)) {
              measure(borderBox.inlineSize, borderBox.blockSize);
            } else {
              const rect = element.getBoundingClientRect();
              measure(rect.width, rect.height);
            }
          })
        : null;
    if (observer) {
      try {
        observer.observe(element, { box: 'border-box' });
      } catch {
        observer.observe(element);
      }
    }
    if (!observer) window.addEventListener('resize', measureElement);

    const fonts = typeof document !== 'undefined' ? document.fonts : null;
    const fontsChanged = () => measureElement();
    fonts?.addEventListener?.('loadingdone', fontsChanged);
    fonts?.ready?.then(() => {
      if (active) measureElement();
    });
    measureElement();

    return () => {
      active = false;
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', measureElement);
      fonts?.removeEventListener?.('loadingdone', fontsChanged);
    };
  }, [ref, frame, options.zoom, options.focus]);

  return viewport;
}
