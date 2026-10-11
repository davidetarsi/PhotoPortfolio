import { expect, test } from 'vitest';
import { isRegisteredWorkerOrigin, resolveRegisteredWorkerUrl } from './worker-origin.js';

test('accepts a loopback alias only for the registered protocol and port', () => {
  expect(isRegisteredWorkerOrigin('http://127.0.0.1:4321/about', 'http://localhost:4321')).toBe(true);
  expect(isRegisteredWorkerOrigin('http://127.0.0.1:4322/about', 'http://localhost:4321')).toBe(false);
  expect(isRegisteredWorkerOrigin('https://127.0.0.1:4321/about', 'http://localhost:4321')).toBe(false);
  expect(isRegisteredWorkerOrigin('http://example.invalid:4321/about', 'http://localhost:4321')).toBe(false);
});

test('rewrites only a CSP-upgraded HTTPS loopback request on the exact harness port', () => {
  expect(resolveRegisteredWorkerUrl('https://127.0.0.1:4321/assets/app.js', 'http://localhost:4321'))
    .toBe('http://localhost:4321/assets/app.js');
  expect(resolveRegisteredWorkerUrl('https://127.0.0.1:4322/assets/app.js', 'http://localhost:4321')).toBeNull();
  expect(resolveRegisteredWorkerUrl('https://example.invalid:4321/assets/app.js', 'http://localhost:4321')).toBeNull();
  expect(resolveRegisteredWorkerUrl('http://example.invalid:4321/assets/app.js', 'http://localhost:4321')).toBeNull();
});
