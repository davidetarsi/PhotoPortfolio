import { isAllowedFrontendPath } from './frontend-path-policy.js';

const SHA = /^[0-9a-f]{40}$/;

function safeFile(value) {
  return typeof value === 'string' && isAllowedFrontendPath(value);
}

export function validatePatch(input) {
  const { changedPaths, policy, baseSha, candidateSha } = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const findings = [];
  const allowedPaths = Array.isArray(policy?.allowedPaths) ? policy.allowedPaths : [];
  if (allowedPaths.length === 0 || !allowedPaths.every(safeFile) || new Set(allowedPaths).size !== allowedPaths.length) findings.push('Policy allowlist is missing, malformed, or outside frontend source');
  if (!Array.isArray(changedPaths) || changedPaths.length === 0 || !changedPaths.every(safeFile)) findings.push('Changed paths are missing or unsafe');
  else {
    const allowed = new Set(allowedPaths);
    if (new Set(changedPaths).size !== changedPaths.length) findings.push('Changed paths contain duplicates');
    for (const changed of changedPaths) if (!allowed.has(changed)) findings.push(`Path outside exact allowlist: ${changed}`);
  }
  if (typeof baseSha !== 'string' || !SHA.test(baseSha)) findings.push('Base SHA is invalid');
  if (typeof candidateSha !== 'string' || !SHA.test(candidateSha)) findings.push('Candidate SHA is invalid');
  if (baseSha === candidateSha) findings.push('Candidate SHA must differ from base SHA');
  return findings;
}
