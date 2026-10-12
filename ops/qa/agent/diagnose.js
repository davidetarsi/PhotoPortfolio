import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildDiagnosisInput, sanitizeUntrustedText } from './input.js';
import { diagnosisArgv, validateAgentPolicy } from './policy.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaSource = path.join(here, 'diagnosis.schema.json');
const statuses = new Set(['NOT_NEEDED', 'DIAGNOSED', 'NEEDS_HUMAN', 'FAILED']);
const hasExactKeys = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const safeRelativePath = value => typeof value === 'string' && value.length > 0 && value.length <= 500 && !value.includes('\\') && !/^[A-Za-z]:/.test(value) && !path.isAbsolute(value) && !value.split('/').some(part => part === '.' || part === '..');

function validManifest(manifest) {
  const manifestKeys = ['schemaVersion', 'runId', 'sha', 'profile', 'startedAt', 'finishedAt', 'status', 'requiredSuites', 'suites', 'versions', 'gates', 'interrupted'];
  if (!hasExactKeys(manifest, manifestKeys) || manifest.schemaVersion !== 1 || manifest.status !== 'FAIL' || !['core', 'extended'].includes(manifest.profile) || typeof manifest.runId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(manifest.runId) || !/^[0-9a-f]{40}$/.test(manifest.sha) || typeof manifest.startedAt !== 'string' || !Number.isFinite(Date.parse(manifest.startedAt)) || typeof manifest.finishedAt !== 'string' || !Number.isFinite(Date.parse(manifest.finishedAt)) || manifest.interrupted !== false || !Array.isArray(manifest.requiredSuites) || !Array.isArray(manifest.suites) || !Array.isArray(manifest.gates) || !manifest.gates.every(gate => typeof gate === 'string') || !manifest.versions || typeof manifest.versions !== 'object' || Array.isArray(manifest.versions)) return false;
  const expectedSuites = manifest.profile === 'core' ? ['unit', 'build', 'browser-chromium', 'browser-webkit', 'footer', 'readiness-contract'] : ['unit', 'build', 'browser-chromium', 'browser-webkit', 'footer', 'readiness-contract', 'visual', 'worker'];
  if (manifest.requiredSuites.length !== expectedSuites.length || expectedSuites.some(id => !manifest.requiredSuites.includes(id))) return false;
  const ids = new Set();
  for (const suite of manifest.suites) {
    const keys = ['id', 'status', 'exitCode', 'startedAt', 'finishedAt', 'durationMs', 'artifacts', 'reason', 'stats'];
  if (!hasExactKeys(suite, keys) || typeof suite.id !== 'string' || ids.has(suite.id) || !manifest.requiredSuites.includes(suite.id) || !['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED'].includes(suite.status) || !Array.isArray(suite.artifacts) || !suite.artifacts.every(safeRelativePath) || !Number.isFinite(Date.parse(suite.startedAt)) || !Number.isFinite(Date.parse(suite.finishedAt)) || !Number.isFinite(suite.durationMs) || suite.durationMs < 0 || (suite.status === 'PASS' && (suite.exitCode !== 0 || suite.reason !== null)) || (suite.status === 'FAIL' && (!Number.isInteger(suite.exitCode) || suite.exitCode === 0 || typeof suite.reason !== 'string' || !suite.reason.trim())) || (suite.status !== 'PASS' && suite.status !== 'FAIL' && typeof suite.reason !== 'string')) return false;
    ids.add(suite.id);
  }
  return manifest.requiredSuites.every(id => ids.has(id)) && manifest.suites.some(suite => suite.status === 'FAIL' && Number.isInteger(suite.exitCode) && suite.exitCode !== 0);
}

