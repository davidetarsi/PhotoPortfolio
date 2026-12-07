import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ChartMarks } from './ChartMarks.jsx';

afterEach(cleanup);

const stageSize = { width: 1200, height: 800 };
const print = (slug, left, top) => ({ slug, left, top, width: 150, height: 200 });
// The menu button: the rose (viewBox 100 × 108) on its left, as tall as the button.
const compass = { id: 'compass', left: 1080, top: 680, width: 200, height: 108 };

describe('ChartMarks', () => {
  it('chains five albums with hand circles numbered 1 to 5', () => {
    const rects = ['a', 'b', 'c', 'd', 'e'].map((slug, i) => print(slug, 100 + i * 200, 100));
    const { container } = render(
      <ChartMarks stageSize={stageSize} placedRects={rects} reservedRects={[compass]} />,
    );
    expect(container.querySelector('[data-route]').getAttribute('d').match(/C/g)).toHaveLength(4);
    expect([...container.querySelectorAll('[data-route-number]')].map(n => n.textContent)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
    expect(container.querySelectorAll('[data-route-circle]')).toHaveLength(5);
  });

  it('writes the number on the left of a point set on the left of its print', () => {
    const { container } = render(
      <ChartMarks stageSize={stageSize} placedRects={[print('a', 500, 600)]} reservedRects={[]} />,
    );
    const number = container.querySelector('[data-route-number]');
    expect(number.getAttribute('text-anchor')).toBe('end');
    expect(Number(number.getAttribute('x'))).toBeLessThan(474);
  });

  it('gives the route a pencil to be drawn with, and times each circle on its album', () => {
    const rects = ['a', 'b', 'c'].map((slug, i) => print(slug, 100 + i * 300, 100));
    const { container } = render(<ChartMarks stageSize={stageSize} placedRects={rects} reservedRects={[]} />);
    const route = container.querySelector('[data-route]');
    const maskId = route.getAttribute('mask').match(/^url\(#(.+)\)$/)[1];
    const pen = container.querySelector(`mask[id="${maskId}"] [data-route-pen]`);
    expect(pen.getAttribute('d')).toBe(route.getAttribute('d'));
    // Normalised length: the drawing takes the same time whatever the route is, even if it moves.
    expect(pen.getAttribute('pathLength')).toBe('1');
    const circles = [...container.querySelectorAll('[data-route-circle]')];
    expect(circles.map(circle => circle.getAttribute('pathLength'))).toEqual(['1', '1', '1']);
    expect(
      [...container.querySelectorAll('[data-route-mark]')].map(mark =>
        mark.style.getPropertyValue('--draw-at'),
      ),
    ).toEqual(['1.35s', '1.9s', '2.45s']);
  });

  it('marks one album with a circle and no line', () => {
    const { container } = render(
      <ChartMarks stageSize={stageSize} placedRects={[print('a', 100, 100)]} reservedRects={[]} />,
    );
    expect(container.querySelector('[data-route]')).toBeNull();
    expect(container.querySelectorAll('[data-route-circle]')).toHaveLength(1);
  });

  it('draws no route without albums, but keeps the rhumb lines of the rose', () => {
    const { container } = render(
      <ChartMarks stageSize={stageSize} placedRects={[]} reservedRects={[compass]} />,
    );
    expect(container.querySelector('[data-route]')).toBeNull();
    expect(container.querySelectorAll('[data-route-circle]')).toHaveLength(0);
    const lines = container.querySelectorAll('[data-rhumb]');
    expect(lines).toHaveLength(32);
    expect(lines[0].getAttribute('x1')).toBe('1130');
    expect(lines[0].getAttribute('y1')).toBe('738');
  });

  it('draws no rhumb lines before the rose is measured', () => {
    const { container } = render(<ChartMarks stageSize={stageSize} placedRects={[]} reservedRects={[]} />);
    expect(container.querySelectorAll('[data-rhumb]')).toHaveLength(0);
  });

  it('follows the layout when the prints move', () => {
    const first = [print('a', 100, 100), print('b', 500, 100)];
    const { container, rerender } = render(
      <ChartMarks stageSize={stageSize} placedRects={first} reservedRects={[]} />,
    );
    const before = container.querySelector('[data-route]').getAttribute('d');
    rerender(
      <ChartMarks stageSize={stageSize} placedRects={[print('a', 100, 300), first[1]]} reservedRects={[]} />,
    );
    expect(container.querySelector('[data-route]').getAttribute('d')).not.toBe(before);
  });

  it('draws the scale in nautical miles under the title block', () => {
    const intro = { id: 'intro', left: 16, top: 16, width: 400, height: 130 };
    const { container } = render(
      <ChartMarks stageSize={stageSize} placedRects={[]} reservedRects={[intro]} perMile={10} />,
    );
    const bar = container.querySelector('[data-scale-bar]');
    expect(bar.getAttribute('transform')).toBe('translate(20 162)');
    expect(bar.querySelectorAll('rect')).toHaveLength(5);
    expect(bar.textContent).toContain('10 miglia');
  });

  it('draws no scale without the title block or a usable length', () => {
    const intro = { id: 'intro', left: 16, top: 16, width: 400, height: 130 };
    const none = render(
      <ChartMarks stageSize={stageSize} placedRects={[]} reservedRects={[]} perMile={10} />,
    );
    expect(none.container.querySelector('[data-scale-bar]')).toBeNull();
    cleanup();
    const tiny = render(
      <ChartMarks stageSize={stageSize} placedRects={[]} reservedRects={[intro]} perMile={0} />,
    );
    expect(tiny.container.querySelector('[data-scale-bar]')).toBeNull();
  });

  it('stays out of assistive tech and draws nothing on an empty stage', () => {
    const { container, rerender } = render(
      <ChartMarks stageSize={stageSize} placedRects={[]} reservedRects={[]} />,
    );
    expect(container.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
    rerender(<ChartMarks stageSize={{ width: 0, height: 0 }} placedRects={[]} reservedRects={[]} />);
    expect(container.querySelector('svg')).toBeNull();
  });
});
