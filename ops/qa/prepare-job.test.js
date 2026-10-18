import { afterEach, describe, expect, test } from 'vitest';
import { chmod, lstat, mkdir, mkdtemp, readFile, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { prepareJob } from './prepare-job.js';

const exec = promisify(execFile);
const runId = '11111111-1111-4111-8111-111111111111';
const sha = 'a'.repeat(40);
let roots = [];

async function git(cwd, args) {
  return exec('/usr/bin/git', ['-C', cwd, ...args], { env: { PATH: '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0' } });
}

async function writeFixtureObject(f, name, bytes, type = 'blob') {
  const objectPath = path.join(f.root, name);
  await writeFile(objectPath, bytes);
  return (await git(f.sourceRoot, ['hash-object', '-w', '--literally', '-t', type, '--', objectPath])).stdout.trim();
}

async function commitTree(f, entries) {
  const tree = Buffer.concat(entries.flatMap(({ name, oid, mode = '100644', type = 'blob' }) => [Buffer.from(`${mode} ${name}\0`), Buffer.from(oid, 'hex')]));
  const treeOid = await writeFixtureObject(f, `.raw-tree-${Math.random().toString(16).slice(2)}`, tree, 'tree');
  return (await git(f.sourceRoot, ['commit-tree', treeOid, '-m', 'synthetic tree'])).stdout.trim();
}

async function hashFixtureBlob(f, content) {
  return writeFixtureObject(f, `.raw-blob-${Math.random().toString(16).slice(2)}`, content);
}

async function fixture() {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa-prepare-')));
  roots.push(root);
  const sourceRoot = path.join(root, 'source');
  const workspaceRoot = path.join(root, 'workspaces');
  await mkdir(sourceRoot, { mode: 0o700 });
  await mkdir(workspaceRoot, { mode: 0o700 });
  await git(sourceRoot, ['init', '-q']);
  await git(sourceRoot, ['config', 'user.name', 'Fixture']);
  await git(sourceRoot, ['config', 'user.email', 'fixture@example.invalid']);
  await writeFile(path.join(sourceRoot, 'file.txt'), 'approved bytes\n', { mode: 0o600 });
  await writeFile(path.join(sourceRoot, 'script.sh'), '#!/bin/sh\nexit 0\n', { mode: 0o700 });
  await chmod(path.join(sourceRoot, 'script.sh'), 0o700);
  await git(sourceRoot, ['add', 'file.txt', 'script.sh']);
  await git(sourceRoot, ['commit', '-qm', 'fixture']);
  const commit = (await git(sourceRoot, ['rev-parse', 'HEAD'])).stdout.trim();
  const request = { schemaVersion: 1, runId, sha: commit, profile: 'core' };
  const policy = { sourceRoot, workspaceRoot, approvedShas: [commit], profiles: ['core'] };
  return { root, sourceRoot, workspaceRoot, request, policy, commit };
}

afterEach(async () => {
  await Promise.all(roots.map(root => rm(root, { recursive: true, force: true })));
  roots = [];
});

describe('prepareJob', () => {
  test('materializes byte-exact approved Git blobs and executable mode, excluding dirty files', async () => {
    const f = await fixture();
    await writeFile(path.join(f.sourceRoot, 'file.txt'), 'dirty working tree\n');
    await writeFile(path.join(f.sourceRoot, 'untracked.txt'), 'must not appear');
    const result = await prepareJob(f);
    expect(await readFile(path.join(result.root, 'file.txt'), 'utf8')).toBe('approved bytes\n');
    expect((await lstat(path.join(result.root, 'script.sh'))).mode & 0o777).toBe(0o700);
    expect(await lstat(path.join(result.root, 'file.txt')).then(stat => stat.mode & 0o777)).toBe(0o600);
    await expect(readFile(path.join(result.root, 'untracked.txt'))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(result).toEqual({ root: path.join(f.workspaceRoot, runId), sha: f.commit, requestPath: path.join(f.workspaceRoot, runId, '.qa-control', 'request.json') });
    expect(JSON.parse(await readFile(result.requestPath, 'utf8'))).toEqual(f.request);
  });

  test('rejects unapproved or extra request data before creating a run directory', async () => {
    const f = await fixture();
    await expect(prepareJob({ ...f, request: { ...f.request, path: '/tmp/evil' } })).rejects.toThrow();
    await expect(prepareJob({ ...f, request: { ...f.request, sha: 'b'.repeat(40) } })).rejects.toThrow();
    await expect(prepareJob({ ...f, request: { ...f.request, profile: 'extended' } })).rejects.toThrow();
    await expect(prepareJob({ ...f, request: { ...f.request, runId: 'invalid' } })).rejects.toThrow();
    await expect(prepareJob({ ...f, request: { ...f.request, profile: 'admin' }, policy: { ...f.policy, profiles: ['core', 'admin'] } })).rejects.toThrow();
    await expect(prepareJob({ ...f, sourceRoot: f.root, policy: { ...f.policy, sourceRoot: f.root } })).rejects.toThrow();
    await expect(prepareJob({ ...f, policy: { ...f.policy, injectedPath: '/tmp/evil' } })).rejects.toThrow();
    const alternateWorkspace = path.join(f.root, 'alternate-workspaces');
    await mkdir(alternateWorkspace, { mode: 0o700 });
    await expect(prepareJob({ ...f, workspaceRoot: alternateWorkspace })).rejects.toThrow();
    await expect(lstat(path.join(f.workspaceRoot, runId))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  test('rejects inherited request keys and arrays before allocating a run directory', async () => {
    const f = await fixture();
    const inherited = Object.assign(Object.create({ schemaVersion: 1 }), { runId, sha: f.commit, profile: 'core' });
    const arrayRequest = [];
    Object.assign(arrayRequest, { schemaVersion: 1, runId, sha: f.commit, profile: 'core' });
    await expect(prepareJob({ ...f, request: inherited })).rejects.toThrow();
    await expect(prepareJob({ ...f, request: arrayRequest })).rejects.toThrow();
    await expect(lstat(path.join(f.workspaceRoot, runId))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  test('ignores inherited Git directory, config, trace, home, and credential environment', async () => {
    const f = await fixture();
    const tracePath = path.join(f.root, 'inherited-git-trace.log');
    const keys = ['GIT_DIR', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0', 'GIT_TRACE_SETUP', 'HOME', 'GITHUB_TOKEN'];
    const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
    try {
      process.env.GIT_DIR = path.join(f.root, 'nonexistent-repository');
      process.env.GIT_CONFIG_COUNT = '1';
      process.env.GIT_CONFIG_KEY_0 = 'core.fsmonitor';
      process.env.GIT_CONFIG_VALUE_0 = 'echo hostile-config';
      process.env.GIT_TRACE_SETUP = tracePath;
      process.env.HOME = path.join(f.root, 'hostile-home');
      process.env.GITHUB_TOKEN = 'fixture-secret';
      const result = await prepareJob(f);
      expect(await readFile(path.join(result.root, 'file.txt'), 'utf8')).toBe('approved bytes\n');
      await expect(lstat(tracePath)).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      for (const key of keys) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    }
  });

  test('does not lazy-fetch a missing promisor blob through a local remote', async () => {
    const f = await fixture();
    const blob = (await git(f.sourceRoot, ['rev-parse', `${f.commit}:file.txt`])).stdout.trim();
    const mirror = path.join(f.root, 'local-promisor-mirror.git');
    await exec('/usr/bin/git', ['clone', '-q', '--bare', f.sourceRoot, mirror], { env: { PATH: '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' } });
    await git(f.sourceRoot, ['config', 'extensions.partialClone', 'origin']);
    await git(f.sourceRoot, ['config', 'remote.origin.url', `file://${mirror}`]);
    await git(f.sourceRoot, ['config', 'remote.origin.promisor', 'true']);
    await unlink(path.join(f.sourceRoot, '.git', 'objects', blob.slice(0, 2), blob.slice(2)));
    await expect(prepareJob(f)).rejects.toThrow();
  });

  test('leaves an existing run directory and report untouched', async () => {
    const f = await fixture();
    const runRoot = path.join(f.workspaceRoot, runId);
    await mkdir(runRoot);
    await writeFile(path.join(runRoot, 'report.md'), 'preserve');
    await expect(prepareJob(f)).rejects.toThrow();
    expect(await readFile(path.join(runRoot, 'report.md'), 'utf8')).toBe('preserve');
  });

  test('allows only one concurrent allocation for a run UUID', async () => {
    const f = await fixture();
    const results = await Promise.allSettled([prepareJob(f), prepareJob(f)]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(result => result.status === 'rejected')).toHaveLength(1);
  });

  test('rejects source and workspace aliases or containment overlap', async () => {
    const f = await fixture();
    await expect(prepareJob({ ...f, workspaceRoot: f.sourceRoot, policy: { ...f.policy, workspaceRoot: f.sourceRoot } })).rejects.toThrow();
    await expect(prepareJob({ ...f, workspaceRoot: path.dirname(f.sourceRoot), policy: { ...f.policy, workspaceRoot: path.dirname(f.sourceRoot) } })).rejects.toThrow();
  });

  test('rejects symlink roots and Git symlink, gitlink, traversal, or control-character entries', async () => {
    const f = await fixture();
    const linkedWorkspace = path.join(f.root, 'linked-workspaces');
    await symlink(f.workspaceRoot, linkedWorkspace);
    await expect(prepareJob({ ...f, workspaceRoot: linkedWorkspace, policy: { ...f.policy, workspaceRoot: linkedWorkspace } })).rejects.toThrow();

    await symlink('file.txt', path.join(f.sourceRoot, 'link'));
    await git(f.sourceRoot, ['add', 'link']);
    await git(f.sourceRoot, ['commit', '-qm', 'symlink']);
    const symlinkSha = (await git(f.sourceRoot, ['rev-parse', 'HEAD'])).stdout.trim();
    await expect(prepareJob({ ...f, request: { ...f.request, sha: symlinkSha }, policy: { ...f.policy, approvedShas: [symlinkSha] } })).rejects.toThrow();

    await git(f.sourceRoot, ['rm', '-q', 'link']);
    await git(f.sourceRoot, ['update-index', '--add', '--cacheinfo', `160000,${f.commit},submodule`]);
    await git(f.sourceRoot, ['commit', '-qm', 'gitlink']);
    const gitlinkSha = (await git(f.sourceRoot, ['rev-parse', 'HEAD'])).stdout.trim();
    await expect(prepareJob({ ...f, request: { ...f.request, sha: gitlinkSha }, policy: { ...f.policy, approvedShas: [gitlinkSha] } })).rejects.toThrow();

    await git(f.sourceRoot, ['update-index', '--force-remove', 'submodule']);
    await writeFile(path.join(f.sourceRoot, 'bad\nname'), 'unsafe path');
    await git(f.sourceRoot, ['add', '--', 'bad\nname']);
    await git(f.sourceRoot, ['commit', '-qm', 'control filename']);
    const hostilePathSha = (await git(f.sourceRoot, ['rev-parse', 'HEAD'])).stdout.trim();
    await expect(prepareJob({ ...f, request: { ...f.request, sha: hostilePathSha }, policy: { ...f.policy, approvedShas: [hostilePathSha] } })).rejects.toThrow();

    const blob = await hashFixtureBlob(f, 'traversal target');
    const traversalSha = await commitTree(f, [{ name: '../escape', oid: blob }]);
    await expect(prepareJob({ ...f, request: { ...f.request, sha: traversalSha }, policy: { ...f.policy, approvedShas: [traversalSha] } })).rejects.toThrow();

    const collisionSha = await commitTree(f, [{ name: '.qa-control', oid: blob }]);
    await expect(prepareJob({ ...f, request: { ...f.request, sha: collisionSha }, policy: { ...f.policy, approvedShas: [collisionSha] } })).rejects.toThrow();
  }, 30_000);

  test('rejects the total materialized-byte limit before writing the over-limit blob', async () => {
    const f = await fixture();
    const blob = Buffer.alloc(8 * 1024 * 1024, 0x61);
    const oid = await hashFixtureBlob(f, blob);
    const entries = Array.from({ length: 13 }, (_, index) => ({ name: `large-${String(index).padStart(2, '0')}.bin`, oid }));
    const commit = await commitTree(f, entries);
    const request = { ...f.request, sha: commit };
    const policy = { ...f.policy, approvedShas: [commit] };
    await expect(prepareJob({ ...f, request, policy })).rejects.toThrow('Git tree size limit exceeded');
    await expect(lstat(path.join(f.workspaceRoot, runId))).rejects.toMatchObject({ code: 'ENOENT' });
  }, 30_000);

  test('rejects a blob larger than 8 MiB during preflight without allocating a run directory', async () => {
    const f = await fixture();
    const oid = await hashFixtureBlob(f, Buffer.alloc(8 * 1024 * 1024 + 1, 0x62));
    const commit = await commitTree(f, [{ name: 'over-limit.bin', oid }]);
    const request = { ...f.request, sha: commit };
    const policy = { ...f.policy, approvedShas: [commit] };
    await expect(prepareJob({ ...f, request, policy })).rejects.toThrow('Git blob size limit exceeded');
    await expect(lstat(path.join(f.workspaceRoot, runId))).rejects.toMatchObject({ code: 'ENOENT' });
  }, 30_000);

  test('rejects more than 10000 tree entries before allocating a run directory', async () => {
    const f = await fixture();
    const oid = (await git(f.sourceRoot, ['rev-parse', `${f.commit}:file.txt`])).stdout.trim();
    const entries = Array.from({ length: 10_001 }, (_, index) => ({ name: `item-${String(index).padStart(5, '0')}`, oid }));
    const commit = await commitTree(f, entries);
    const request = { ...f.request, sha: commit };
    const policy = { ...f.policy, approvedShas: [commit] };
    await expect(prepareJob({ ...f, request, policy })).rejects.toThrow('Git tree file limit exceeded');
    await expect(lstat(path.join(f.workspaceRoot, runId))).rejects.toMatchObject({ code: 'ENOENT' });
  }, 30_000);

  test('keeps a failed partial allocation quarantined and refuses reuse', async () => {
    const f = await fixture();
    const oid = await hashFixtureBlob(f, 'partial file collision');
    const childTreeOid = await writeFixtureObject(f, '.raw-child-tree', Buffer.concat([Buffer.from('100644 child\0'), Buffer.from(oid, 'hex')]), 'tree');
    const commit = await commitTree(f, [{ name: 'collision', oid }, { name: 'collision', oid: childTreeOid, mode: '040000', type: 'tree' }]);
    const request = { ...f.request, sha: commit };
    const policy = { ...f.policy, approvedShas: [commit] };
    await expect(prepareJob({ ...f, request, policy })).rejects.toThrow();
    const runRoot = path.join(f.workspaceRoot, runId);
    expect((await lstat(runRoot)).isDirectory()).toBe(true);
    await expect(prepareJob({ ...f, request, policy })).rejects.toThrow();
  });
});
