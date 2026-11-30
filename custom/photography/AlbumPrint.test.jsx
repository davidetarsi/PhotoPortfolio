import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { AlbumPrint } from './AlbumPrint.jsx';

afterEach(cleanup);

const card = { slug: 'neve', title: 'Neve', description: '', coverUrl: 'https://img.test/neve/c.webp' };

it('gives the cover its real size, so the print has the photo shape before it loads', () => {
  const { container } = render(<AlbumPrint card={{ ...card, coverWidth: 1000, coverHeight: 1500 }} />);
  const cover = container.querySelector('.photo-atlas__cover');
  expect(cover.getAttribute('width')).toBe('1000');
  expect(cover.getAttribute('height')).toBe('1500');
  expect(Number(cover.style.getPropertyValue('--cover-ratio'))).toBeCloseTo(1000 / 1500);
  expect(cover.hasAttribute('data-sized')).toBe(true);
});

it('leaves the size to the image when the album does not know it', () => {
  const { container } = render(<AlbumPrint card={{ ...card, coverWidth: null, coverHeight: null }} />);
  const cover = container.querySelector('.photo-atlas__cover');
  expect(cover.hasAttribute('width')).toBe(false);
  expect(cover.hasAttribute('height')).toBe(false);
  expect(cover.hasAttribute('data-sized')).toBe(false);
});
