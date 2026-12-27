import { useEffect, useState } from 'react';
// The open sea of the islands (scripts/maps/build-open-sea.js), not the real Adriatic.
import atlasGeometryUrl from './generated/open-sea.json?url';
import { isAtlasGeometry } from './schema.js';

/**
 * The generated chart geometry. Rejects when it cannot be read or is not one.
 * @param {AbortSignal} [signal]
 * @returns {Promise<object>}
 */
export async function fetchAtlasGeometry(signal) {
  const response = await fetch(atlasGeometryUrl, { signal });
  if (!response.ok) throw new Error(`atlas geometry request failed (${response.status})`);
  const value = await response.json();
  if (!isAtlasGeometry(value)) throw new TypeError('atlas geometry has an invalid schema');
  return value;
}

/**
 * The chart geometry: the one supplied (tests, previews) or the generated file, fetched
 * and validated. An invalid or unreachable geometry sets `geometryError`.
 * @returns {{geometry: object|null, geometryError: boolean}}
 */
export function useAtlasGeometry(suppliedGeometry = null) {
  const [geometry, setGeometry] = useState(suppliedGeometry);
  const [geometryError, setGeometryError] = useState(false);
  useEffect(() => {
    if (suppliedGeometry) {
      if (isAtlasGeometry(suppliedGeometry)) {
        setGeometry(suppliedGeometry);
        setGeometryError(false);
      } else {
        setGeometry(null);
        setGeometryError(true);
      }
      return undefined;
    }
    if (typeof fetch !== 'function') return undefined;
    let active = true;
    const controller = new AbortController();
    fetchAtlasGeometry(controller.signal)
      .then(value => {
        if (active) {
          setGeometry(value);
          setGeometryError(false);
        }
      })
      .catch(error => {
        if (active && error?.name !== 'AbortError') setGeometryError(true);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [suppliedGeometry]);
  return { geometry, geometryError };
}
