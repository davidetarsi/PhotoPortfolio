import { execFile } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import { chmod, lstat, mkdir, open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { validateRequest } from '../../scripts/qa/pipeline/manifest.js';

const execFileAsync = promisify(execFile);
const gitPath = '/usr/bin/git';
const treeLimit = 64 * 1024 * 1024;
const blobLimit = 8 * 1024 * 1024;
const totalLimit = 100 * 1024 * 1024;
const fileLimit = 10_000;
const shaPattern = /^[0-9a-f]{40}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const utf8 = new TextDecoder('utf-8', { fatal: true });

function exactKeys(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

async function verifiedRoot(root) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || path.resolve(root) !== root) throw new TypeError('Invalid root path');
  const details = await lstat(root);
  const effectiveUid = process.geteuid?.() ?? process.getuid?.();
  if (!details.isDirectory() || details.isSymbolicLink() || effectiveUid === undefined || details.uid !== effectiveUid || (details.mode & 0o022) !== 0) {
    throw new TypeError('Unsafe root directory');
  }
  if (await realpath(root) !== root) throw new TypeError('Noncanonical root directory');
  return root;
}

function overlaps(left, right) {
  return left === right || left.startsWith(`${right}${path.sep}`) || right.startsWith(`${left}${path.sep}`);
}

function gitEnvironment() {
  return {
    PATH: '/usr/bin:/bin',
    LANG: 'C',
    LC_ALL: 'C',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_NO_REPLACE_OBJECTS: '1',
    GIT_NO_LAZY_FETCH: '1',
    GIT_ATTR_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ALLOW_PROTOCOL: '',
  };
}

async function git(sourceRoot, args, maxBuffer) {
  return execFileAsync(gitPath, ['--no-pager', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'core.pager=cat', '-c', 'core.quotePath=false', '-c', 'protocol.allow=never', '-C', sourceRoot, ...args], {
    cwd: sourceRoot,
    env: gitEnvironment(),
    encoding: 'buffer',
    maxBuffer,
    timeout: 30_000,
    windowsHide: true,
  });
}

function parseTree(buffer) {
  const entries = [];
  let offset = 0;
  while (offset < buffer.length) {
    const end = buffer.indexOf(0, offset);
    if (end < 0) throw new TypeError('Malformed Git tree');
    const record = buffer.subarray(offset, end);
    const tab = record.indexOf(9);
    if (tab < 0) throw new TypeError('Malformed Git tree');
    const header = record.subarray(0, tab).toString('ascii').split(' ');
    if (header.length !== 3 || !['100644', '100755'].includes(header[0]) || header[1] !== 'blob' || !shaPattern.test(header[2])) {
      throw new TypeError('Unsupported Git tree entry');
    }
    let name;
    try { name = utf8.decode(record.subarray(tab + 1)); } catch { throw new TypeError('Invalid Git path encoding'); }
    // eslint-disable-next-line no-control-regex -- deliberately matches control characters.
    if (!name || name.startsWith('/') || name.includes('\\') || /[\x00-\x1f\x7f]/.test(name)
      || name.split('/').some(part => !part || part === '.' || part === '..' || part.toLowerCase() === '.git' || part === '.qa-control')) {
      throw new TypeError('Unsafe Git path');
    }
    entries.push({ mode: header[0], oid: header[2], name });
    if (entries.length > fileLimit) throw new TypeError('Git tree file limit exceeded');
    offset = end + 1;
  }
  return entries;
}

async function writeExclusive(filePath, data, mode) {
  const handle = await open(filePath, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_NOFOLLOW, mode);
  try {
    await handle.writeFile(data);
    await handle.chmod(mode);
  } finally {
    await handle.close();
  }
}

export async function prepareJob({ request, sourceRoot, workspaceRoot, policy } = {}) {
  if (!exactKeys(policy, ['sourceRoot', 'workspaceRoot', 'approvedShas', 'profiles'])
    || !Array.isArray(policy.approvedShas) || !policy.approvedShas.every(value => typeof value === 'string' && shaPattern.test(value))
    || !Array.isArray(policy.profiles) || !policy.profiles.every(value => ['core', 'extended'].includes(value))) throw new TypeError('Invalid preparation policy');
  if (policy.sourceRoot !== sourceRoot || policy.workspaceRoot !== workspaceRoot) throw new TypeError('Policy root mismatch');
  const source = await verifiedRoot(sourceRoot);
  const workspace = await verifiedRoot(workspaceRoot);
  if (overlaps(source, workspace)) throw new TypeError('Source and workspace roots overlap');
  if (!exactKeys(request, ['schemaVersion', 'runId', 'sha', 'profile'])) throw new TypeError('Invalid job request keys');
  if (typeof request.runId !== 'string' || !uuidPattern.test(request.runId)
    || typeof request.sha !== 'string' || !shaPattern.test(request.sha)
    || typeof request.profile !== 'string' || !['core', 'extended'].includes(request.profile)) throw new TypeError('Invalid job request');
  const normalizedRequest = validateRequest(request, { approvedShas: policy.approvedShas, profiles: policy.profiles });
  if (!uuidPattern.test(normalizedRequest.runId) || !shaPattern.test(normalizedRequest.sha)) throw new TypeError('Invalid job request');

  const resolved = await git(source, ['rev-parse', '--verify', `${normalizedRequest.sha}^{commit}`], 1024 * 1024);
  if (resolved.stdout.toString('utf8').trim() !== normalizedRequest.sha) throw new TypeError('Commit identity mismatch');
  const treeResult = await git(source, ['ls-tree', '-rz', '--full-tree', normalizedRequest.sha], treeLimit);
  const entries = parseTree(treeResult.stdout);
  let totalBytes = 0;
  const sizes = [];
  for (const entry of entries) {
    const sizeOutput = (await git(source, ['cat-file', '-s', entry.oid], 1024)).stdout.toString('ascii').trim();
    if (!/^\d+$/.test(sizeOutput)) throw new TypeError('Invalid Git blob size');
    const size = Number(sizeOutput);
    if (!Number.isSafeInteger(size) || size > blobLimit) throw new TypeError('Git blob size limit exceeded');
    totalBytes += size;
    if (totalBytes > totalLimit) throw new TypeError('Git tree size limit exceeded');
    sizes.push(size);
  }
  const runRoot = path.join(workspace, normalizedRequest.runId);
  await mkdir(runRoot, { mode: 0o700 });
  await chmod(runRoot, 0o700);

  for (const [index, entry] of entries.entries()) {
    const blobResult = await git(source, ['cat-file', 'blob', entry.oid], blobLimit + 1);
    const contents = blobResult.stdout;
    if (contents.length !== sizes[index]) throw new TypeError('Git blob size changed during preparation');
    const destination = path.join(runRoot, ...entry.name.split('/'));
    await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    await writeExclusive(destination, contents, entry.mode === '100755' ? 0o700 : 0o600);
  }
  const requestPath = path.join(runRoot, '.qa-control', 'request.json');
  await mkdir(path.dirname(requestPath), { mode: 0o700 });
  await writeExclusive(requestPath, `${JSON.stringify(normalizedRequest)}\n`, 0o600);
  return { root: runRoot, sha: normalizedRequest.sha, requestPath };
}
