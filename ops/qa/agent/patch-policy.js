const SHA = /^[0-9a-f]{40}$/;

function safeFile(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 500 && !value.includes('\\') && !value.startsWith('/') && !/^[A-Za-z]:/.test(value) && !value.split('/').some(part => !part || part === '.' || part === '..');
}
const allowedFrontendFile = value => (/^src\/(?:components|pages)\//.test(value) || /^custom\/(?:landing|navigation)\//.test(value)) && /\.(?:js|jsx|css)$/.test(value) && !/(?:^|\/)(?:worker|api|security|auth|admin|data|config|tests?)(?:\/|\.)/i.test(value) && !/\.test\./i.test(value);

export function validatePatch({ changedPaths, policy, baseSha, candidateSha }) {
  const findings = [];
  if (!Array.isArray(policy?.allowedPaths) || policy.allowedPaths.length === 0 || !policy.allowedPaths.every(path => safeFile(path) && allowedFrontendFile(path))) findings.push('Policy allowlist is missing, malformed, or outside frontend source');
  if (!Array.isArray(changedPaths) || changedPaths.length === 0 || !changedPaths.every(safeFile)) findings.push('Changed paths are missing or unsafe');
  else {
    const allowed = new Set(policy.allowedPaths);
    if (new Set(changedPaths).size !== changedPaths.length) findings.push('Changed paths contain duplicates');
    for (const changed of changedPaths) if (!allowed.has(changed)) findings.push(`Path outside exact allowlist: ${changed}`);
  }
  if (typeof baseSha !== 'string' || !SHA.test(baseSha)) findings.push('Base SHA is invalid');
  if (typeof candidateSha !== 'string' || !SHA.test(candidateSha)) findings.push('Candidate SHA is invalid');
  if (baseSha === candidateSha) findings.push('Candidate SHA must differ from base SHA');
  return findings;
}
