import path from 'node:path';
import { lstat, readdir, realpath } from 'node:fs/promises';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const MODES = new Set(['deterministic', 'agentic']);
const DETERMINISTIC = Object.freeze(['runner-survives-launch-session', 'report-persists', 'recovery-after-interruption', 'no-overlap', 'retention-protection', 'consultation-access']);
const AGENTIC = Object.freeze(['agent-diagnosis', 'fix-review', 'agentic-provenance']);
const validPath = value => typeof value === 'string' && value.length > 0 && value.length <= 400 && !value.includes('\\') && !path.isAbsolute(value) && value.split('/').every(part => part && part !== '.' && part !== '..') && !/\.(?:html?|svg|m?js)$/i.test(value);
const exact = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

async function inspectOutput(outDir, pathImpl) {
  if (typeof outDir !== 'string' || !path.isAbsolute(outDir) || path.normalize(outDir) !== outDir || outDir === path.parse(outDir).root || outDir.includes('\\')) return false;
  const segments = outDir.slice(1).split('/');
  let current = path.parse(outDir).root;
  const inspect = pathImpl?.inspect ?? (async target => {
    try { const info = await lstat(target); return info.isSymbolicLink() ? 'symlink' : info.isDirectory() ? 'directory' : 'other'; }
    catch { return 'missing'; }
  });
  if (await inspect(path.parse(outDir).root) !== 'directory') return false;
  for (const segment of segments) {
    current = path.join(current, segment);
    const result = await inspect(current);
    if (result !== 'directory') return false;
  }
  const entries = pathImpl?.entries ?? (async target => readdir(target));
  let names;
  try { names = await entries(outDir); } catch { return false; }
  if (!Array.isArray(names) || !names.every(name => typeof name === 'string' && !name.includes('/') && !name.includes('\\') && !/\.(?:html?|svg|m?js)$/i.test(name) && !name.startsWith('.'))) return false;
  for (const name of names) {
    const kind = await inspect(path.join(outDir, name));
    if (kind === 'symlink' || kind === 'missing') return false;
  }
  return true;
}

async function evidenceExists(outDir, evidencePath, pathImpl) {
  if (!validPath(evidencePath)) return false;
  const target = path.join(outDir, evidencePath);
  if (pathImpl?.file) {
    try { return (await pathImpl.file(target)) === true; } catch { return false; }
  }
  try {
    const info = await lstat(target);
    return info.isFile() && !info.isSymbolicLink() && await realpath(target) === target;
  } catch { return false; }
}

function makeResult(status, checks, gates, mode, runId, sha) {
  return { status, mode, runId: runId ?? null, sha: sha ?? null, evidenceKind: 'MOCK', checks, gates: [...new Set(gates)] };
}

/** Executes only an injected probe. The result is a local synthetic exercise, never proof of unattended VPS operation. */
export async function runAcceptance(args = {}) {
  const allowed = ['mode', 'probeImpl', 'outDir', 'runId', 'sha', 'pathImpl'];
  if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).some(key => !allowed.includes(key))
    || !MODES.has(args.mode) || typeof args.probeImpl !== 'function' || typeof args.runId !== 'string' || !UUID.test(args.runId)
    || typeof args.sha !== 'string' || !SHA.test(args.sha)) {
    const mode = MODES.has(args?.mode) ? args.mode : null;
    const runId = typeof args?.runId === 'string' && UUID.test(args.runId) ? args.runId : null;
    const sha = typeof args?.sha === 'string' && SHA.test(args.sha) ? args.sha : null;
    return makeResult('UNVERIFIED', [], ['Acceptance input or probe adapter is missing or malformed'], mode, runId, sha);
  }
  const { mode, probeImpl, outDir, runId, sha, pathImpl } = args;
  const outputSafe = await inspectOutput(outDir, pathImpl).catch(() => false);
  const ids = [...DETERMINISTIC, ...(mode === 'agentic' ? AGENTIC : [])];
  if (!outputSafe) {
    return makeResult('UNVERIFIED', ids.map(id => ({ id, status: 'UNVERIFIED', evidencePath: null, evidenceKind: 'MOCK' })),
      ['MOCK probes only: not unattended VPS acceptance', 'Mac spento/disconnesso and remote consultation remain UNVERIFIED', 'Output directory ancestry or contents are unsafe or unverifiable'], mode, runId, sha);
  }
  const checks = [];
  const seen = new Set();
  let hasUnverified = mode === 'agentic';
  let hasFailure = false;
  for (const id of ids) {
    let probe;
    try { probe = await probeImpl({ checkId: id, mode, runId, sha, outDir }); } catch { probe = null; }
    const valid = exact(probe, ['checkId', 'runId', 'sha', 'mode', 'status', 'evidencePath', 'kind']) && probe.checkId === id && probe.runId === runId && probe.sha === sha && probe.mode === mode
      && ['PASS', 'FAIL', 'UNVERIFIED'].includes(probe.status) && validPath(probe.evidencePath) && probe.kind === 'MOCK' && !seen.has(id)
      && await evidenceExists(outDir, probe.evidencePath, pathImpl);
    seen.add(id);
    if (!valid) {
      hasUnverified = true;
      checks.push({ id, status: 'UNVERIFIED', evidencePath: null, evidenceKind: 'MOCK' });
    } else {
      if (probe.status === 'UNVERIFIED') hasUnverified = true;
      if (probe.status === 'FAIL') hasFailure = true;
      checks.push({ id, status: probe.status, evidencePath: probe.evidencePath, evidenceKind: 'MOCK' });
    }
  }
  const gates = ['MOCK probes only: not unattended VPS acceptance', 'Mac spento/disconnesso and remote consultation remain UNVERIFIED'];
  if (!outputSafe) gates.push('Output directory ancestry or contents are unsafe or unverifiable');
  if (mode === 'agentic') gates.push('Agentic mode was not exercised against an authorized remote runtime');
  return makeResult(hasFailure ? 'FAIL' : hasUnverified ? 'UNVERIFIED' : 'PASS', checks, gates, mode, runId, sha);
}

