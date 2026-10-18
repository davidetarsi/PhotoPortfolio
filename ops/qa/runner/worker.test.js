import { describe, expect, it } from 'vitest';
import { constants as fsConstants } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { assertWorkerBoundary, buildPrepareCommand, parseWorkerArgs, readProtectedRelease, runWorker, waitForReleaseBarrier } from './worker.js';

const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' };
const releaseText = JSON.stringify({ schemaVersion: 1, runId: request.runId, sha: request.sha, phase: 'prepare' });
function fakeGateFs(content = releaseText, changes = {}) {
  const file = '/gate/release.json';
  const safeDirectory = { uid: 0, mode: 0o40755, isDirectory: () => true, isSymbolicLink: () => false };
  const safeFile = { uid: 0, mode: 0o100444, nlink: 1, size: Buffer.byteLength(content), dev: 1, ino: 2, mtimeMs: 3, ctimeMs: 4, isFile: () => true, isSymbolicLink: () => false };
  let fileStats = 0;
  let handleStats = 0;
  let cursor = 0;
  const calls = [];
  return {
    calls,
    async lstat(target) {
      calls.push(['lstat', target]);
      if (target === file) return fileStats++ === 0 ? { ...safeFile, ...changes.file } : { ...safeFile, ...changes.currentFile };
      if (target === '/gate') return { ...safeDirectory, ...changes.gate };
      if (target === '/') return { ...safeDirectory, ...changes.root };
      throw new Error(`unexpected path: ${target}`);
    },
    async realpath(target) { calls.push(['realpath', target]); return target; },
    async open(target, flags) {
      calls.push(['open', target, flags]);
      return {
        async stat() { handleStats++; return { ...safeFile, ...(handleStats === 1 ? changes.opened : changes.afterHandle) }; },
        async read(buffer, bufferOffset, length, position) {
          const bytes = Buffer.from(content);
          const count = Math.max(0, Math.min(length, bytes.length - position));
          bytes.copy(buffer, bufferOffset, position, position + count);
          cursor += count;
          return { bytesRead: count };
        },
        async close() { calls.push(['close']); },
      };
    },
    async absentFile(target) { if (target !== file) throw new Error('unexpected absent path'); const error = new Error('missing'); error.code = 'ENOENT'; throw error; },
  };
}