function validateDiagnosis(value, manifest, verifiedPaths, workspacePaths) {
  const diagnosisKeys = ['schemaVersion', 'runId', 'sha', 'status', 'findings', 'usage', 'reason'];
  if (!hasExactKeys(value, diagnosisKeys) || value.schemaVersion !== 1 || value.runId !== manifest.runId || value.sha !== manifest.sha || !statuses.has(value.status) || !Array.isArray(value.findings) || !hasExactKeys(value.usage, ['inputTokens', 'outputTokens']) || ![null, value.usage.inputTokens].includes(value.usage.inputTokens) || ![null, value.usage.outputTokens].includes(value.usage.outputTokens) || (value.usage.inputTokens !== null && (!Number.isInteger(value.usage.inputTokens) || value.usage.inputTokens < 0)) || (value.usage.outputTokens !== null && (!Number.isInteger(value.usage.outputTokens) || value.usage.outputTokens < 0)) || (value.reason !== null && (typeof value.reason !== 'string' || value.reason.length > 1000))) return false;
  const failedIds = new Set(manifest.suites.filter(suite => suite.status === 'FAIL').map(suite => suite.id));
  for (const finding of value.findings) {
    if (!hasExactKeys(finding, ['suiteId', 'summary', 'evidencePaths', 'proposedPaths']) || !failedIds.has(finding.suiteId) || finding.suiteId.length > 100 || typeof finding.summary !== 'string' || !finding.summary.trim() || finding.summary.length > 1000 || !Array.isArray(finding.evidencePaths) || !Array.isArray(finding.proposedPaths)) return false;
    const suiteEvidence = verifiedPaths.get(finding.suiteId) ?? new Set();
    if (finding.evidencePaths.some(file => !safeRelativePath(file) || !suiteEvidence.has(file))) return false;
    if (finding.proposedPaths.some(file => !safeRelativePath(file) || !workspacePaths.has(file))) return false;
  }
  if (value.status === 'NOT_NEEDED' || value.findings.length === 0) return false;
  if (value.status === 'FAILED' && !value.reason) return false;
  return true;
}

async function verifiedRunPaths(manifest, runRoot) {
  const evidence = new Map();
  const addExisting = async (base, files) => {
    if (!base) return [];
    const root = await realpath(base);
    const verified = [];
    for (const relative of files) {
      if (!safeRelativePath(relative)) continue;
      const candidate = path.resolve(root, relative);
      if (!candidate.startsWith(`${root}${path.sep}`)) continue;
      try {
        const info = await lstat(candidate);
        if (info.isSymbolicLink() || !info.isFile()) continue;
        const canonical = await realpath(candidate);
        if (canonical.startsWith(`${root}${path.sep}`)) verified.push(relative);
      } catch { /* Missing evidence is never forwarded. */ }
    }
    return verified;
  };
  for (const suite of manifest.suites.filter(item => item.status === 'FAIL')) evidence.set(suite.id, new Set(await addExisting(runRoot, suite.artifacts)));
  return evidence;
}

async function verifiedWorkspacePaths(diagnosis, workspaceRoot) {
  const paths = new Set();
  if (!workspaceRoot) return paths;
  const root = await realpath(workspaceRoot);
  for (const relative of diagnosis.findings.flatMap(item => item.proposedPaths)) {
    if (!safeRelativePath(relative)) continue;
    const candidate = path.resolve(root, relative);
    if (!candidate.startsWith(`${root}${path.sep}`)) continue;
    try {
      const info = await lstat(candidate);
      if (info.isSymbolicLink() || !info.isFile()) continue;
      const canonical = await realpath(candidate);
      if (canonical.startsWith(`${root}${path.sep}`)) paths.add(relative);
    } catch { /* Missing proposed paths are rejected. */ }
  }
  return paths;
}

