import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The projects of the page, read when it opens and again on request. What the page arrived with
 * stays until something newer is in, also when the new reading fails.
 * @param {() => Promise<object>} load - loadSoftware (data/public.js).
 * @param {object | null} initial - What the photography page left for this one (passage/arrival.js).
 * @returns {{data: object | null, loading: boolean, retry: () => void}}
 */
export function useSoftware(load, initial) {
  const [state, setState] = useState({ data: initial, loading: true });
  const active = useRef(true);
  const loadRef = useRef(load);

  const read = useCallback(async () => {
    const data = await loadRef.current();
    if (!active.current) return;
    setState(({ data: previous }) => ({
      data: data.projects.ok || !previous?.projects.ok ? data : previous,
      loading: false,
    }));
  }, []);

  useEffect(() => {
    active.current = true;
    read();
    return () => {
      active.current = false;
    };
  }, [read]);

  const retry = useCallback(() => {
    setState(({ data }) => ({ data, loading: true }));
    read();
  }, [read]);
  return { ...state, retry };
}
