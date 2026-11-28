import { expect, test } from 'vitest';
import { runChild } from './process.js';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';

function fakeCloseSpawn(code, signal, { duplicate = false } = {}) {
  return () => {
    const child = new EventEmitter();
    child.stdout = { on() {}, setEncoding() {} };
    child.stderr = { on() {}, setEncoding() {} };
    child.kill = () => {};
    queueMicrotask(() => {
      child.emit('close', code, signal);
      if (duplicate) child.emit('close', null, 'SIGTERM');
    });
    return child;
  };
}

test.each([
  ['numeric exit 1', 1, null, 1],
  ['signal termination', null, 'SIGTERM', 1],
  ['normal exit', 0, null, 0],
])(
  'observes raw child close for %s without changing the result shape',
  async (_label, code, signal, expectedExit) => {
    const closes = [];
    const result = await runChild({
      argv: [process.execPath, '-e', ''],
      cwd: process.cwd(),
      env: {},
      timeoutMs: 1000,
      spawnImpl: fakeCloseSpawn(code, signal),
      onChildClose: close => closes.push(close),
    });
    expect(closes).toEqual([{ code, signal }]);
    expect(result.exitCode).toBe(expectedExit);
    expect(Object.keys(result).sort()).toEqual(['exitCode', 'stderr', 'stdout', 'timedOut']);
  },
);

test('calls the close observer once when a child emits close more than once', async () => {
  const closes = [];
  await runChild({
    argv: [process.execPath, '-e', ''],
    cwd: process.cwd(),
    env: {},
    timeoutMs: 1000,
    spawnImpl: fakeCloseSpawn(1, null, { duplicate: true }),
    onChildClose: close => closes.push(close),
  });
  expect(closes).toEqual([{ code: 1, signal: null }]);
});

test('observer exceptions do not prevent child settlement', async () => {
  let observed = false;
  const result = await runChild({
    argv: [process.execPath, '-e', ''],
    cwd: process.cwd(),
    env: {},
    timeoutMs: 1000,
    spawnImpl: fakeCloseSpawn(0, null),
    onChildClose: () => {
      observed = true;
      throw new Error('observer failed');
    },
  });
  expect(observed).toBe(true);
  expect(result.exitCode).toBe(0);
});

test('spawns without an observer remain supported', async () => {
  const result = await runChild({
    argv: [process.execPath, '-e', ''],
    cwd: process.cwd(),
    env: {},
    timeoutMs: 1000,
    spawnImpl: fakeCloseSpawn(0, null),
  });
  expect(result.exitCode).toBe(0);
});

test('a synchronous spawn failure does not invent a child close observation', async () => {
  let observed = false;
  const result = await runChild({
    argv: [process.execPath, '-e', ''],
    cwd: process.cwd(),
    env: {},
    timeoutMs: 1000,
    spawnImpl: () => {
      throw new Error('spawn failed');
    },
    onChildClose: () => {
      observed = true;
    },
  });
  expect(observed).toBe(false);
  expect(result).toEqual({ exitCode: null, stdout: '', stderr: 'spawn failed', timedOut: false });
});

test('child runner never invokes a shell and strips model and Cloudflare environment', async () => {
  let options;
  const spawnImpl = (_file, _args, supplied) => {
    options = supplied;
    const listeners = {};
    return {
      pid: 123,
      stdout: { on() {}, setEncoding() {} },
      stderr: { on() {}, setEncoding() {} },
      once(name, fn) {
        listeners[name] = fn;
        if (name === 'close') queueMicrotask(() => fn(0, null));
      },
      kill() {},
    };
  };
  const result = await runChild({
    argv: [process.execPath, '-e', ''],
    cwd: process.cwd(),
    env: {
      PATH: process.env.PATH,
      PLAYWRIGHT_HOST_PLATFORM_OVERRIDE: 'mac14-arm64',
      OPENAI_API_KEY: 'x',
      ANTHROPIC_API_KEY: 'x',
      CLOUDFLARE_API_TOKEN: 'x',
      CF_API_TOKEN: 'x',
    },
    timeoutMs: 1000,
    spawnImpl,
  });
  expect(options.shell).toBe(false);
  expect(options.env).not.toHaveProperty('OPENAI_API_KEY');
  expect(options.env).not.toHaveProperty('ANTHROPIC_API_KEY');
  expect(options.env).not.toHaveProperty('CLOUDFLARE_API_TOKEN');
  expect(options.env).not.toHaveProperty('CF_API_TOKEN');
  expect(options.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE).toBe('mac14-arm64');
  expect(result.exitCode).toBe(0);
});

test('timeout terminates an owned process group and preserves stdout', async () => {
  const unrelated = net.createServer();
  await new Promise(resolve => unrelated.listen(0, '127.0.0.1', resolve));
  const childCode =
    "const n=require('node:net'); const s=n.createServer(); s.listen(0,'127.0.0.1',()=>process.stdout.write('diagnostic PORT:'+s.address().port+'\\n')); process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)";
  const code = `require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(childCode)}],{stdio:['ignore','inherit','inherit']}); process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)`;
  const result = await runChild({
    argv: [process.execPath, '-e', code],
    cwd: process.cwd(),
    env: { PATH: process.env.PATH },
    timeoutMs: 2500,
    killGraceMs: 80,
  });
  expect(result.timedOut).toBe(true);
  expect(result.stdout).toContain('diagnostic');
  const childPort = Number(result.stdout.match(/PORT:(\d+)/)?.[1]);
  expect(childPort).toBeGreaterThan(0);
  const isListening = port =>
    new Promise(resolve => {
      const socket = net.createConnection({ host: '127.0.0.1', port });
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.once('error', () => resolve(false));
    });
  expect(await isListening(childPort)).toBe(false);
  expect(await isListening(unrelated.address().port)).toBe(true);
  await new Promise(resolve => unrelated.close(resolve));
});

test('abort signal terminates the owned child group promptly', async () => {
  const controller = new AbortController();
  let markReady;
  const ready = new Promise(resolve => {
    markReady = resolve;
  });
  const spawnImpl = (file, args, options) => {
    const child = spawn(file, args, options);
    child.stdout.on('data', chunk => {
      if (String(chunk).includes('started')) markReady();
    });
    return child;
  };
  const resultPromise = runChild({
    argv: [
      process.execPath,
      '-e',
      "process.stdout.write('started\\n'); process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)",
    ],
    cwd: process.cwd(),
    env: { PATH: process.env.PATH },
    timeoutMs: 10000,
    killGraceMs: 80,
    signal: controller.signal,
    spawnImpl,
  });
  await ready;
  controller.abort();
  const result = await resultPromise;
  expect(result.stdout).toContain('started');
  expect(result.timedOut).toBe(false);
});
