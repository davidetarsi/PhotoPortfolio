import path from 'node:path';
import { CORE_SUITES } from '../../../scripts/qa/pipeline/manifest.js';

const ids = Object.freeze({ core: CORE_SUITES, extended: [...CORE_SUITES, 'visual', 'worker'] });
const keys = (value, expected) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key));
const iso = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) && Number.isFinite(Date.parse(value));
export const safeManifestPath = value => typeof value === 'string' && value.length > 0 && value.length <= 500 && !value.includes('\\') && !/^[A-Za-z]:/.test(value) && !path.isAbsolute(value) && !value.split('/').some(part => !part || part === '.' || part === '..');

export function validateRunManifest(manifest) {
  const invalid = () => { throw new TypeError('Invalid terminal QA manifest'); };
  if (!keys(manifest, ['schemaVersion', 'runId', 'sha', 'profile', 'startedAt', 'finishedAt', 'status', 'requiredSuites', 'suites', 'versions', 'gates', 'interrupted']) || manifest.schemaVersion !== 1 || typeof manifest.runId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(manifest.runId) || typeof manifest.sha !== 'string' || !/^[0-9a-f]{40}$/.test(manifest.sha) || !['core', 'extended'].includes(manifest.profile) || !iso(manifest.startedAt) || !iso(manifest.finishedAt) || Date.parse(manifest.finishedAt) < Date.parse(manifest.startedAt) || typeof manifest.interrupted !== 'boolean' || !Array.isArray(manifest.requiredSuites) || !Array.isArray(manifest.suites) || !Array.isArray(manifest.gates) || !manifest.gates.every(g => typeof g === 'string') || !keys(manifest.versions, ['node', 'playwright', 'wrangler', 'os', 'arch']) || !Object.values(manifest.versions).every(v => typeof v === 'string' && v.length > 0)) invalid();
  const expected = ids[manifest.profile];
  if (manifest.requiredSuites.length !== expected.length || expected.some(id => !manifest.requiredSuites.includes(id))) invalid();
  const suiteKeys = ['id', 'status', 'exitCode', 'startedAt', 'finishedAt', 'durationMs', 'artifacts', 'reason', 'stats'];
  const seen = new Set();
  for (const suite of manifest.suites) {
    if (!keys(suite, suiteKeys) || !expected.includes(suite.id) || seen.has(suite.id) || !['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED'].includes(suite.status) || !(suite.exitCode === null || Number.isInteger(suite.exitCode)) || !iso(suite.startedAt) || !iso(suite.finishedAt) || Date.parse(suite.finishedAt) < Date.parse(suite.startedAt) || !Number.isFinite(suite.durationMs) || suite.durationMs < 0 || !Array.isArray(suite.artifacts) || !suite.artifacts.every(safeManifestPath) || !(suite.stats === null || (keys(suite.stats, ['passed', 'failed', 'skipped']) && Object.values(suite.stats).every(n => Number.isInteger(n) && n >= 0)))) invalid();
    const reasonValid = typeof suite.reason === 'string' && !!suite.reason.trim();
    if (suite.status === 'PASS' ? suite.exitCode !== 0 || suite.reason !== null || (suite.stats !== null && suite.stats.failed !== 0) : !reasonValid) invalid();
    if (suite.status === 'FAIL' && (!Number.isInteger(suite.exitCode) || suite.exitCode === 0)) invalid();
    seen.add(suite.id);
  }
  let expectedStatus;
  if (manifest.interrupted || manifest.suites.some(s => s.status === 'CANCELLED')) expectedStatus = 'CANCELLED';
  else if (manifest.suites.some(s => s.status === 'FAIL')) expectedStatus = 'FAIL';
  else if (manifest.suites.some(s => s.status === 'BLOCKED')) expectedStatus = 'BLOCKED';
  else if (manifest.status === 'UNVERIFIED' || manifest.gates.length || manifest.suites.some(s => s.status === 'UNVERIFIED') || expected.some(id => !seen.has(id))) expectedStatus = 'UNVERIFIED';
  else if (expected.every(id => seen.has(id)) && manifest.suites.every(s => s.status === 'PASS')) expectedStatus = 'PASS';
  else invalid();
  if (manifest.status !== expectedStatus) invalid();
  return manifest;
}
