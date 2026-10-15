const PROCESS_TYPES = new Set(['browser', 'renderer', 'GPU', 'utility', 'zygote']);
const INVALID_PROCESS_INFO = 'INVALID_PROCESS_INFO';
const CDP_TIMEOUT = 'CDP_TIMEOUT';
const KERNEL_IDENTITY_ERROR = 'INVALID_KERNEL_IDENTITY';
const PROCESS_ROLE_TYPES = new Set(['browser', 'renderer', 'GPU', 'utility', 'zygote', 'unknown']);

export function parseKernelProcessIdentity({ pid, status, statText } = {}) {
  const invalid = () => { throw Object.assign(new Error(KERNEL_IDENTITY_ERROR), { code:KERNEL_IDENTITY_ERROR }); };
  if (!Number.isSafeInteger(pid) || pid < 1 || typeof status !== 'string' || typeof statText !== 'string') invalid();
  const match = /^(\d+)\s+\((.*)\)\s+([\s\S]+)$/.exec(statText);
  if (!match || Number(match[1]) !== pid) invalid();
  const fields = match[3].trim().split(/\s+/);
  const startTimeTicks = fields[19];
  if (!/^\d+$/.test(startTimeTicks ?? '') || /^0+$/.test(startTimeTicks)) invalid();
  const nspidLines = status.match(/^NSpid:\s*(.*)$/gm);
  if (!nspidLines || nspidLines.length !== 1) invalid();
  const values = nspidLines[0].slice(nspidLines[0].indexOf(':') + 1).trim().split(/\s+/);
  const nsPids = values.map(value => /^\d+$/.test(value) ? Number(value) : NaN);
  if (!nsPids.length || nsPids.some(value => !Number.isSafeInteger(value) || value < 1 || value > 2147483647) || nsPids[0] !== pid) invalid();
  return { startTimeTicks, nsPids };
}

const identityResult = reason => ({ status:'UNVERIFIED', reason });
const canonicalTime = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const validPid = value => Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
function validKernelSample(sample) {
  if (!sample || !validPid(sample.pid) || typeof sample.startTimeTicks !== 'string' || !/^[1-9]\d*$/.test(sample.startTimeTicks)
    || !Array.isArray(sample.nsPids) || !sample.nsPids.length || sample.nsPids.some(pid => !validPid(pid)) || sample.nsPids[0] !== sample.pid
    || typeof sample.uid !== 'string' || !/^\d+(?:\s+\d+){3}$/.test(sample.uid)
    || sample.uid.split(/\s+/).some(uid => !Number.isSafeInteger(Number(uid)))
    || typeof sample.profile !== 'string' || !sample.profile
    || !['node','chromium','other','unavailable'].includes(sample.executableKind)
    || typeof sample.userNs !== 'string' || !sample.userNs || typeof sample.netNs !== 'string' || !sample.netNs) return false;
  return true;
}