describe('trusted QA worker', () => {
  it('accepts only a fixed prepare or test phase', () => {
    expect(parseWorkerArgs(['--phase', 'prepare'])).toBe('prepare');
    expect(parseWorkerArgs(['--phase', 'test'])).toBe('test');
    for (const args of [[], ['--phase', 'test', '--request', '/tmp/x'], ['--phase', 'other'], ['--request', '/request.json']]) expect(() => parseWorkerArgs(args)).toThrow();
  });

  it('builds a pinned npm command with fixed argv and an allowlisted environment', () => {
    const command = buildPrepareCommand();
    expect(command).toMatchObject({
      argv: ['/opt/portfolio-qa/runtime/bin/node', '/opt/portfolio-qa/runtime/lib/node_modules/npm/bin/npm-cli.js', 'ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--cache', '/qa-cache', '--userconfig', '/dev/null', '--globalconfig', '/dev/null'],
      cwd: '/workspace', timeoutMs: 20 * 60 * 1000,
    });
    expect(command.env.PATH.startsWith('/opt/portfolio-qa/runtime/bin:')).toBe(true);
    expect(Object.keys(command.env).sort()).toEqual(['CI', 'HOME', 'LANG', 'LC_ALL', 'PATH', 'TEMP', 'TMP', 'TMPDIR']);
    expect(command.argv).toContain('--offline');
    expect(command.argv).toContain('--no-audit');
    expect(command.argv).toContain('--no-fund');
    expect(command.argv.some(arg => /registry|prefer-online|fetch-timeout/i.test(arg))).toBe(false);
    expect(JSON.stringify(command)).not.toMatch(/TOKEN|SECRET|PASSWORD|KEY/i);
  });

  it('refuses execution outside the fixed non-root job boundary', async () => {
    const original = process.argv;
    try {
      process.argv = [process.execPath, '/opt/portfolio-qa/controller/worker.js', '--phase', 'test'];
      await expect(runWorker()).rejects.toThrow(/UID 0|fixed \/workspace/);
    } finally { process.argv = original; }
  });

  it('rejects UID 0 and any cwd other than /workspace', () => {
    expect(() => assertWorkerBoundary({ uid: 0, cwd: '/workspace' })).toThrow(/UID 0/);
    expect(() => assertWorkerBoundary({ uid: 1000, cwd: '/tmp' })).toThrow(/fixed \/workspace/);
    expect(() => assertWorkerBoundary({ uid: 1000, cwd: '/workspace' })).not.toThrow();
  });

  it('waits for an exact release record before entering either phase', async () => {
    const fs = fakeGateFs();
    let now = 0;
    await expect(waitForReleaseBarrier({ request, phase: 'prepare' }, {
      fs,
      now() { return now; }, async sleep(ms) { now += ms; },
    })).resolves.toBeUndefined();
    expect(fs.calls).toContainEqual(['open', '/gate/release.json', fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW]);
  });

  it('uses the fixed-path production reader with protected metadata and a stable bounded read', async () => {
    const fs = fakeGateFs();
    await expect(readProtectedRelease(fs)).resolves.toBe(releaseText);
    expect(fs.calls.filter(call => call[0] === 'lstat').map(call => call[1])).toEqual(['/gate', '/', '/gate/release.json', '/gate/release.json']);
    expect(fs.calls).toContainEqual(['open', '/gate/release.json', fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW]);
  });

  it.each([
    ['non-root file owner', { file: { uid: 1000 } }],
    ['writable file mode', { file: { mode: 0o100644 } }],
    ['hard link', { file: { nlink: 2 } }],
    ['symlink', { file: { isFile: () => false, isSymbolicLink: () => true } }],
    ['oversized file', { file: { size: 4097 } }],
    ['writable ancestor', { gate: { mode: 0o40777 } }],
    ['non-root ancestor', { gate: { uid: 1000 } }],
    ['changed inode on open', { opened: { ino: 99 } }],
    ['changed bytes during read', { afterHandle: { mtimeMs: 100 } }],
    ['replaced path during read', { currentFile: { ino: 99 } }],
  ])('rejects unsafe release-reader metadata: %s', async (_label, changes) => {
    await expect(readProtectedRelease(fakeGateFs(releaseText, changes))).rejects.toThrow();
  });

  it.each([
    ['wrong run', { runId: '00000000-0000-4000-8000-000000000002' }],
    ['wrong SHA', { sha: 'b'.repeat(40) }],
    ['wrong phase', { phase: 'test' }],
    ['extra fields', { ready: true }],
  ])('rejects a mismatched barrier record: %s', async (_label, override) => {
    const release = { schemaVersion: 1, runId: request.runId, sha: request.sha, phase: 'prepare', ...override };
    await expect(waitForReleaseBarrier({ request, phase: 'prepare' }, { fs: fakeGateFs(JSON.stringify(release)) })).rejects.toThrow();
  });

  it('fails closed when the release barrier is not published within its bound', async () => {
    let now = 0;
    const fs = fakeGateFs();
    const lstat = fs.lstat.bind(fs);
    fs.lstat = async target => {
      if (target === '/gate/release.json') { const error = new Error('missing'); error.code = 'ENOENT'; throw error; }
      return lstat(target);
    };
    await expect(waitForReleaseBarrier({ request, phase: 'test' }, {
      fs,
      now() { return now; }, async sleep(ms) { now += ms; },
    })).rejects.toThrow(/release barrier/i);
  });

  it('has no import-time child or signal side effects', async () => {
    const moduleUrl = pathToFileURL(path.resolve('ops/qa/runner/worker.js')).href;
    const source = `const before = { int: process.listenerCount('SIGINT'), term: process.listenerCount('SIGTERM') }; await import(${JSON.stringify(moduleUrl)}); console.log(JSON.stringify({ int: process.listenerCount('SIGINT') - before.int, term: process.listenerCount('SIGTERM') - before.term }));`;
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', source], { cwd: process.cwd(), encoding: 'utf8', env: { PATH: process.env.PATH ?? '/usr/bin:/bin' } });
    expect(JSON.parse(output.trim())).toEqual({ int: 0, term: 0 });
  });
});