function usageFromEvents(stdout) {
  let found = null;
  for (const line of String(stdout ?? '').split(/\r?\n/)) {
    let event; try { event = JSON.parse(line); } catch { continue; }
    if (event?.type !== 'turn.completed') continue;
    const raw = event.usage ?? event.response?.usage;
    if (!raw || typeof raw !== 'object') continue;
    const inputTokens = raw.input_tokens ?? raw.inputTokens;
    const outputTokens = raw.output_tokens ?? raw.outputTokens;
    if (Number.isInteger(inputTokens) && inputTokens >= 0 && Number.isInteger(outputTokens) && outputTokens >= 0) found = { inputTokens, outputTokens };
  }
  return found ?? { inputTokens: null, outputTokens: null };
}

function resultFor(manifest, status, { findings = [], usage = { inputTokens: null, outputTokens: null }, reason = null } = {}) {
  return { schemaVersion: 1, runId: manifest.runId, sha: manifest.sha, status, findings, usage, reason: reason === null ? null : sanitizeUntrustedText(reason).slice(0, 1000) };
}

async function makeOwnedTemp(tempRoot, runId, workspaceRoot) {
  const root = await realpath(tempRoot ?? os.tmpdir());
  if (root === workspaceRoot || root.startsWith(`${workspaceRoot}${path.sep}`)) throw new Error('Temporary files must stay outside the source snapshot');
  const ownerId = randomUUID();
  const directory = await mkdtemp(path.join(root, `qa06-${runId}-${ownerId}-`));
  const resolved = await realpath(directory);
  if (path.dirname(resolved) !== root || (await lstat(resolved)).isSymbolicLink()) throw new Error('Unsafe temporary directory');
  const marker = path.join(resolved, '.qa06-owner');
  await writeFile(marker, ownerId, { flag: 'wx', mode: 0o600 });
  return { directory: resolved, marker, ownerId, root, runId };
}

async function cleanupOwnedTemp(owned) {
  if (!owned) return;
  try {
    const info = await lstat(owned.directory);
    if (!info.isDirectory() || info.isSymbolicLink() || await realpath(owned.directory) !== owned.directory || path.dirname(owned.directory) !== owned.root) return;
    if ((await readFile(owned.marker, 'utf8')) !== owned.ownerId || !path.basename(owned.directory).startsWith(`qa06-${owned.runId}-${owned.ownerId}-`)) return;
    await rm(owned.directory, { recursive: true, force: false });
  } catch { /* Preserve anything whose ownership cannot be verified. */ }
}

async function assertSnapshotHasNoCodexConfig(snapshotRoot) {
  let current = snapshotRoot;
  for (;;) {
    let exists = true;
    try { await lstat(path.join(current, '.codex')); } catch (error) { if (error.code === 'ENOENT') exists = false; else throw error; }
    if (exists) throw new Error('Snapshot o un suo antenato contiene .codex non autorizzato');
    const parent = path.dirname(current);
    if (parent === current) return;
    current = parent;
  }
}

