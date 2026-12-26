import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { Unroll, UNROLL_MS } from './Unroll.jsx';
import geometry from '../../../photography/geo/generated/open-sea.json';

const data = { site: { name: 'Davide Tarsi', bio: 'Fotografo' }, geometry };
const sheet = () => document.querySelector('.unroll__sheet');
const end = element => act(() => void element.dispatchEvent(new Event('animationend', { bubbles: true })));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the chart that unrolls over the board', () => {
  it('is the chart of the photography page, bare and out of reach', () => {
    render(<Unroll data={data} width={390} going={false} onArrive={() => {}} />);
    const chart = document.querySelector('.unroll .photo-atlas');
    expect(chart.dataset.personalTheme).toBe('photography');
    expect(chart.querySelector('[data-atlas-stage]')).not.toBeNull();
    expect(chart.querySelectorAll('.photo-atlas__print-link')).toHaveLength(0);
    expect(document.querySelector('.unroll').hasAttribute('inert')).toBe(true);
    expect(document.querySelector('.unroll').style.width).toBe('390px');
  });

  it('changes page when the whole chart is down, not when something inside it ends', () => {
    const onArrive = vi.fn();
    render(<Unroll data={data} going onArrive={onArrive} />);
    end(document.querySelector('.unroll__window'));
    expect(onArrive).not.toHaveBeenCalled();
    end(sheet());
    expect(onArrive).toHaveBeenCalledOnce();
  });

  it('waits out of sight until it is time to go', () => {
    const onArrive = vi.fn();
    render(<Unroll data={data} going={false} onArrive={onArrive} />);
    act(() => vi.advanceTimersByTime(20_000));
    expect(document.querySelector('.unroll').hasAttribute('data-rolling')).toBe(false);
    expect(onArrive).not.toHaveBeenCalled();
  });

  it('changes page anyway when the animation never ends', () => {
    const onArrive = vi.fn();
    render(<Unroll data={data} going onArrive={onArrive} />);
    act(() => vi.advanceTimersByTime(UNROLL_MS));
    expect(onArrive).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(3000));
    expect(onArrive).toHaveBeenCalledOnce();
  });
});
