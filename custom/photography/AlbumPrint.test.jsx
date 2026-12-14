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

it('draws the print as a torn sheet held by tape, the same for the same album', () => {
  const { container } = render(<AlbumPrint card={card} />);
  const paper = container.querySelector('.photo-atlas__paper');
  expect(paper.style.clipPath).toMatch(/^polygon\(/);
  expect(paper.getAttribute('aria-hidden')).toBe('true');
  expect(container.querySelector('.photo-atlas__tape').getAttribute('aria-hidden')).toBe('true');
  const first = paper.style.clipPath;
  cleanup();
  const again = render(<AlbumPrint card={card} />).container.querySelector('.photo-atlas__paper');
  expect(again.style.clipPath).toBe(first);
  cleanup();
  const other = render(<AlbumPrint card={{ ...card, slug: 'mare' }} />).container;
  expect(other.querySelector('.photo-atlas__paper').style.clipPath).not.toBe(first);
});

it('tilts the sheet, not the print the layout measures, and leaves the link unclipped for its focus ring', () => {
  const { container } = render(<AlbumPrint card={card} style={{ left: '4px' }} />);
  const print = container.querySelector('.photo-atlas__marker');
  expect(print.style.transform).toBe('');
  expect(print.style.rotate).toBe('');
  const sheet = container.querySelector('.photo-atlas__sheet');
  expect(sheet.style.getPropertyValue('--print-tilt')).toMatch(/^-?\d+(\.\d+)?deg$/);
  expect(sheet.style.clipPath).toBe('');
  expect(container.querySelector('.photo-atlas__print-link').style.clipPath).toBe('');
});

it('keeps the link label and the cover description inside the sheet', () => {
  const { container } = render(<AlbumPrint card={card} />);
  const link = container.querySelector('.photo-atlas__sheet .photo-atlas__print-link');
  expect(link.getAttribute('href')).toBe('/neve');
  expect(link.getAttribute('aria-label')).toBeTruthy();
});

it('draws the probe with the same sheet, so the layout measures what it shows', () => {
  const probe = render(<AlbumPrint card={card} probe />).container;
  expect(probe.querySelector('.photo-atlas__sheet .photo-atlas__paper')).not.toBeNull();
});

it('fades the cover in whole: hidden until it is loaded', () => {
  const { container } = render(<AlbumPrint card={{ ...card, coverWidth: 1000, coverHeight: 1500 }} />);
  expect(container.querySelector('.photo-atlas__cover').dataset.reveal).toBe('pending');
});

it('shows no "Apri album" line, on the chart too: the whole sheet is the link (Davide, 14/12/2026)', () => {
  const { container, getByRole } = render(<AlbumPrint card={{ ...card, description: 'Inverno' }} />);
  expect(container.textContent).not.toContain('Apri album');
  // The description stays on large screens; the link keeps its name for screen readers.
  expect(container.querySelector('.photo-atlas__album-description').textContent).toBe('Inverno');
  expect(getByRole('link', { name: /^Apri album Neve/ })).not.toBeNull();
});