export async function runDiagnosis({ manifest, logs = [], policy, execImpl, tempRoot, runRoot, workspaceRoot, dryRun = false }) {
  if (!manifest || !['FAIL', 'PASS', 'BLOCKED', 'UNVERIFIED', 'CANCELLED'].includes(manifest.status)) return resultFor(manifest ?? { runId: '', sha: '' }, 'FAILED', { reason: 'Invalid manifest' });
  if (!policy?.enabled || manifest.status !== 'FAIL' || dryRun) return resultFor(manifest, 'NOT_NEEDED', { reason: dryRun ? 'Dry-run: inferenza disattivata' : null });
  if (!validManifest(manifest)) return resultFor(manifest, 'FAILED', { reason: 'Manifest FAIL non valido o senza suite fallita verificabile' });
  try { policy = await validateAgentPolicy(policy); } catch { return resultFor(manifest, 'FAILED', { reason: 'Policy non valida' }); }
  if (typeof execImpl !== 'function') return resultFor(manifest, 'FAILED', { reason: 'ExecImpl mocked richiesto; adapter assente' });
  if (typeof runRoot !== 'string' || typeof workspaceRoot !== 'string') return resultFor(manifest, 'FAILED', { reason: 'Root verificabili richiesti' });

  let owned;
  try {
    const workspace = await realpath(workspaceRoot);
    try { await assertSnapshotHasNoCodexConfig(workspace); } catch { return resultFor(manifest, 'FAILED', { reason: 'Snapshot o antenato con .codex non autorizzato' }); }
    const evidence = await verifiedRunPaths(manifest, runRoot);
    const prompt = await buildDiagnosisInput({ manifest, logs, policy, runRoot });
    owned = await makeOwnedTemp(tempRoot, manifest.runId, workspace);
    const schemaPath = path.join(owned.directory, 'diagnosis.schema.json');
    const outputPath = path.join(owned.directory, 'last-message.json');
    await writeFile(schemaPath, await readFile(schemaSource), { flag: 'wx', mode: 0o600 });
    const argv = diagnosisArgv({ policy, schemaPath, outputPath });
    const response = await execImpl({ argv, cwd: workspace, stdin: prompt, timeoutMs: policy.maxWallMs });
    if (!response || typeof response !== 'object') return resultFor(manifest, 'FAILED', { reason: 'ExecImpl ha restituito una risposta non valida' });
    if (response.timedOut) return resultFor(manifest, 'FAILED', { reason: 'Diagnosi scaduta; nessun retry eseguito' });
    if (response.exitCode !== 0) {
      const stderr = String(response.stderr ?? '');
      const category = /429|rate.?limit|quota/i.test(stderr) ? 'quota o rate limit' : /auth|login|unauthorized|401|403/i.test(stderr) ? 'errore di autenticazione' : 'errore CLI';
      return resultFor(manifest, 'FAILED', { reason: `${category}; nessun fallback o retry eseguito` });
    }
    let diagnosis;
    try { diagnosis = JSON.parse(await readFile(outputPath, 'utf8')); } catch { return resultFor(manifest, 'FAILED', { reason: 'Last-message JSON assente o non valido' }); }
    const proposed = await verifiedWorkspacePaths(diagnosis, workspace);
    if (!validateDiagnosis(diagnosis, manifest, evidence, proposed)) return resultFor(manifest, 'FAILED', { reason: 'Diagnosis non conforme allo schema o alle evidenze del run' });
    const usage = usageFromEvents(response.stdout);
    return { ...diagnosis, findings: diagnosis.findings.map(finding => ({ ...finding, summary: sanitizeUntrustedText(finding.summary).slice(0, 1000) })), reason: diagnosis.reason === null ? null : sanitizeUntrustedText(diagnosis.reason).slice(0, 1000), usage };
  } catch (error) {
    return resultFor(manifest, 'FAILED', { reason: `Errore coordinatore: ${error.message}` });
  } finally { await cleanupOwnedTemp(owned); }
}

async function cli() {
  const args = process.argv.slice(2); const values = { mode: 'dry-run' };
  for (let i = 0; i < args.length; i += 1) {
    if (!['--manifest', '--policy', '--out', '--mode'].includes(args[i]) || !args[i + 1]) throw new Error('Uso: diagnose.js --manifest FILE --policy FILE --out DIR --mode dry-run');
    values[args[i].slice(2)] = args[++i];
  }
  if (!values.manifest || !values.policy || !values.out || values.mode !== 'dry-run') throw new Error('CLI locale consente soltanto --mode dry-run con manifest, policy e out espliciti');
  const manifest = JSON.parse(await readFile(path.resolve(values.manifest), 'utf8'));
  const policy = JSON.parse(await readFile(path.resolve(values.policy), 'utf8'));
  const outputDir = path.resolve(values.out);
  await mkdir(outputDir, { recursive: true, mode: 0o700 });
  const result = await runDiagnosis({ manifest, policy, dryRun: true });
  const outputPath = path.join(outputDir, 'diagnosis.json');
  await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  process.stdout.write(`${JSON.stringify({ status: result.status, outputPath })}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) cli().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 3; });
