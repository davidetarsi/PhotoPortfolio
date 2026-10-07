import { useEffect, useState } from 'react';
import { fitAtlasViewport } from './projection.js';

export function useAtlasViewport(ref, frame) {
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
      setViewport(fitAtlasViewport({ width, height }, frame));
    };
    const measureElement = () => {
      const rect = element.getBoundingClientRect();
      measure(rect.width, rect.height);
    };
    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver((entries) => {
        const entry = entries.find(({ target }) => target === element);
        if (entry) measure(entry.contentRect.width, entry.contentRect.height);
      })
      : null;
    observer?.observe(element);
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
  }, [ref, frame]);

  return viewport;
}
