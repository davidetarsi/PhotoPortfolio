import { afterEach, expect, test, vi } from 'vitest';
import { collectProcessRoles, correlateProcessRoles, normalizeProcessInfo, parseKernelProcessIdentity } from './process-roles.js';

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

function statText(pid, startTimeTicks = '987654') {
  return `${pid} (worker ) with (parentheses)) ${['S', ...Array(18).fill('0'), startTimeTicks].join(' ')}`;
}

test('parses stable kernel identity without retaining comm or raw proc data', () => {
  expect(parseKernelProcessIdentity({ pid:20, status:'Name:\tprivate-name\nNSpid:\t20 4\nUid:\t1000 1000 1000 1000\n', statText:statText(20) }))
    .toEqual({ startTimeTicks:'987654', nsPids:[20,4] });
});

test.each([
  [10, '10 (odd name (x)) S 0 0', 'NSpid:\t10\n'],
  [10, statText(11), 'NSpid:\t10\n'],
  [10, statText(10, '0'), 'NSpid:\t10\n'],
  [10, statText(10, '1x'), 'NSpid:\t10\n'],
  [10, statText(10), 'NSpid:\t\n'],
  [10, statText(10), 'NSpid:\t10 nope\n'],
  [10, statText(10), 'NSpid:\t11 3\n'],
])('rejects malformed or mismatched kernel identity', (pid, stat, status) => {
  expect(() => parseKernelProcessIdentity({ pid, statText:stat, status })).toThrow('INVALID_KERNEL_IDENTITY');
});

const roleWindow = { schemaVersion:1, source:'cdp-system-info', status:'OBSERVED', queryStartedAt:'2026-10-15T10:00:00.100Z',
  queryFinishedAt:'2026-10-15T10:00:00.200Z', runId:'00000000-0000-4000-8000-000000000001', sha:'a'.repeat(40), unitInvocationId:'d'.repeat(32),
  processes:[{pid:20,type:'browser'},{pid:30,type:'renderer'}], reason:null };
function observation(pid, at, type, { startTimeTicks='987654', netNs='net:[2]', userNs='user:[1]', uid='1000 1000 1000 1000' } = {}) {
  return { at, pid, type, profile:'container_t', uid, seccomp:2, noNewPrivs:1, userNs, netNs, uidMap:'0 100000 65536',
    invocationId:'d'.repeat(32), executableKind:pid === 10 ? 'node' : 'chromium', startTimeTicks, nsPids:[pid], ...(pid === 10 ? {mainPidDiagnostic:true} : {}) };
}
const validCorrelation = () => ({
  canary:{ runId:roleWindow.runId, sha:roleWindow.sha, unitInvocationId:roleWindow.unitInvocationId,
    startedAt:'2026-10-15T10:00:00.000Z', finishedAt:'2026-10-15T10:00:08.000Z', processRoles:roleWindow },
  observations:[
    observation(10,'2026-10-15T10:00:00.050Z','node',{netNs:'net:[2]'}),
    observation(20,'2026-10-15T10:00:00.050Z','unknown'),
    observation(30,'2026-10-15T10:00:00.050Z','unknown',{netNs:'net:[3]',userNs:'user:[2]',uid:'0 0 0 0'}),
    observation(10,'2026-10-15T10:00:00.250Z','node',{netNs:'net:[2]'}),
    observation(20,'2026-10-15T10:00:00.250Z','unknown'),
    observation(30,'2026-10-15T10:00:00.250Z','unknown',{netNs:'net:[3]',userNs:'user:[2]',uid:'0 0 0 0'}),
  ], hostNet:'net:[1]',
});

test('correlates CDP roles only to stable cgroup PID samples in matching namespaces', () => {
  expect(correlateProcessRoles(validCorrelation())).toEqual({ status:'CANDIDATES', nodePid:10, browserPid:20, rendererPids:[30] });
});

