import { expect, test } from 'vitest';
import { isRegisteredWorkerOrigin } from './worker-origin.js';

test('accepts a loopback alias only for the registered protocol and port', () => {
  expect(isRegisteredWorkerOrigin('http://127.0.0.1:4321/about', 'http://localhost:4321')).toBe(true);
  expect(isRegisteredWorkerOrigin('http://127.0.0.1:4322/about', 'http://localhost:4321')).toBe(false);
  expect(isRegisteredWorkerOrigin('https://127.0.0.1:4321/about', 'http://localhost:4321')).toBe(false);
  expect(isRegisteredWorkerOrigin('http://example.invalid:4321/about', 'http://localhost:4321')).toBe(false);
});
