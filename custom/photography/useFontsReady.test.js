import { expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useFontsReady } from './useFontsReady.js';

/** A FontFaceSet whose `ready` settles only when the test says so, like a font still loading. */
function loadingFonts() {
  let settle;
  const ready = new Promise(resolve => {
    settle = resolve;
  });
  const fonts = { readCount: 0 };
  Object.defineProperty(fonts, 'ready', {
    get() {
      fonts.readCount += 1;
      return ready;
    },
  });
  return { fonts, settle };
}

it('waits for the fonts only once the chart is on the page: before that no text asks for them', async () => {
  // document.fonts.ready settled before the chart's words were there, so the chart showed in
  // the stand-in fonts and the titles changed font a moment later (Davide, 14/12/2026).
  const { fonts, settle } = loadingFonts();
  const { result, rerender } = renderHook(({ armed }) => useFontsReady(armed, { fonts }), {
    initialProps: { armed: false },
  });
  expect(result.current).toBe(false);
  expect(fonts.readCount).toBe(0);

  rerender({ armed: true });
  expect(fonts.readCount).toBe(1);
  expect(result.current).toBe(false);

  await act(async () => settle());
  expect(result.current).toBe(true);
});

it('is ready at once where the browser cannot tell (no FontFaceSet)', () => {
  const { result } = renderHook(() => useFontsReady(false, { fonts: undefined }));
  expect(result.current).toBe(true);
});
