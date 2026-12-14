import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { FIRST_REVEAL_CAP_MS, useFirstReveal } from './useFirstReveal.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('waits up to 3 s: on a phone network the albums and fonts take longer than 1 s (Davide, 14/12/2026)', () => {
  expect(FIRST_REVEAL_CAP_MS).toBe(3000);
});

it('waits for the page to be ready, at most until the cap from the start of the navigation', () => {
  const { result } = renderHook(() => useFirstReveal(false, { now: () => 200 }));
  expect(result.current).toBe(false);
  act(() => vi.advanceTimersByTime(2799));
  expect(result.current).toBe(false);
  act(() => vi.advanceTimersByTime(1));
  expect(result.current).toBe(true);
});

it('shows the page at once when it is ready', () => {
  const { result } = renderHook(() => useFirstReveal(true, { now: () => 100 }));
  expect(result.current).toBe(true);
});

it('shows the page at once when the cap has already passed', () => {
  const { result } = renderHook(() => useFirstReveal(false, { now: () => 3500 }));
  expect(result.current).toBe(true);
});

it('never hides the page again once shown', () => {
  const { result, rerender } = renderHook(({ ready }) => useFirstReveal(ready, { now: () => 100 }), {
    initialProps: { ready: false },
  });
  rerender({ ready: true });
  expect(result.current).toBe(true);
  rerender({ ready: false });
  expect(result.current).toBe(true);
});
