import { safeManifestPath } from './manifest.js';

const EXACT = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;

export function validateDiagnosisEnvelope(value, { runId, sha, status = 'DIAGNOSED' } = {}) {
  if (!EXACT(value, ['schemaVersion', 'runId', 'sha', 'status', 'findings', 'usage', 'reason']) || value.schemaVersion !== 1 || typeof value.runId !== 'string' || !UUID.test(value.runId) || (runId !== undefined && value.runId !== runId) || typeof value.sha !== 'string' || !SHA.test(value.sha) || (sha !== undefined && value.sha !== sha) || value.status !== status || !Array.isArray(value.findings) || value.findings.length < 1 || value.findings.length > 20 || !EXACT(value.usage, ['inputTokens', 'outputTokens']) || ![value.usage.inputTokens, value.usage.outputTokens].every(n => n === null || (Number.isInteger(n) && n >= 0)) || !(value.reason === null || (typeof value.reason === 'string' && value.reason.length <= 1000))) return false;
  // eslint-disable-next-line no-control-regex -- deliberately matches control characters.
  const safePath = file => typeof file === 'string' && file.length <= 500 && !/[\u0000-\u001f\u007f]/.test(file) && safeManifestPath(file);
  return value.findings.every(finding => EXACT(finding, ['suiteId', 'summary', 'evidencePaths', 'proposedPaths']) && typeof finding.suiteId === 'string' && finding.suiteId.length > 0 && finding.suiteId.length <= 100 && typeof finding.summary === 'string' && finding.summary.trim().length > 0 && finding.summary.length <= 1000 && Array.isArray(finding.evidencePaths) && finding.evidencePaths.length <= 100 && finding.evidencePaths.every(safePath) && Array.isArray(finding.proposedPaths) && finding.proposedPaths.length <= 100 && finding.proposedPaths.every(safePath));
}
