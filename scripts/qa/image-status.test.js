import { describe, expect, it } from 'vitest';
import { imageLoadFailures } from './image-status.js';

describe('imageLoadFailures', () => {
  it('reports incomplete and broken sourced images while ignoring empty placeholders', () => {
    expect(
      imageLoadFailures([
        { src: '/ready.svg', complete: true, naturalWidth: 2 },
        { src: '/pending.svg', complete: false, naturalWidth: 0 },
        { src: '/broken.svg', complete: true, naturalWidth: 0 },
        { src: '', complete: true, naturalWidth: 0 },
      ]),
    ).toEqual(['/pending.svg', '/broken.svg']);
  });
});