export function correlateProcessRoles({ canary, observations, hostNet } = {}) {
  const roles = canary?.processRoles;
  if (!canary || !roles || roles.schemaVersion !== 1 || roles.source !== 'cdp-system-info' || roles.status !== 'OBSERVED'
    || !Array.isArray(roles.processes) || roles.processes.length < 1 || roles.processes.length > 256
    || !roles.processes.every(item => item && validPid(item.pid) && PROCESS_ROLE_TYPES.has(item.type))
    || new Set(roles.processes.map(item => item.pid)).size !== roles.processes.length
    || roles.reason !== null) return identityResult('INVALID_ROLE_SNAPSHOT');
  const browserRoles = roles.processes.filter(item => item.type === 'browser');
  const rendererRoles = roles.processes.filter(item => item.type === 'renderer');
  if (browserRoles.length > 1) return identityResult('INVALID_ROLE_SNAPSHOT');
  if (!browserRoles.length) return identityResult('MISSING_BROWSER');
  if (!rendererRoles.length) return identityResult('MISSING_RENDERER');
  if (roles.runId !== canary.runId || roles.sha !== canary.sha || roles.unitInvocationId !== canary.unitInvocationId
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roles.runId ?? '') || !/^[0-9a-f]{40}$/.test(roles.sha ?? '')
    || !/^[0-9a-f]{32}$/i.test(roles.unitInvocationId ?? '')) return identityResult('IDENTITY_MISMATCH');
  const { startedAt, finishedAt } = canary;
  if (![startedAt, finishedAt, roles.queryStartedAt, roles.queryFinishedAt].every(canonicalTime)
    || Date.parse(startedAt) > Date.parse(finishedAt) || Date.parse(roles.queryStartedAt) > Date.parse(roles.queryFinishedAt)
    || Date.parse(roles.queryStartedAt) < Date.parse(startedAt) || Date.parse(roles.queryFinishedAt) > Date.parse(finishedAt)) return identityResult('INVALID_TIME_WINDOW');
  if (!Array.isArray(observations) || typeof hostNet !== 'string' || !hostNet) return identityResult('MISSING_KERNEL_IDENTITY');
  const inWindow = observations.filter(sample => sample?.invocationId === canary.unitInvocationId
    && canonicalTime(sample.at) && Date.parse(sample.at) >= Date.parse(startedAt) && Date.parse(sample.at) <= Date.parse(finishedAt));
  const allRoles = [...browserRoles, ...rendererRoles];
  for (const role of allRoles) {
    const samples = inWindow.filter(sample => sample.pid === role.pid);
    if (!samples.length) return identityResult('NAMESPACE_PID_MISMATCH');
    if (samples.some(sample => !validKernelSample(sample))) return identityResult('MISSING_KERNEL_IDENTITY');
    if (new Set(samples.map(sample => sample.startTimeTicks)).size !== 1) return identityResult('PID_REUSED');
    const stable = key => new Set(samples.map(sample => JSON.stringify(sample[key]))).size === 1;
    if (!['uid','profile','executableKind','userNs','netNs','nsPids'].every(stable)) return identityResult('MISSING_KERNEL_IDENTITY');
    const before = samples.some(sample => Date.parse(sample.at) <= Date.parse(roles.queryStartedAt));
    const after = samples.some(sample => Date.parse(sample.at) >= Date.parse(roles.queryFinishedAt));
    if (!before || !after) return identityResult('MISSING_KERNEL_IDENTITY');
    if (samples[0].executableKind !== 'chromium') return identityResult('MISSING_KERNEL_IDENTITY');
  }
  const reportedNodeSamples = inWindow.filter(sample => sample?.type === 'node');
  if (reportedNodeSamples.some(sample => sample.executableKind !== 'node' || sample.mainPidDiagnostic !== true)) return identityResult('MISSING_NODE');
  const nodeSamples = reportedNodeSamples;
  const nodePids = [...new Set(nodeSamples.map(sample => sample.pid))];
  if (nodePids.length !== 1) return identityResult('MISSING_NODE');
  const node = inWindow.filter(sample => sample.pid === nodePids[0]);
  if (node.some(sample => !validKernelSample(sample))) return identityResult('MISSING_KERNEL_IDENTITY');
  if (new Set(node.map(sample => sample.startTimeTicks)).size !== 1) return identityResult('PID_REUSED');
  if (node.some(sample => sample.type !== 'node' || sample.executableKind !== 'node' || sample.mainPidDiagnostic !== true)) return identityResult('MISSING_NODE');
  if (node.some(sample => sample.uid.split(/\s+/).some(uid => Number(uid) < 1))) return identityResult('MISSING_KERNEL_IDENTITY');
  if (!['uid','profile','executableKind','userNs','netNs','nsPids'].every(key => new Set(node.map(sample => JSON.stringify(sample[key]))).size === 1)) return identityResult('MISSING_KERNEL_IDENTITY');
  if (!node.some(sample => Date.parse(sample.at) <= Date.parse(roles.queryStartedAt))
    || !node.some(sample => Date.parse(sample.at) >= Date.parse(roles.queryFinishedAt))) return identityResult('MISSING_KERNEL_IDENTITY');
  return { status:'CANDIDATES', nodePid:nodePids[0], browserPid:browserRoles[0].pid, rendererPids:rendererRoles.map(item => item.pid).sort((a,b) => a-b) };
}

