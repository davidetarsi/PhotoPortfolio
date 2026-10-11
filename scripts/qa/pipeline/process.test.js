import { expect, test } from 'vitest';
import { runChild } from './process.js';
import net from 'node:net';
import { spawn } from 'node:child_process';

test('child runner never invokes a shell and strips model and Cloudflare environment', async () => {
  let options;
  const spawnImpl = (_file, _args, supplied) => {
    options = supplied;
    const listeners = {};
    return { pid: 123, stdout: { on() {}, setEncoding() {} }, stderr: { on() {}, setEncoding() {} }, once(name, fn) { listeners[name] = fn; if (name === 'close') queueMicrotask(() => fn(0, null)); }, kill() {} };
  };
  const result = await runChild({ argv: [process.execPath, '-e', ''], cwd: process.cwd(), env: { PATH: process.env.PATH, PLAYWRIGHT_HOST_PLATFORM_OVERRIDE: 'mac14-arm64', OPENAI_API_KEY: 'x', ANTHROPIC_API_KEY: 'x', CLOUDFLARE_API_TOKEN: 'x', CF_API_TOKEN: 'x' }, timeoutMs: 1000, spawnImpl });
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
  const childCode = "const n=require('node:net'); const s=n.createServer(); s.listen(0,'127.0.0.1',()=>process.stdout.write('diagnostic PORT:'+s.address().port+'\\n')); process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)";
  const code = `require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(childCode)}],{stdio:['ignore','inherit','inherit']}); process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)`;
  const result = await runChild({ argv: [process.execPath, '-e', code], cwd: process.cwd(), env: { PATH: process.env.PATH }, timeoutMs: 2500, killGraceMs: 80 });
  expect(result.timedOut).toBe(true);
  expect(result.stdout).toContain('diagnostic');
  const childPort = Number(result.stdout.match(/PORT:(\d+)/)?.[1]);
  expect(childPort).toBeGreaterThan(0);
  const isListening = port => new Promise(resolve => { const socket = net.createConnection({ host: '127.0.0.1', port }); socket.once('connect', () => { socket.destroy(); resolve(true); }); socket.once('error', () => resolve(false)); });
  expect(await isListening(childPort)).toBe(false);
  expect(await isListening(unrelated.address().port)).toBe(true);
  await new Promise(resolve => unrelated.close(resolve));
});

test('abort signal terminates the owned child group promptly', async () => {
  const controller = new AbortController();
  let markReady;
  const ready = new Promise(resolve => { markReady = resolve; });
  const spawnImpl = (file, args, options) => {
    const child = spawn(file, args, options);
    child.stdout.on('data', chunk => { if (String(chunk).includes('started')) markReady(); });
    return child;
  };
  const resultPromise = runChild({ argv: [process.execPath, '-e', "process.stdout.write('started\\n'); process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)"], cwd: process.cwd(), env: { PATH: process.env.PATH }, timeoutMs: 10000, killGraceMs: 80, signal: controller.signal, spawnImpl });
  await ready;
  controller.abort();
  const result = await resultPromise;
  expect(result.stdout).toContain('started');
  expect(result.timedOut).toBe(false);
});
