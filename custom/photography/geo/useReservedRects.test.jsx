import { afterEach, expect, it } from 'vitest';
import { useRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { useReservedRects } from './useReservedRects.js';

afterEach(cleanup);

it('names each reserved box with its data-atlas-reserved value', () => {
  let seen = [];
  function Stage() {
    const ref = useRef(null);
    seen = useReservedRects(ref, null, false);
    return (
      <div ref={ref}>
        <div data-atlas-reserved="intro" />
        <button data-atlas-reserved="compass" />
      </div>
    );
  }
  render(<Stage />);
  expect(seen.map(rect => rect.id)).toEqual(['intro', 'compass']);
});
