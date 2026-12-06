export const REMOTE_BUDGET_BYTES = 1_000_000_000;
export const BUDGET_MAX_AGE_MS = 15 * 60 * 1000;

const keys = ['schemaVersion', 'source', 'measuredAt', 'currentBytes', 'estimatedUploadBytes', 'overheadBytes', 'budgetBytes'];
function timestamp(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    && Number.isFinite(Date.parse(value));
}

/** Conservative local calculation. It does not query or attest Cloudflare account usage. */
export function evaluateRemoteBudget({ evidence, now = new Date() } = {}) {
  const reasons = [];
  const validClock = now instanceof Date && Number.isFinite(now.getTime());
  if (!validClock) reasons.push('BUDGET_CLOCK_INVALID');
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)
    || Object.keys(evidence).length !== keys.length || keys.some(key => !Object.hasOwn(evidence, key))) {
    reasons.push('BUDGET_EVIDENCE_MALFORMED');
  }
  if (evidence && (evidence.schemaVersion !== 1 || evidence.source !== 'account-usage-review'
    || evidence.budgetBytes !== REMOTE_BUDGET_BYTES || !timestamp(evidence.measuredAt))) {
    reasons.push('BUDGET_EVIDENCE_UNTRUSTED');
  }
  const counts = evidence && ['currentBytes', 'estimatedUploadBytes', 'overheadBytes'].map(key => evidence[key]);
  if (!counts || counts.some(value => !Number.isSafeInteger(value) || value < 0)) reasons.push('BUDGET_COUNTS_INVALID');
  let projectedBytes = null;
  if (counts && counts.every(value => Number.isSafeInteger(value) && value >= 0)) {
    projectedBytes = counts.reduce((total, value) => total + value, 0);
    if (!Number.isSafeInteger(projectedBytes)) {
      projectedBytes = null;
      reasons.push('BUDGET_COUNTS_INVALID');
    }
  }
  const ageMs = validClock && timestamp(evidence?.measuredAt)
    ? now.getTime() - Date.parse(evidence.measuredAt) : Number.POSITIVE_INFINITY;
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > BUDGET_MAX_AGE_MS) reasons.push('BUDGET_MEASUREMENT_STALE');
  if (projectedBytes !== null && projectedBytes > REMOTE_BUDGET_BYTES) reasons.push('BUDGET_INSUFFICIENT');
  return Object.freeze({
    status: reasons.length === 0 ? 'PASS' : 'BLOCKED',
    budgetBytes: REMOTE_BUDGET_BYTES,
    projectedBytes,
    reasons: Object.freeze(reasons),
  });
}
