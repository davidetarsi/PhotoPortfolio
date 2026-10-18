import { createHash, randomBytes } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { chmod, lstat, mkdir, open, opendir, realpath, rename } from 'node:fs/promises';
import path from 'node:path';
import { validateRunManifest, safeManifestPath } from '../agent/manifest.js';
import { writeReport } from '../../../scripts/qa/pipeline/report.js';

const MAX_FILES = 10_000;
const MAX_BYTES = 100 * 1024 * 1024;
const SENSITIVE_EXTENSIONS = new Set(['.pem', '.key', '.crt', '.cer', '.p12', '.pfx']);

function safeRoot(pathname, info, requireOwner) {
  const uid = process.geteuid?.() ?? process.getuid?.();
  if (!info.isDirectory() || info.isSymbolicLink() || (requireOwner && info.uid !== uid) || (info.mode & 0o022) !== 0) throw new TypeError('Unsafe sealing root');
}
function sensitive(value) {
  return value.split('/').some(part => part.toLowerCase() === '.wrangler')
    || SENSITIVE_EXTENSIONS.has(path.extname(value).toLowerCase());
}

async function readBounded(handle, maxBytes) {
  const buffer = Buffer.alloc(maxBytes + 1);
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
    if (bytesRead === 0) break;
    offset += bytesRead;
  }
  if (offset > maxBytes) throw new TypeError('Artifact size limit exceeded');
  return buffer.subarray(0, offset);
}

async function readArtifact(jobRoot, relative, remainingBytes) {
  if (!safeManifestPath(relative) || sensitive(relative)) throw new TypeError(`Unsafe artifact path: ${relative}`);
  let current = jobRoot;
  const parts = relative.split('/');
  for (const part of parts.slice(0, -1)) {
    current = path.join(current, part);
    const info = await lstat(current);
    if (!info.isDirectory() || info.isSymbolicLink() || await realpath(current) !== current) throw new TypeError(`Unsafe artifact ancestor: ${relative}`);
  }
  const filePath = path.join(jobRoot, ...parts);
  const before = await lstat(filePath);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || await realpath(filePath) !== filePath) throw new TypeError(`Artifact is not a private regular file: ${relative}`);
  if (before.size > remainingBytes) throw new TypeError('Artifact size limit exceeded');
  const readLimit = Math.min(before.size, remainingBytes);
  const handle = await open(filePath, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.nlink !== 1 || opened.dev !== before.dev || opened.ino !== before.ino) throw new TypeError(`Artifact changed before read: ${relative}`);
    const contents = await readBounded(handle, readLimit);
    const after = await handle.stat();
    const current = await lstat(filePath);
    if (contents.length !== before.size || after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size
      || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs || current.dev !== before.dev || current.ino !== before.ino
      || current.size !== before.size || current.mtimeMs !== before.mtimeMs || current.ctimeMs !== before.ctimeMs) throw new TypeError(`Artifact changed during read: ${relative}`);
    return contents;
  } finally { await handle.close(); }
}

const DIAGNOSTIC_EXTENSIONS = new Set(['.json', '.log', '.png']);
async function inventoryDiagnostics(jobRoot, usedReferences) {
  const found = [];
  let entries = 0;
  async function visit(directory, prefix = '') {
    const listing = await opendir(directory);
    for await (const entry of listing) {
      const name = entry.name;
      if (++entries > MAX_FILES) throw new TypeError('Artifact file limit exceeded');
      if (name === '.wrangler') continue;
      const relative = prefix ? `${prefix}/${name}` : name;
      if (!safeManifestPath(relative) || sensitive(relative) || name === 'manifest.json' || name === 'report.md') continue;
      const full = path.join(directory, name);
      const info = await lstat(full);
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) {
        if (await realpath(full) !== full) continue;
        await visit(full, relative);
        continue;
      }
      const ext = path.extname(name).toLowerCase();
      if (info.isFile() && info.nlink === 1 && (DIAGNOSTIC_EXTENSIONS.has(ext) || name === 'quality.md') && !usedReferences.has(relative)) found.push(relative);
    }
  }
  await visit(jobRoot);
  return found.sort();
}

