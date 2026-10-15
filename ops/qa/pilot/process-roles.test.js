import { afterEach, expect, test, vi } from 'vitest';
import { collectProcessRoles, normalizeProcessInfo } from './process-roles.js';

test('keeps only process identity and a bounded role enum', () => {
  expect(normalizeProcessInfo({ processInfo: [
    { id: 20, type: 'browser', cpuTime: 1, extra: 'must-not-persist' },
    { id: 30, type: 'renderer', cpuTime: 2 },
    { id: 40, type: 'unexpected-role-with-private-text' },
  ] })).toEqual([
    { pid: 20, type: 'browser' },
    { pid: 30, type: 'renderer' },
    { pid: 40, type: 'unknown' },
  ]);
});

const validProcesses = [
  { id: 20, type: 'browser' },
  { id: 30, type: 'renderer' },
];
const clock = () => '2026-10-15T12:00:00.000Z';
function makeBrowser({ create, send, detach } = {}) {
  const calls = [];
  return {
    calls,
    newBrowserCDPSession: create ?? (() => Promise.resolve({
      send: (method) => { calls.push(method); return send ? send(method) : Promise.resolve({ processInfo: validProcesses }); },
      detach: () => detach ? detach() : Promise.resolve(),
    })),
  };
}
const collect = (browser, options = {}) => collectProcessRoles(browser, { nowImpl: clock, ...options });
afterEach(() => vi.useRealTimers());

test('collects once through browser level CDP and persists only pid and role', async () => {
  const browser = makeBrowser({ send: () => Promise.resolve({ processInfo: [
    ...validProcesses, { id: 50, type: 'GPU', secret: 'discard' },
  ] }) });
  await expect(collect(browser)).resolves.toEqual({
    schemaVersion: 1, source: 'cdp-system-info', status: 'OBSERVED',
    queryStartedAt: clock(), queryFinishedAt: clock(),
    processes: [{ pid: 20, type: 'browser' }, { pid: 30, type: 'renderer' }, { pid: 50, type: 'GPU' }], reason: null,
  });
  expect(browser.calls).toEqual(['SystemInfo.getProcessInfo']);
});

test.each([
  [null, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [] }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: Array.from({ length: 257 }, (_, i) => ({ id: i + 1, type: 'renderer' })) }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [{ id: 1, type: 'renderer' }, { id: 1, type: 'browser' }] }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [{ id: 1, type: 'renderer' }, { id: 1, type: 'renderer' }] }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [null] }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [[]] }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [{ id: 1 }] }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [{ id: 1, type: null }] }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [{ id: 1, type: '' }] }, 'INVALID_PROCESS_INFO'],
  [{ processInfo: [{ id: 1, type: 'x'.repeat(65) }] }, 'INVALID_PROCESS_INFO'],
  ...[0, -1, 1.5, '3', 2147483648, Number.MAX_SAFE_INTEGER + 1].map((id) => [{ processInfo: [{ id, type: 'renderer' }] }, 'INVALID_PROCESS_INFO']),
])('returns fixed invalid-payload reason', async (payload, reason) => {
  const result = await collect(makeBrowser({ send: () => Promise.resolve(payload) }));
  expect(result).toMatchObject({ status: 'UNVERIFIED', reason, processes: [] });
});

test.each([
  [[{ id: 2, type: 'renderer' }], 'MISSING_BROWSER', [{ pid: 2, type: 'renderer' }]],
  [[{ id: 1, type: 'browser' }, { id: 2, type: 'browser' }, { id: 3, type: 'renderer' }], 'MULTIPLE_BROWSERS', [{ pid: 1, type: 'browser' }, { pid: 2, type: 'browser' }, { pid: 3, type: 'renderer' }]],
  [[{ id: 1, type: 'browser' }], 'MISSING_RENDERER', [{ pid: 1, type: 'browser' }]],
  [[{ id: 1, type: 'browser' }, { id: 2, type: 'future-role' }], 'MISSING_RENDERER', [{ pid: 1, type: 'browser' }, { pid: 2, type: 'unknown' }]],
])('keeps valid reduced roles with reason %s', async (processInfo, reason, expectedProcesses) => {
  const result = await collect(makeBrowser({ send: () => Promise.resolve({ processInfo }) }));
  expect(result).toMatchObject({ status: 'UNVERIFIED', reason, processes: expectedProcesses });
});

