import { createHash } from 'node:crypto';

const KEYS = ['schemaVersion', 'enabled', 'mode', 'model', 'reviewerModel', 'maxAttempts', 'maxWallMs', 'maxInputChars', 'authMode', 'budgetApproved', 'allowedPaths', 'policyDigest'];
const MODEL = 'gpt-6-luna';

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

export async function policyDigest(policy) {
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) throw new TypeError('Invalid agent policy');
  const { policyDigest: ignored, ...body } = policy;
  return createHash('sha256').update(canonical(body)).digest('hex');
}

export async function validateAgentPolicy(policy) {
  if (!policy || typeof policy !== 'object' || Array.isArray(policy) || Object.keys(policy).length !== KEYS.length || KEYS.some(key => !Object.hasOwn(policy, key))) throw new TypeError('Invalid agent policy keys');
  if (policy.schemaVersion !== 1 || typeof policy.enabled !== 'boolean' || !['diagnose', 'fix'].includes(policy.mode) || policy.mode !== 'diagnose') throw new TypeError('Invalid agent policy mode');
  if (policy.model !== MODEL || policy.reviewerModel !== null || policy.authMode !== 'account') throw new TypeError('Unsupported model or authentication policy');
  if (!Number.isInteger(policy.maxAttempts) || policy.maxAttempts !== 1 || !Number.isInteger(policy.maxWallMs) || policy.maxWallMs < 1 || policy.maxWallMs > 600000 || !Number.isInteger(policy.maxInputChars) || policy.maxInputChars < 640 || policy.maxInputChars > 8000 || policy.budgetApproved !== true) throw new TypeError('Invalid agent policy limits');
  if (!Array.isArray(policy.allowedPaths) || policy.allowedPaths.length !== 0) throw new TypeError('Diagnosis policy cannot authorize paths');
  if (typeof policy.policyDigest !== 'string' || !/^[a-f0-9]{64}$/.test(policy.policyDigest) || await policyDigest(policy) !== policy.policyDigest) throw new TypeError('Agent policy digest mismatch');
  return Object.freeze({ ...policy });
}

export function diagnosisArgv({ policy, schemaPath, outputPath }) {
  if (!policy || policy.mode !== 'diagnose' || policy.authMode !== 'account' || policy.model !== MODEL) throw new TypeError('Unvalidated diagnosis policy');
  if (typeof schemaPath !== 'string' || typeof outputPath !== 'string' || !schemaPath || !outputPath) throw new TypeError('Diagnosis paths must be verified by the coordinator');
  return ['codex', 'exec', '--sandbox', 'read-only', '--ephemeral', '--json', '--model', policy.model, '--output-schema', schemaPath, '--output-last-message', outputPath, '-'];
}
