import { randomUUID } from 'node:crypto';

export const CORE_SUITES = Object.freeze([
  'unit',
  'build',
  'browser-chromium',
  'browser-webkit',
  'footer',
  'readiness-contract',
]);
const VALID = new Set(['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED']);
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

export function validateRequest(input, { approvedShas = [], profiles = ['core', 'extended'] } = {}) {
  const keys = ['schemaVersion', 'runId', 'sha', 'profile'];
  if (
    !input ||
    typeof input !== 'object' ||
    Object.keys(input).some(key => !keys.includes(key)) ||
    keys.some(key => !(key in input))
  )
    throw new TypeError('Invalid request keys');
  if (
    input.schemaVersion !== 1 ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.runId)
  )
    throw new TypeError('Invalid request schema or runId');
  if (!/^[0-9a-f]{40}$/.test(input.sha)) throw new TypeError('Invalid SHA');
  if (!profiles.includes(input.profile)) throw new TypeError('Unapproved profile');
  if (!approvedShas.includes(input.sha)) throw new TypeError('Unapproved SHA');
  return Object.freeze({ ...input });
}

export function createManifest({ request, versions, startedAt = new Date().toISOString() }) {
  if (!iso(startedAt) || !request || !versions || !request.runId || !request.sha || !request.profile)
    throw new TypeError('Malformed manifest input');
  return {
    schemaVersion: 1,
    runId: request.runId,
    sha: request.sha,
    profile: request.profile,
    startedAt,
    finishedAt: null,
    status: 'RUNNING',
    requiredSuites: request.profile === 'extended' ? [...CORE_SUITES, 'visual', 'worker'] : [...CORE_SUITES],
    suites: [],
    versions: {
      node: String(versions.node ?? 'unknown'),
      playwright: String(versions.playwright ?? 'unknown'),
      wrangler: String(versions.wrangler ?? 'unknown'),
      os: String(versions.os ?? 'unknown'),
      arch: String(versions.arch ?? 'unknown'),
    },
    gates: [],
    interrupted: false,
  };
}

export function recordSuite(manifest, outcome) {
  const required = [
    'id',
    'status',
    'exitCode',
    'startedAt',
    'finishedAt',
    'durationMs',
    'artifacts',
    'reason',
    'stats',
  ];
  const exactKeys = value =>
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === required.length &&
    required.every(key => Object.hasOwn(value, key));
  const statsValid = stats =>
    stats === null ||
    (stats &&
      typeof stats === 'object' &&
      !Array.isArray(stats) &&
      Object.keys(stats).length === 3 &&
      ['passed', 'failed', 'skipped'].every(key => Number.isInteger(stats[key]) && stats[key] >= 0));
  const reasonValid = outcome && typeof outcome.reason === 'string' && outcome.reason.trim().length > 0;
  const passConsistent =
    outcome?.status !== 'PASS' ||
    (outcome.exitCode === 0 &&
      outcome.reason === null &&
      (outcome.stats === null || outcome.stats.failed === 0));
  const valid =
    exactKeys(outcome) &&
    typeof outcome.id === 'string' &&
    outcome.id &&
    VALID.has(outcome.status) &&
    (outcome.exitCode === null || Number.isInteger(outcome.exitCode)) &&
    iso(outcome.startedAt) &&
    iso(outcome.finishedAt) &&
    Number.isFinite(outcome.durationMs) &&
    outcome.durationMs >= 0 &&
    Array.isArray(outcome.artifacts) &&
    outcome.artifacts.every(
      v => typeof v === 'string' && v && !v.startsWith('/') && !v.split(/[\\/]/).includes('..'),
    ) &&
    statsValid(outcome.stats) &&
    passConsistent &&
    (outcome.status === 'PASS' ? outcome.reason === null : reasonValid);
  if (!valid)
    return { ...manifest, status: 'UNVERIFIED', gates: [...manifest.gates, 'Malformed suite outcome'] };
  if (!manifest.requiredSuites.includes(outcome.id))
    return {
      ...manifest,
      status: 'UNVERIFIED',
      gates: [...manifest.gates, `Unexpected suite ID: ${outcome.id}`],
    };
  if (manifest.suites.some(item => item.id === outcome.id))
    return {
      ...manifest,
      status: 'UNVERIFIED',
      gates: [...manifest.gates, `Duplicate suite ID: ${outcome.id}`],
    };
  return { ...manifest, suites: [...manifest.suites, structuredClone(outcome)] };
}

export function finalizeManifest(
  manifest,
  { finishedAt = new Date().toISOString(), interrupted = false } = {},
) {
  const ids = new Set(manifest.suites.map(s => s.id));
  let status = manifest.status === 'UNVERIFIED' || manifest.gates.length ? 'UNVERIFIED' : 'PASS';
  if (interrupted || manifest.suites.some(s => s.status === 'CANCELLED')) status = 'CANCELLED';
  else if (manifest.suites.some(s => s.status === 'FAIL')) status = 'FAIL';
  else if (status !== 'FAIL' && manifest.suites.some(s => s.status === 'BLOCKED')) status = 'BLOCKED';
  else if (status === 'PASS' && manifest.requiredSuites.some(id => !ids.has(id))) status = 'UNVERIFIED';
  else if (status === 'PASS' && manifest.suites.some(s => s.status !== 'PASS')) status = 'UNVERIFIED';
  return {
    ...manifest,
    finishedAt,
    status,
    interrupted,
    gates: [
      ...manifest.gates,
      ...manifest.requiredSuites.filter(id => !ids.has(id)).map(id => `Missing required suite: ${id}`),
    ],
  };
}

export const newRunId = randomUUID;
