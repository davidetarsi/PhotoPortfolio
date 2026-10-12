const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const statuses = new Set(['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED']);
const sent = new Set();
const inFlight = new Set();
const uncertain = new Set();
const exact = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

/** Disabled by default. The only enabled adapter supported here is an injected fake for local tests. */
export async function deliverNotification({ event, policy, sendImpl } = {}) {
  if (!policy || policy.enabled !== true || policy.adapter !== 'fake') return { status: 'DISABLED', attempts: 0, runStatus: event?.status ?? null };
  if (!exact(policy, ['schemaVersion', 'enabled', 'adapter', 'maxAttempts', 'timeoutMs']) || policy.schemaVersion !== 1 || ![1, 2, 3].includes(policy.maxAttempts)
    || !Number.isSafeInteger(policy.timeoutMs) || policy.timeoutMs < 1 || policy.timeoutMs > 5_000
    || typeof sendImpl !== 'function') return { status: 'DISABLED', attempts: 0, runStatus: event?.status ?? null };
  if (!exact(event, ['schemaVersion', 'deliveryId', 'runId', 'sha', 'status', 'protectedPath']) || event.schemaVersion !== 1
    || typeof event.deliveryId !== 'string' || !UUID.test(event.deliveryId) || typeof event.runId !== 'string' || !UUID.test(event.runId)
    || typeof event.sha !== 'string' || !SHA.test(event.sha) || !statuses.has(event.status)
    || event.protectedPath !== `/var/lib/portfolio-qa/runs/${event.runId}/report.md`) {
    return { status: 'UNVERIFIED', attempts: 0, runStatus: event?.status ?? null };
  }
  if (uncertain.has(event.deliveryId)) return { status: 'UNVERIFIED', attempts: 0, runStatus: event.status };
  if (sent.has(event.deliveryId) || inFlight.has(event.deliveryId)) return { status: 'DUPLICATE', attempts: 0, runStatus: event.status };

  const payload = Object.freeze({ deliveryId: event.deliveryId, runId: event.runId, sha: event.sha, status: event.status, protectedPath: event.protectedPath });
  inFlight.add(event.deliveryId);
  try {
    for (let attempts = 1; attempts <= policy.maxAttempts; attempts += 1) {
      let timer;
      let didTimeout = false;
      try {
        const response = await Promise.race([
          Promise.resolve().then(() => sendImpl(payload)),
          new Promise((_, reject) => { timer = setTimeout(() => { didTimeout = true; reject(new Error('Fake adapter timeout')); }, policy.timeoutMs); }),
        ]);
        if (!exact(response, ['ok'])) {
          uncertain.add(event.deliveryId);
          return { status: 'UNVERIFIED', attempts, runStatus: event.status };
        }
        if (response.ok !== true) throw new Error('Fake adapter rejected delivery');
        sent.add(event.deliveryId);
        return { status: 'DELIVERED_MOCK', attempts, runStatus: event.status };
      } catch {
        if (didTimeout) {
          uncertain.add(event.deliveryId);
          return { status: 'UNVERIFIED', attempts, runStatus: event.status };
        }
        if (attempts === policy.maxAttempts) return { status: 'FAILED_MOCK', attempts, runStatus: event.status };
      } finally { clearTimeout(timer); }
    }
    return { status: 'FAILED_MOCK', attempts: policy.maxAttempts, runStatus: event.status };
  } finally {
    inFlight.delete(event.deliveryId);
  }
}