test('accepts the maximum supported PID', () => {
  expect(normalizeProcessInfo({ processInfo: [{ id: 2147483647, type: 'renderer' }] }))
    .toEqual([{ pid: 2147483647, type: 'renderer' }]);
});

test('maps create and send failures to fixed unavailable reason and detaches', async () => {
  let detached = 0;
  const browser = makeBrowser({ create: () => Promise.resolve({ send: () => Promise.reject(new Error('secret protocol detail')), detach: () => { detached++; } }) });
  expect(await collect(browser)).toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_UNAVAILABLE', processes: [] });
  expect(detached).toBe(1);
  const failedCreate = makeBrowser({ create: () => Promise.reject(new Error('private')) });
  expect(await collect(failedCreate)).toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_UNAVAILABLE' });
});

test('times out a session creation that never settles', async () => {
  vi.useFakeTimers();
  const pending = collect(makeBrowser({ create: () => new Promise(() => {}) }), { timeoutMs: 20 });
  await vi.advanceTimersByTimeAsync(20);
  await expect(pending).resolves.toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_TIMEOUT' });
});

test('cleans up a late session and never accepts its late response', async () => {
  vi.useFakeTimers();
  let detached = 0;
  let sends = 0;
  let resolveCreation;
  const browser = makeBrowser({ create: () => new Promise((resolve) => { resolveCreation = resolve; }) });
  const pending = collect(browser, { timeoutMs: 10 });
  await vi.advanceTimersByTimeAsync(10);
  const result = await pending;
  expect(result).toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_TIMEOUT', processes: [] });
  resolveCreation({ send: () => { sends++; return Promise.resolve({ processInfo: validProcesses }); }, detach: () => { detached++; } });
  await vi.advanceTimersByTimeAsync(0);
  await Promise.resolve();
  expect(detached).toBe(1);
  expect(sends).toBe(0);
});

test('creation and send consume one shared deadline', async () => {
  vi.useFakeTimers();
  let detached = 0;
  let sends = 0;
  const browser = makeBrowser({
    create: () => new Promise((resolve) => setTimeout(() => resolve({
      send: () => { sends++; return new Promise((resolveSend) => setTimeout(() => resolveSend({ processInfo: validProcesses }), 600)); },
      detach: () => { detached++; },
    }), 600)),
  });
  const pending = collect(browser);
  await vi.advanceTimersByTimeAsync(1000);
  const result = await pending;
  expect(result).toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_TIMEOUT', processes: [] });
  expect(detached).toBe(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(result).toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_TIMEOUT', processes: [] });
  expect(detached).toBe(1);
  expect(sends).toBe(1);
});

test('does not start a query when creation reaches the deadline', async () => {
  vi.useFakeTimers();
  let sends = 0;
  const browser = makeBrowser({ create: () => new Promise((resolve) => setTimeout(() => resolve({
    send: () => { sends++; return Promise.reject(new Error('must not be invoked')); },
    detach: () => Promise.resolve(),
  }), 10)) });
  const pending = collect(browser, { timeoutMs: 10 });
  await vi.advanceTimersByTimeAsync(10);
  await expect(pending).resolves.toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_TIMEOUT' });
  expect(sends).toBe(0);
});

test('handles a creation rejection that arrives after the timeout', async () => {
  vi.useFakeTimers();
  let unhandledRejections = 0;
  const onUnhandled = () => { unhandledRejections++; };
  process.on('unhandledRejection', onUnhandled);
  try {
    const pending = collect(makeBrowser({ create: () => new Promise((_, reject) => setTimeout(() => reject(new Error('late private detail')), 30)) }), { timeoutMs: 10 });
    await vi.advanceTimersByTimeAsync(10);
    await expect(pending).resolves.toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(20);
    await Promise.resolve();
    expect(unhandledRejections).toBe(0);
  } finally {
    process.removeListener('unhandledRejection', onUnhandled);
  }
});

test('bounds a hanging detach after a valid response', async () => {
  vi.useFakeTimers();
  const pending = collect(makeBrowser({ detach: () => new Promise(() => {}) }));
  await vi.advanceTimersByTimeAsync(250);
  await expect(pending).resolves.toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_CLEANUP_FAILED', processes: [] });
});

test('reports cleanup failure without protocol details', async () => {
  const browser = makeBrowser({ detach: () => Promise.reject(new Error('private detach detail')) });
  expect(await collect(browser)).toMatchObject({ status: 'UNVERIFIED', reason: 'CDP_CLEANUP_FAILED', processes: [] });
});
