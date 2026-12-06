import { validateRunManifest } from './agent/manifest.js';
import { CORE_SUITES, finalizeManifest, recordSuite } from '../../scripts/qa/pipeline/manifest.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const ISO = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value) && Number.isFinite(Date.parse(value));
const exact = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const manifestKeys = ['schemaVersion', 'runId', 'sha', 'profile', 'startedAt', 'finishedAt', 'status', 'requiredSuites', 'suites', 'versions', 'gates', 'interrupted'];
const unitKeys = ['runId', 'sha', 'unit', 'cgroup', 'bootId', 'pid', 'processStartTime'];
const MAX_UNIT_STATE_AGE_MS = 5 * 60 * 1000;

function validRunningManifest(manifest) {
  const required = manifest?.profile === 'extended' ? [...CORE_SUITES, 'visual', 'worker'] : CORE_SUITES;
  const schemaValid = exact(manifest, manifestKeys) && manifest.schemaVersion === 1 && typeof manifest.runId === 'string' && UUID.test(manifest.runId)
    && typeof manifest.sha === 'string' && SHA.test(manifest.sha)
    && ['core', 'extended'].includes(manifest.profile) && ISO(manifest.startedAt) && manifest.finishedAt === null
    && manifest.status === 'RUNNING' && Array.isArray(manifest.requiredSuites) && manifest.requiredSuites.length === required.length
    && manifest.requiredSuites.every((id, index) => id === required[index])
    && Array.isArray(manifest.suites) && new Set(manifest.suites.map(s => s?.id)).size === manifest.suites.length
    && exact(manifest.versions, ['node', 'playwright', 'wrangler', 'os', 'arch']) && Object.values(manifest.versions).every(v => typeof v === 'string' && v.length > 0)
    && Array.isArray(manifest.gates) && manifest.gates.every(g => typeof g === 'string') && manifest.interrupted === false;
  if (!schemaValid) return false;
  let checked = { ...manifest, suites: [] };
  for (const suite of manifest.suites) {
    if (!checked.requiredSuites.includes(suite?.id)) return false;
    checked = recordSuite(checked, suite);
    if (checked.status === 'UNVERIFIED') return false;
  }
  return true;
}

function identityMatches(value, manifest) {
  return exact(value, unitKeys) && value.runId === manifest.runId && value.sha === manifest.sha
    && typeof value.runId === 'string' && typeof value.sha === 'string' && typeof value.unit === 'string' && value.unit.length > 0 && typeof value.cgroup === 'string' && value.cgroup.length > 0
    && typeof value.bootId === 'string' && value.bootId.length > 0 && Number.isSafeInteger(value.pid) && value.pid > 0
    && (typeof value.processStartTime === 'string' || Number.isSafeInteger(value.processStartTime)) && String(value.processStartTime).length > 0;
}

function ambiguousManifest(manifest, now, reason) {
  const aggregated = finalizeManifest(manifest, { finishedAt: now, interrupted: false });
  const status = aggregated.status === 'PASS' ? 'UNVERIFIED' : aggregated.status;
  const result = { ...aggregated, status, gates: [...aggregated.gates, reason] };
  validateRunManifest(result);
  return result;
}

/** Pure recovery decision. UnitState must be controller-authenticated input; this function never signals a process. */
export function recoverRun(args = {}) {
  if (!exact(args, ['manifest', 'unitState', 'now']) && !exact(args, ['manifest', 'unitState'])) throw new TypeError('Invalid recovery manifest');
  const { manifest, unitState, now = new Date() } = args;
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError('Invalid recovery clock');
  const stamp = now.toISOString();
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || typeof manifest.status !== 'string') throw new TypeError('Invalid recovery manifest');

  if (manifest.status !== 'RUNNING') {
    try { validateRunManifest(manifest); return structuredClone(manifest); }
    catch { throw new TypeError('Invalid terminal QA manifest'); }
  }
  if (!validRunningManifest(manifest)) throw new TypeError('Invalid recovery manifest');

  const stateKeys = ['schemaVersion', 'trust', 'observedAt', 'state', 'expected', 'observed'];
  if (!exact(unitState, stateKeys) || unitState.schemaVersion !== 1 || unitState.trust !== 'controller' || !ISO(unitState.observedAt)
    || !['active', 'dead'].includes(unitState.state) || !identityMatches(unitState.expected, manifest) || !identityMatches(unitState.observed, manifest)) {
    return ambiguousManifest(manifest, stamp, 'Recovery evidence is ambiguous; no dead/active claim or process action was made');
  }
  const age = now.getTime() - Date.parse(unitState.observedAt);
  if (Date.parse(unitState.observedAt) < Date.parse(manifest.startedAt) || age < 0 || age > MAX_UNIT_STATE_AGE_MS) return ambiguousManifest(manifest, stamp, 'Recovery evidence is ambiguous; no dead/active claim or process action was made');
  if (unitKeys.some(key => String(unitState.expected[key]) !== String(unitState.observed[key]))) return ambiguousManifest(manifest, stamp, 'Recovery evidence is ambiguous; no dead/active claim or process action was made');

  if (unitState.state === 'active') return structuredClone(manifest);
  const cancelled = { ...manifest, finishedAt: stamp, status: 'CANCELLED', interrupted: true,
    gates: [...manifest.gates, 'Run interrupted; no automatic restart was attempted'] };
  try { validateRunManifest(cancelled); return cancelled; }
  catch { throw new TypeError('Invalid recovery manifest after confirmed interruption'); }
}
