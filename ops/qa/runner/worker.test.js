import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { assertWorkerBoundary, buildPrepareCommand, parseWorkerArgs, runWorker } from './worker.js';

describe('trusted QA worker', () => {
  it('accepts only a fixed prepare or test phase', () => {
    expect(parseWorkerArgs(['--phase', 'prepare'])).toBe('prepare');
    expect(parseWorkerArgs(['--phase', 'test'])).toBe('test');
    for (const args of [[], ['--phase', 'test', '--request', '/tmp/x'], ['--phase', 'other'], ['--request', '/request.json']]) expect(() => parseWorkerArgs(args)).toThrow();
  });

  it('builds a pinned npm command with fixed argv and an allowlisted environment', () => {
    const command = buildPrepareCommand();
    expect(command).toMatchObject({
      argv: ['/opt/portfolio-qa/runtime/bin/node', '/opt/portfolio-qa/runtime/lib/node_modules/npm/bin/npm-cli.js', 'ci', '--ignore-scripts', '--cache', '/qa-cache', '--userconfig', '/dev/null', '--globalconfig', '/dev/null'],
      cwd: '/workspace', timeoutMs: 20 * 60 * 1000,
    });
    expect(command.env.PATH.startsWith('/opt/portfolio-qa/runtime/bin:')).toBe(true);
    expect(Object.keys(command.env).sort()).toEqual(['CI', 'HOME', 'LANG', 'LC_ALL', 'PATH', 'TEMP', 'TMP', 'TMPDIR']);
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

  it('has no import-time child or signal side effects', async () => {
    const moduleUrl = pathToFileURL(path.resolve('ops/qa/runner/worker.js')).href;
    const source = `const before = { int: process.listenerCount('SIGINT'), term: process.listenerCount('SIGTERM') }; await import(${JSON.stringify(moduleUrl)}); console.log(JSON.stringify({ int: process.listenerCount('SIGINT') - before.int, term: process.listenerCount('SIGTERM') - before.term }));`;
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', source], { cwd: process.cwd(), encoding: 'utf8', env: { PATH: process.env.PATH ?? '/usr/bin:/bin' } });
    expect(JSON.parse(output.trim())).toEqual({ int: 0, term: 0 });
  });
});
