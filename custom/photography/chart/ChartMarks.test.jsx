import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ChartMarks } from './ChartMarks.jsx';

afterEach(cleanup);

const stageSize = { width: 1200, height: 800 };
const print = (slug, left, top) => ({ slug, left, top, width: 150, height: 200 });
// The menu button: the rose (viewBox 100 × 108) on its left, as tall as the button.
const compass = { id: 'compass', left: 1080, top: 680, width: 200, height: 108 };

describe('ChartMarks', () => {
  it('chains five albums from island to island, with no number or circle at the stops', () => {
    const rects = ['a', 'b', 'c', 'd', 'e'].map((slug, i) => print(slug, 100 + i * 200, 100));
    const { container } = render(
      <ChartMarks stageSize={stageSize} placedRects={rects} reservedRects={[compass]} />,
    );
    expect(container.querySelector('[data-route]').getAttribute('d').match(/C/g)).toHaveLength(4);
    expect(container.querySelectorAll('[data-route-circle]')).toHaveLength(0);
    expect(container.querySelectorAll('.photo-atlas__route text')).toHaveLength(0);
  });

  it('draws the same five islands under the route whatever the albums (Davide, 15/12/2026)', () => {
    const islandsOf = rects =>
      render(
        <ChartMarks stageSize={stageSize} placedRects={rects} reservedRects={[]} />,
      ).container.querySelector('.photo-atlas__islands').outerHTML;
    const one = islandsOf([print('a', 165, 404)]);
    cleanup();
    const five = islandsOf(['a', 'b', 'c', 'd', 'e'].map((slug, i) => print(slug, 100 + i * 200, 100)));
    cleanup();
    const none = islandsOf([]);
    expect(five).toBe(one);
    expect(none).toBe(one);
    const { container } = render(
      <ChartMarks
        stageSize={stageSize}
        placedRects={[print('a', 1, 1), print('b', 9, 9)]}
        reservedRects={[]}
      />,
    );
    const islandsEls = [...container.querySelectorAll('[data-island]')];
    expect(islandsEls).toHaveLength(5);
    const route = container.querySelector('[data-route]');
    expect(islandsEls[0].compareDocumentPosition(route) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('draws the route only up to the last album, along the legs of the whole route', () => {
    const routeOf = count =>
      render(
        <ChartMarks
          stageSize={stageSize}
          placedRects={['a', 'b', 'c', 'd', 'e']
            .slice(0, count)
            .map((slug, i) => print(slug, 100 + i * 200, 100))}
          reservedRects={[]}
        />,
      )
        .container.querySelector('[data-route]')
        .getAttribute('d');
    const three = routeOf(3);
    cleanup();
    const five = routeOf(5);
    expect(three.match(/C/g)).toHaveLength(2);
    expect(five.startsWith(three)).toBe(true);
  });

  it('keeps the islands off the title block', () => {
    const intro = { id: 'intro', left: 0, top: 0, width: stageSize.width, height: stageSize.height * 0.5 };
    const { container } = render(
      <ChartMarks stageSize={stageSize} placedRects={[]} reservedRects={[intro]} />,
    );
    const numbers = [...container.querySelectorAll('[data-island]')].map(el => el.dataset.island);
    expect(numbers).not.toContain('2');
    expect(numbers).not.toContain('4');
  });

  it('gives the route a pencil to be drawn with', () => {
    const rects = ['a', 'b', 'c'].map((slug, i) => print(slug, 100 + i * 300, 100));
    const { container } = render(<ChartMarks stageSize={stageSize} placedRects={rects} reservedRects={[]} />);
    const route = container.querySelector('[data-route]');
    const maskId = route.getAttribute('mask').match(/^url\(#(.+)\)$/)[1];
    const pen = container.querySelector(`mask[id="${maskId}"] [data-route-pen]`);
    expect(pen.getAttribute('d')).toBe(route.getAttribute('d'));
    expect(pen.getAttribute('pathLength')).toBe('1');
  });

  it('draws no line and no mark for one album', () => {
    const { container } = render(
      <ChartMarks stageSize={stageSize} placedRects={[print('a', 300, 200)]} reservedRects={[]} />,
    );
    expect(container.querySelector('[data-route]')).toBeNull();
    expect(container.querySelectorAll('.photo-atlas__route text')).toHaveLength(0);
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

  it('keeps the route where it is when a print moves off its spot', () => {
    const first = [print('a', 100, 100), print('b', 500, 100)];
    const { container, rerender } = render(
      <ChartMarks stageSize={stageSize} placedRects={first} reservedRects={[]} />,
    );
    const before = container.querySelector('[data-route]').getAttribute('d');
    rerender(
      <ChartMarks stageSize={stageSize} placedRects={[print('a', 100, 300), first[1]]} reservedRects={[]} />,
    );
    expect(container.querySelector('[data-route]').getAttribute('d')).toBe(before);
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