export const acceptanceChecks = Object.freeze({ deterministic: DETERMINISTIC, agentic: AGENTIC });

const md = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('!', '\\!').replaceAll('[', '\\[').replaceAll(']', '\\]').replaceAll('(', '\\(').replaceAll(')', '\\)').replaceAll('|', '&#124;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\n', ' ').replaceAll('\r', ' ');

/** Renders inert Markdown text only; it never writes a file or emits HTML. */
export function renderAcceptanceMarkdown(result) {
  const keys = ['status', 'mode', 'runId', 'sha', 'evidenceKind', 'checks', 'gates'];
  const expected = result?.mode === 'agentic' ? [...DETERMINISTIC, ...AGENTIC] : DETERMINISTIC;
  const checkValid = check => exact(check, ['id', 'status', 'evidencePath', 'evidenceKind']) && typeof check.id === 'string'
    && expected.includes(check.id) && ['PASS', 'FAIL', 'UNVERIFIED'].includes(check.status)
    && (check.evidencePath === null || validPath(check.evidencePath)) && check.evidenceKind === 'MOCK';
  const checkIds = Array.isArray(result?.checks) ? result.checks.map(check => check?.id) : [];
  const provenance = ['MOCK probes only: not unattended VPS acceptance', 'Mac spento/disconnesso and remote consultation remain UNVERIFIED'];
  if (!exact(result, keys) || !['PASS', 'FAIL', 'UNVERIFIED'].includes(result.status) || !MODES.has(result.mode)
    || typeof result.runId !== 'string' || !UUID.test(result.runId) || typeof result.sha !== 'string' || !SHA.test(result.sha)
    || result.evidenceKind !== 'MOCK' || !Array.isArray(result.checks) || result.checks.length !== expected.length
    || !result.checks.every(checkValid) || new Set(checkIds).size !== expected.length || expected.some(id => !checkIds.includes(id))
    || !Array.isArray(result.gates) || !result.gates.every(gate => typeof gate === 'string' && gate.trim().length > 0)
    || provenance.some(gate => !result.gates.includes(gate))
    || result.status === 'PASS' && (result.mode !== 'deterministic' || result.checks.some(check => check.status !== 'PASS' || typeof check.evidencePath !== 'string'))
    || result.status === 'FAIL' && !result.checks.some(check => check.status === 'FAIL')
    || result.status === 'UNVERIFIED' && result.checks.some(check => check.status === 'FAIL')
    || result.mode === 'agentic' && result.status === 'PASS') throw new TypeError('Invalid acceptance report');
  return `# Local QA acceptance: ${md(result.status)}\n\n- Mode: ${md(result.mode)}\n- Run: \`${md(result.runId)}\`\n- SHA: \`${md(result.sha)}\`\n- Evidence: ${md(result.evidenceKind)}\n\n| Check | Status | Evidence |\n| --- | --- | --- |\n${result.checks.map(check => `| ${md(check.id)} | ${md(check.status)} | ${md(check.evidencePath ?? 'missing')} |`).join('\n')}\n\nGates: ${result.gates.map(md).join('; ')}\n`;
}
