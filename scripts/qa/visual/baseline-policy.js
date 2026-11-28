import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

function inside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return (
    relative === '' ||
    (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
  );
}

function overlap(first, second) {
  return inside(first, second) || inside(second, first);
}

function realPathWithoutSymlink(input, label) {
  const absolute = path.resolve(input);
  let current = path.parse(absolute).root;
  for (const part of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    if (lstatSync(current).isSymbolicLink()) throw new Error(`${label} path ancestors must not use symlinks`);
  }
  return realpathSync(absolute);
}

function safeRelativeFile(filePath) {
  if (typeof filePath !== 'string' || !filePath || path.isAbsolute(filePath) || filePath.includes('\\')) {
    throw new Error('Baseline file path must be a non-empty relative path');
  }
  const parts = filePath.split('/');
  if (parts.some(part => !part || part === '.' || part === '..'))
    throw new Error('Baseline file path escapes its root');
  return filePath;
}

/** Validate the approval contract without trusting it as filesystem provenance. */
export function validateBaselineApproval({
  approval,
  files,
  environmentId,
  mode = 'compare',
  args = [],
  updateSnapshots = 'none',
}) {
  if (
    mode === 'compare' &&
    (updateSnapshots !== 'none' || args.some(arg => /^--update-snapshots(?:=|$)/.test(arg)))
  ) {
    throw new Error('Snapshot updates are forbidden in compare mode');
  }
  if (!['capture', 'compare'].includes(mode)) throw new Error('Visual mode must be capture or compare');
  if (!Array.isArray(files) || files.length === 0)
    throw new Error('Expected visual case file list is missing');
  if (
    !approval ||
    approval.schemaVersion !== 1 ||
    typeof approval.environmentId !== 'string' ||
    !Array.isArray(approval.files) ||
    typeof approval.approvedBy !== 'string' ||
    !approval.approvedBy.trim() ||
    !Number.isFinite(Date.parse(approval.approvedAt))
  )
    throw new Error('Owner approval is missing or malformed');
  if (approval.environmentId !== environmentId)
    throw new Error('Baseline environment does not match the current environment');
  if (!environmentId || typeof environmentId !== 'string')
    throw new Error('Current environment ID is missing');
  const expected = files.map(file => safeRelativeFile(typeof file === 'string' ? file : file?.path));
  if (new Set(expected).size !== expected.length)
    throw new Error('Visual case file list contains duplicates');
  const approvedByPath = new Map();
  for (const entry of approval.files) {
    const filePath = safeRelativeFile(entry?.path);
    if (!/^[a-f0-9]{64}$/.test(entry.sha256) || approvedByPath.has(filePath))
      throw new Error('Approval contains an invalid or duplicate file digest');
    approvedByPath.set(filePath, entry.sha256);
  }
  for (const file of files) {
    if (
      typeof file !== 'string' &&
      file?.sha256 !== undefined &&
      approvedByPath.get(safeRelativeFile(file.path)) !== file.sha256
    ) {
      throw new Error(`Approved baseline digest does not match expected file digest: ${file.path}`);
    }
  }
  if (expected.length !== approvedByPath.size || expected.some(filePath => !approvedByPath.has(filePath))) {
    throw new Error('Approved baseline file list does not exactly match visual cases');
  }
  return Object.freeze({
    environmentId,
    files: Object.freeze(
      expected.map(filePath => Object.freeze({ path: filePath, sha256: approvedByPath.get(filePath) })),
    ),
  });
}

/** Verify owner-configured filesystem provenance and bytes before and after compare. */
export function verifyBaselineApprovalFiles({
  approval,
  approvalPath,
  baselineRoot,
  repositoryRoot,
  outDir,
  validated,
}) {
  if (!approvalPath || !baselineRoot || !repositoryRoot || !validated?.files)
    throw new Error('Owner approval, baseline, repository paths, and validated approval are required');
  const repo = realPathWithoutSymlink(repositoryRoot, 'Repository');
  const approvalFile = realPathWithoutSymlink(approvalPath, 'Owner approval');
  const baseline = realPathWithoutSymlink(baselineRoot, 'Baseline root');
  if (
    inside(repo, path.resolve(approvalPath)) ||
    overlap(repo, path.resolve(baselineRoot)) ||
    inside(repo, approvalFile) ||
    overlap(repo, baseline)
  )
    throw new Error('Owner approval and baselines must be outside the checkout');
  if (outDir) {
    const output = path.resolve(outDir);
    if (inside(output, approvalFile) || overlap(output, baseline))
      throw new Error('Owner approval and baselines must be outside the run output');
  }
  if (!statSync(approvalFile).isFile() || !statSync(baseline).isDirectory())
    throw new Error('Owner approval or baseline root has the wrong file type');
  const diskApproval = JSON.parse(readFileSync(approvalFile, 'utf8'));
  if (JSON.stringify(diskApproval) !== JSON.stringify(approval))
    throw new Error('Loaded approval does not match the owner approval file');
  for (const { path: filePath, sha256 } of validated.files) {
    const absolute = path.resolve(baseline, ...filePath.split('/'));
    const real = realpathSync(absolute);
    if (absolute !== real || !inside(baseline, real) || !statSync(real).isFile())
      throw new Error(`Baseline file path is missing, symlinked, or outside its root: ${filePath}`);
    const digest = createHash('sha256').update(readFileSync(real)).digest('hex');
    if (digest !== sha256) throw new Error(`Baseline file hash does not match approval: ${filePath}`);
  }
  return validated;
}
