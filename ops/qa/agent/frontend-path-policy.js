const SAFE_PREFIXES = Object.freeze(['src/components/', 'src/pages/', 'src/styles/', 'custom/landing/', 'custom/navigation/']);

export function isAllowedFrontendPath(value) {
  // eslint-disable-next-line no-control-regex -- deliberately matches control characters.
  if (typeof value !== 'string' || value.length === 0 || value.length > 500 || /[\u0000-\u001f\u007f]/.test(value) || value.includes('\\') || value.startsWith('/') || /^[A-Za-z]:/.test(value)) return false;
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..') || !SAFE_PREFIXES.some(prefix => value.startsWith(prefix))) return false;
  const protectedSegment = /^(?:\.git|\.codex|\.env(?:[-_.].*)?|hooks?(?:[-_.].*)?|qa[-_]?oracles?(?:[-_.].*)?|tokens?(?:[-_.].*)?|themes?(?:[-_.].*)?)$/i;
  if (parts.some(part => protectedSegment.test(part))) return false;
  if (!/\.(?:js|jsx|css)$/.test(value) || /\.test\./i.test(value)) return false;
  if (/(?:^|\/)(?:worker|api|security|auth|admin|data|config|tests?)(?:\/|\.)/i.test(value)) return false;
  const basename = parts.at(-1).toLowerCase();
  if (/^(?:tokens?(?:[-.].*)?|themes?(?:[-.].*)?|admin(?:[-.].*)?|security(?:[-.].*)?|auth(?:[-.].*)?|main\.css|.*\.config(?:\.[^.]+)?)$/.test(basename)) return false;
  return true;
}
