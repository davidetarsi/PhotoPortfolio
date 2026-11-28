import { describe, expect, it } from 'vitest';
import { texts } from '../../../config/texts.config.js';
import { formatText } from '../../shared/formatText.js';
import { photoCount, summarizeManifest } from './album-summary.js';

describe('summarizeManifest', () => {
  it('summarizes an empty or populated manifest', () => {
    expect(summarizeManifest([])).toEqual({ photoCount: 0, firstPhoto: null });
    expect(summarizeManifest([{ name: 'cover.webp' }, { name: 'second.webp' }])).toEqual({
      photoCount: 2,
      firstPhoto: 'cover.webp',
    });
  });
});

describe('photoCount', () => {
  it('formats empty, singular, and plural photo counts', () => {
    expect(photoCount(0)).toBe(texts.admin.albums.photoCountNone);
    expect(photoCount(1)).toBe(texts.admin.albums.photoCountOne);
    expect(photoCount(3)).toBe(formatText(texts.admin.albums.photoCountMany, { n: 3 }));
  });
});