export function normalizeProcessInfo(raw) {
  const entries = raw?.processInfo;
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 256) {
    throw new Error(INVALID_PROCESS_INFO);
  }

  const seen = new Set();
  return entries.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)
      || !Number.isSafeInteger(entry.id) || entry.id < 1 || entry.id > 2147483647
      || seen.has(entry.id) || typeof entry.type !== 'string'
      || entry.type.length < 1 || entry.type.length > 64) {
      throw new Error(INVALID_PROCESS_INFO);
    }
    seen.add(entry.id);
    return { pid: entry.id, type: PROCESS_TYPES.has(entry.type) ? entry.type : 'unknown' };
  });
}

function result(status, queryStartedAt, queryFinishedAt, processes = [], reason = null) {
  return { schemaVersion: 1, source: 'cdp-system-info', status, queryStartedAt, queryFinishedAt, processes, reason };
}

function boundedDetach(session) {
  if (!session) return Promise.resolve(true);
  let timer;
  return Promise.race([
    Promise.resolve().then(() => session.detach()).then(() => true, () => false),
    new Promise((resolve) => { timer = setTimeout(() => resolve(false), 250); }),
  ]).finally(() => clearTimeout(timer));
}

export async function collectProcessRoles(browser, { nowImpl = () => new Date().toISOString(), timeoutMs = 1000 } = {}) {
  const queryStartedAt = nowImpl();
  const boundedTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, 1000) : 1000;
  const deadline = performance.now() + boundedTimeoutMs;
  let session;
  let processes = [];
  let reason = null;
  let timedOut = false;
  let cleanupFailed = false;

  const withinRemainingDeadline = (operation) => {
    const remaining = deadline - performance.now();
    if (remaining <= 0) {
      timedOut = true;
      return Promise.reject(new Error(CDP_TIMEOUT));
    }
    let timer;
    return Promise.race([
      Promise.resolve().then(operation),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          reject(new Error(CDP_TIMEOUT));
        }, remaining);
      }),
    ]).finally(() => clearTimeout(timer));
  };

  try {
    let creationAttempt;
    const creation = withinRemainingDeadline(() => {
      creationAttempt = Promise.resolve().then(() => browser.newBrowserCDPSession());
      return creationAttempt;
    });
    try {
      session = await creation;
    } catch (error) {
      if (timedOut) {
        creationAttempt?.then((lateSession) => boundedDetach(lateSession), () => undefined);
        reason = CDP_TIMEOUT;
      } else {
        reason = 'CDP_UNAVAILABLE';
      }
      return result('UNVERIFIED', queryStartedAt, nowImpl(), [], reason);
    }

    let raw;
    try {
      raw = await withinRemainingDeadline(() => session.send('SystemInfo.getProcessInfo'));
    } catch {
      reason = timedOut ? CDP_TIMEOUT : 'CDP_UNAVAILABLE';
    }

    if (reason === null) {
      try {
        processes = normalizeProcessInfo(raw);
      } catch {
        reason = INVALID_PROCESS_INFO;
      }
    }
  } catch {
    reason = 'CDP_UNAVAILABLE';
  }

  if (session && !(await boundedDetach(session))) {
    cleanupFailed = true;
  }
  const queryFinishedAt = nowImpl();
  if (cleanupFailed && reason !== CDP_TIMEOUT) return result('UNVERIFIED', queryStartedAt, queryFinishedAt, [], 'CDP_CLEANUP_FAILED');
  if (reason !== null) return result('UNVERIFIED', queryStartedAt, queryFinishedAt, [], reason);

  const browserCount = processes.filter(({ type }) => type === 'browser').length;
  if (browserCount > 1) reason = 'MULTIPLE_BROWSERS';
  else if (browserCount === 0) reason = 'MISSING_BROWSER';
  else if (!processes.some(({ type }) => type === 'renderer')) reason = 'MISSING_RENDERER';
  return reason === null
    ? result('OBSERVED', queryStartedAt, queryFinishedAt, processes)
    : result('UNVERIFIED', queryStartedAt, queryFinishedAt, processes, reason);
}
