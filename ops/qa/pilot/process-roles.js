const PROCESS_TYPES = new Set(['browser', 'renderer', 'GPU', 'utility', 'zygote']);
const INVALID_PROCESS_INFO = 'INVALID_PROCESS_INFO';
const CDP_TIMEOUT = 'CDP_TIMEOUT';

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
