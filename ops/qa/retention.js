import path from 'node:path';

export const QA_REMOTE_BUDGET_BYTES = 1_000_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256 = /^[0-9a-f]{64}$/;
const TERMINAL = new Set(['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED', 'RUNNING']);
const POLICY_KEYS = ['schemaVersion', 'passDays', 'otherTerminalDays', 'maxBytes', 'root', 'rootVerified', 'ancestorsVerified'];
const RUN_KEYS = ['runId', 'sha', 'verifiedSha', 'finishedAt', 'status', 'hasPatch', 'delivered', 'path', 'metadataSha256', 'verifiedMetadataSha256', 'bytes'];
const OPTIONAL_RUN_KEYS = ['kind', 'lastValidBackup', 'pathIsSymlink'];
const exact = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const validDate = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value) && Number.isFinite(Date.parse(value));
const safeRoot = root => typeof root === 'string' && path.isAbsolute(root) && path.normalize(root) === root && root !== path.parse(root).root && !root.includes('\\');
const validPolicy = policy => exact(policy, POLICY_KEYS) && policy.schemaVersion === 1 && policy.passDays === 7
  && policy.otherTerminalDays === 30 && policy.maxBytes === QA_REMOTE_BUDGET_BYTES && safeRoot(policy.root)
  && policy.rootVerified === true && policy.ancestorsVerified === true;

function validRun(run, root) {
  if (!run || typeof run !== 'object' || Array.isArray(run)) return false;
  const keys = Object.keys(run);
  if (keys.some(key => !RUN_KEYS.includes(key) && !OPTIONAL_RUN_KEYS.includes(key)) || RUN_KEYS.some(key => !Object.hasOwn(run, key))) return false;
  if (!UUID.test(run.runId) || !/^[0-9a-f]{40}$/.test(run.sha) || run.verifiedSha !== run.sha
    || !(run.status === 'RUNNING' ? run.finishedAt === null : validDate(run.finishedAt)) || !TERMINAL.has(run.status) || typeof run.hasPatch !== 'boolean' || typeof run.delivered !== 'boolean'
    || typeof run.path !== 'string' || !path.isAbsolute(run.path) || path.normalize(run.path) !== run.path || run.path.includes('\\')
    || run.path !== path.join(root, run.runId) || !SHA256.test(run.metadataSha256) || run.verifiedMetadataSha256 !== run.metadataSha256
    || !Number.isSafeInteger(run.bytes) || run.bytes < 0 || (run.kind !== undefined && !['run', 'backup'].includes(run.kind))
    || (run.lastValidBackup !== undefined && typeof run.lastValidBackup !== 'boolean') || (run.pathIsSymlink !== undefined && typeof run.pathIsSymlink !== 'boolean') || run.pathIsSymlink === true) return false;
  return true;
}

/** Returns a dry-run plan only; never reads, moves, quarantines, or deletes files. */
export function planRetention({ runs, policy, now = new Date() } = {}) {
  const ids = Array.isArray(runs) ? runs.map(run => typeof run?.runId === 'string' ? run.runId : null) : [];
  const retain = new Set(ids.filter(Boolean));
  const quarantine = [];
  let blocked = !(now instanceof Date && Number.isFinite(now.getTime())) || !Array.isArray(runs) || !validPolicy(policy);
  if (!Array.isArray(runs)) return { retain: [], quarantine: [], blocked: true, dryRun: true, budgetBytes: QA_REMOTE_BUDGET_BYTES, gates: ['Run inventory malformed'] };
  if (!validPolicy(policy)) blocked = true;
  if (ids.some(id => !id || !UUID.test(id)) || new Set(ids.filter(Boolean)).size !== ids.filter(Boolean).length) blocked = true;
  if (runs.some(run => !validRun(run, policy?.root ?? ''))) blocked = true;
  if (blocked) return { retain: [...retain], quarantine, blocked: true, dryRun: true, budgetBytes: QA_REMOTE_BUDGET_BYTES, gates: ['Policy or run metadata is malformed, ambiguous, or untrusted'] };

  const totalBytes = runs.reduce((sum, run) => sum + run.bytes, 0);
  if (!Number.isSafeInteger(totalBytes) || totalBytes > QA_REMOTE_BUDGET_BYTES) {
    return { retain: [...retain], quarantine, blocked: true, dryRun: true, budgetBytes: QA_REMOTE_BUDGET_BYTES, observedBytes: Number.isSafeInteger(totalBytes) ? totalBytes : null, gates: ['Remote aggregate budget exceeded; no data may be removed to make space'] };
  }

  const backups = runs.filter(run => run.kind === 'backup' && run.lastValidBackup === true);
  const lastBackup = backups.reduce((latest, run) => !latest || Date.parse(run.finishedAt ?? 0) > Date.parse(latest.finishedAt ?? 0) ? run : latest, null);
  for (const run of runs) {
    if (run.status === 'RUNNING' || run.hasPatch && !run.delivered || lastBackup?.runId === run.runId) continue;
    const days = run.status === 'PASS' ? 7 : 30;
    if (Date.parse(now.toISOString()) - Date.parse(run.finishedAt) >= days * 86_400_000) {
      retain.delete(run.runId);
      quarantine.push(run.runId);
    }
  }
  return { retain: [...retain], quarantine, blocked: false, dryRun: true, budgetBytes: QA_REMOTE_BUDGET_BYTES, observedBytes: totalBytes, budgetStatus: 'UNVERIFIED', gates: ['Remote account usage is not observed by this local plan'] };
}