test.each([
  ['PID outside cgroup dataset', input => { input.canary.processRoles.processes[0].pid = 99; }, 'NAMESPACE_PID_MISMATCH'],
  ['internal PID instead of host PID', input => { input.canary.processRoles.processes[0].pid = 4; }, 'NAMESPACE_PID_MISMATCH'],
  ['recycled PID', input => { input.observations.find(x => x.pid === 20 && x.at.endsWith('00.250Z')).startTimeTicks = '123'; }, 'PID_REUSED'],
  ['old sample lacks stable kernel identity', input => { delete input.observations[1].startTimeTicks; delete input.observations[1].nsPids; }, 'MISSING_KERNEL_IDENTITY'],
  ['snapshot belongs to another run', input => { input.canary.processRoles.runId = '00000000-0000-4000-8000-000000000002'; }, 'IDENTITY_MISMATCH'],
  ['snapshot belongs to another source revision', input => { input.canary.processRoles.sha = 'b'.repeat(40); }, 'IDENTITY_MISMATCH'],
  ['snapshot belongs to another invocation', input => { input.canary.processRoles.unitInvocationId = 'e'.repeat(32); }, 'IDENTITY_MISMATCH'],
  ['snapshot runs after canary window', input => { input.canary.processRoles.queryStartedAt = '2026-10-15T10:00:09.000Z'; }, 'INVALID_TIME_WINDOW'],
  ['query timestamps are inverted', input => { input.canary.processRoles.queryStartedAt = '2026-10-15T10:00:00.190Z'; input.canary.processRoles.queryFinishedAt = '2026-10-15T10:00:00.180Z'; }, 'INVALID_TIME_WINDOW'],
  ['query timestamp is not canonical', input => { input.canary.processRoles.queryFinishedAt = '2026-10-15T10:00:00Z'; }, 'INVALID_TIME_WINDOW'],
  ['query starts after first sample', input => { input.observations = input.observations.filter(x => !x.at.endsWith('00.050Z')); }, 'MISSING_KERNEL_IDENTITY'],
  ['query finishes before final sample', input => { input.observations = input.observations.filter(x => !x.at.endsWith('00.250Z')); }, 'MISSING_KERNEL_IDENTITY'],
  ['renderer observations are absent from cgroup dataset', input => { input.observations = input.observations.filter(x => x.pid !== 30); }, 'NAMESPACE_PID_MISMATCH'],
  ['CDP role snapshot has no renderer', input => { input.canary.processRoles.processes = input.canary.processRoles.processes.filter(x => x.type !== 'renderer'); }, 'MISSING_RENDERER'],
  ['CDP role snapshot has no browser', input => { input.canary.processRoles.processes = input.canary.processRoles.processes.filter(x => x.type !== 'browser'); }, 'MISSING_BROWSER'],
  ['node MainPID is missing', input => { input.observations = input.observations.filter(x => x.pid !== 10); }, 'MISSING_NODE'],
  ['duplicate browser roles are rejected', input => { input.canary.processRoles.processes.push({pid:21,type:'browser'}); }, 'INVALID_ROLE_SNAPSHOT'],
  ['unknown role enum is rejected', input => { input.canary.processRoles.processes[0].type = 'renderer-from-argv'; }, 'INVALID_ROLE_SNAPSHOT'],
  ['namespace identity changing across samples is rejected', input => { input.observations.find(x => x.pid === 20 && x.at.endsWith('00.250Z')).userNs = 'user:[9]'; }, 'MISSING_KERNEL_IDENTITY'],
  ['node is missing profile and namespace metadata', input => { for (const sample of input.observations.filter(x => x.pid === 10)) { delete sample.profile; delete sample.userNs; delete sample.netNs; } }, 'MISSING_KERNEL_IDENTITY'],
  ['zero start time is invalid for all observed processes', input => { for (const sample of input.observations) sample.startTimeTicks = '0'; }, 'MISSING_KERNEL_IDENTITY'],
  ['invalid nested PID values are rejected for all observed processes', input => { for (const sample of input.observations) sample.nsPids = [sample.pid, 0, 'invalid']; }, 'MISSING_KERNEL_IDENTITY'],
  ['Node PID cannot change identity in an intermediate unknown sample', input => { input.observations.splice(2, 0, observation(10,'2026-10-15T10:00:00.150Z','unknown',{startTimeTicks:'123456',netNs:'net:[2]'})); input.observations.at(2).executableKind = 'other'; }, 'PID_REUSED'],
  ['Node PID cannot lose MainPID nonroot diagnostic in an intermediate sample', input => { const sample = observation(10,'2026-10-15T10:00:00.150Z','unknown',{uid:'0 0 0 0'}); sample.executableKind = 'node'; input.observations.splice(2,0,sample); }, 'MISSING_NODE'],
  ['Node start time must be a positive decimal string', input => { for (const sample of input.observations.filter(x => x.pid === 10)) sample.startTimeTicks = 987654; }, 'MISSING_KERNEL_IDENTITY'],
  ['Node UID fields must be finite safe integers', input => { for (const sample of input.observations.filter(x => x.pid === 10)) sample.uid = '9007199254740992 9007199254740992 9007199254740992 9007199254740992'; }, 'MISSING_KERNEL_IDENTITY'],
])('fails closed for %s', (_name, mutate, reason) => {
  const input = structuredClone(validCorrelation()); mutate(input);
  expect(correlateProcessRoles(input)).toEqual({status:'UNVERIFIED',reason});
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
