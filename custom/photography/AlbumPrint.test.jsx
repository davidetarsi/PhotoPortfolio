import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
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

it('gives the print the cover shape too, keeping its position, so the paper narrows to the photo', () => {
  const { container } = render(
    <AlbumPrint card={{ ...card, coverWidth: 1000, coverHeight: 1500 }} style={{ left: '12px' }} />,
  );
  const print = container.querySelector('.photo-atlas__marker');
  expect(print.hasAttribute('data-cover-sized')).toBe(true);
  expect(Number(print.style.getPropertyValue('--cover-ratio'))).toBeCloseTo(1000 / 1500);
  expect(print.style.left).toBe('12px');
});

it('keeps the full print width when the cover size is unknown', () => {
  const { container } = render(<AlbumPrint card={card} style={{ left: '12px' }} />);
  const print = container.querySelector('.photo-atlas__marker');
  expect(print.hasAttribute('data-cover-sized')).toBe(false);
  expect(print.style.left).toBe('12px');
});

it('narrows the print to the cover once it loads, for albums saved before their cover size', () => {
  const { container } = render(<AlbumPrint card={card} style={{ left: '12px' }} />);
  const cover = container.querySelector('.photo-atlas__cover');
  Object.defineProperty(cover, 'naturalWidth', { value: 1000 });
  Object.defineProperty(cover, 'naturalHeight', { value: 1500 });
  fireEvent.load(cover);
  const print = container.querySelector('.photo-atlas__marker');
  expect(print.hasAttribute('data-cover-sized')).toBe(true);
  expect(Number(print.style.getPropertyValue('--cover-ratio'))).toBeCloseTo(1000 / 1500);
  expect(print.style.left).toBe('12px');
});

it('loads the probe cover right away, so the layout can measure it even though the probe is off screen', () => {
  const probe = render(<AlbumPrint card={card} probe />).container.querySelector('.photo-atlas__cover');
  expect(probe.getAttribute('loading')).toBe('eager');
  cleanup();
  const print = render(<AlbumPrint card={card} />).container.querySelector('.photo-atlas__cover');
  expect(print.getAttribute('loading')).toBe('lazy');
});
