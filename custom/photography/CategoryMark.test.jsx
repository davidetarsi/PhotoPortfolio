import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { CategoryMark } from './CategoryMark.jsx';

afterEach(cleanup);

it('renders symbol n with its color token and the category name', () => {
  const { container } = render(<CategoryMark marker={3} label="Viaggi" />);
  const mark = container.querySelector('.photo-category-mark');
  expect(mark.dataset.marker).toBe('3');
  expect(mark.style.getPropertyValue('--photo-category-color')).toBe('var(--personal-marker-3)');
  const symbol = mark.querySelector('svg');
  expect(symbol.getAttribute('aria-hidden')).toBe('true');
  expect(symbol.querySelector('[data-symbol="3"]')).not.toBeNull();
  const name = screen.getByText('Viaggi');
  expect(name.className).toBe('photo-category-mark__label');
});

it('hides the name visually but keeps it for screen readers when showLabel is false', () => {
  render(<CategoryMark marker={1} label="Sport" showLabel={false} />);
  expect(screen.getByText('Sport').className).toBe(
    'photo-category-mark__label photo-category-mark__label--hidden',
  );
});

it('draws a different symbol for each of the eight markers', () => {
  const shapes = new Set();
  for (let n = 1; n <= 8; n++) {
    const { container } = render(<CategoryMark marker={n} label={`C${n}`} />);
    shapes.add(container.querySelector('[data-symbol]').innerHTML);
    cleanup();
  }
  expect(shapes.size).toBe(8);
});