export async function sealResults({ request, manifest, jobOutDir, runsRoot } = {}) {
  validateRunManifest(manifest);
  if (!request || typeof request !== 'object' || Array.isArray(request) || manifest.runId !== request.runId || manifest.sha !== request.sha || manifest.profile !== request.profile) throw new TypeError('Manifest identity mismatch');
  if (typeof jobOutDir !== 'string' || !path.isAbsolute(jobOutDir) || path.resolve(jobOutDir) !== jobOutDir
    || typeof runsRoot !== 'string' || !path.isAbsolute(runsRoot) || path.resolve(runsRoot) !== runsRoot) throw new TypeError('Invalid sealing paths');
  const jobInfo = await lstat(jobOutDir);
  const runsInfo = await lstat(runsRoot);
  safeRoot(jobOutDir, jobInfo, false); safeRoot(runsRoot, runsInfo, true);
  if (await realpath(jobOutDir) !== jobOutDir || await realpath(runsRoot) !== runsRoot) throw new TypeError('Noncanonical sealing root');
  const references = manifest.suites.flatMap(suite => suite.artifacts.map(file => ({ suite, file })));
  if (references.length > MAX_FILES) throw new TypeError('Artifact file limit exceeded');
  const target = path.join(runsRoot, manifest.runId);
  try { await lstat(target); throw new Error('Final run already exists'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const stage = path.join(runsRoot, `.seal-${manifest.runId}-${randomBytes(12).toString('hex')}`);
  await mkdir(stage, { mode: 0o700 });
  await chmod(stage, 0o700);
  try {
    let total = 0;
    const copyMap = new Map();
    const kinds = new Map();
    for (const { file } of references) {
      if (copyMap.has(file)) throw new TypeError(`Duplicate artifact reference: ${file}`);
      const contents = await readArtifact(jobOutDir, file, MAX_BYTES - total);
      total += contents.length;
      if (total > MAX_BYTES) throw new TypeError('Artifact size limit exceeded');
      copyMap.set(file, contents);
      kinds.set(file, 'suite');
    }
    const diagnostics = await inventoryDiagnostics(jobOutDir, new Set(copyMap.keys()));
    if (copyMap.size + diagnostics.length > MAX_FILES) throw new TypeError('Artifact file limit exceeded');
    for (const file of diagnostics) {
      const contents = await readArtifact(jobOutDir, file, MAX_BYTES - total);
      total += contents.length;
      if (total > MAX_BYTES) throw new TypeError('Artifact size limit exceeded');
      copyMap.set(file, contents);
      kinds.set(file, 'diagnostic');
    }
    const sealedManifest = structuredClone(manifest);
    for (const suite of sealedManifest.suites) suite.artifacts = suite.artifacts.map(file => `artifacts/${file}`);
    validateRunManifest(sealedManifest);
    for (const [file, contents] of copyMap) {
      const destination = path.join(stage, 'artifacts', ...file.split('/'));
      await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
      const handle = await open(destination, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, 0o600);
      try { await handle.writeFile(contents); await handle.chmod(0o600); } finally { await handle.close(); }
    }
    const index = { schemaVersion: 1, artifacts: [...copyMap].map(([source, contents]) => ({
      source, path: `artifacts/${source}`, kind: kinds.get(source), bytes: contents.length,
      sha256: createHash('sha256').update(contents).digest('hex'),
    })).sort((a, b) => a.source.localeCompare(b.source)) };
    const indexPath = path.join(stage, 'sealed-artifacts.json');
    const indexHandle = await open(indexPath, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, 0o600);
    try { await indexHandle.writeFile(`${JSON.stringify(index, null, 2)}\n`); await indexHandle.chmod(0o600); } finally { await indexHandle.close(); }
    const { manifestPath, reportPath } = await writeReport({ manifest: sealedManifest, outDir: stage });
    try { await lstat(target); throw new Error('Final run already exists'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await rename(stage, target);
    return { manifestPath: path.join(target, path.basename(manifestPath)), reportPath: path.join(target, path.basename(reportPath)), manifest: sealedManifest };
  } catch (error) { throw error; }
}
