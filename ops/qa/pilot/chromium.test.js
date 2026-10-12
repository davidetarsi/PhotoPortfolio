import { expect, test } from 'vitest';
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { canaryChromium, parseChromiumArgs, prepareChromium, runChromium } from './chromium.js';

const runId = '00000000-0000-4000-8000-000000000001';
const sha = 'a'.repeat(40);

test.each(['prepare-chromium', 'canary-chromium', 'run-chromium'])('parses the fixed %s request', mode => {
  expect(parseChromiumArgs(['--mode', mode, '--run-id', runId, '--sha', sha]))
    .toEqual({ mode, runId, sha });
});

test.each([
  [['--mode', 'run', '--run-id', runId, '--sha', sha]],
  [['--mode', 'run-chromium', '--run-id', runId, '--sha', sha, '--extra', 'x']],
  [['--mode', 'run-chromium', '--run-id', runId, '--sha', 'not-a-sha']],
  [[1, '--mode', 'run-chromium', '--run-id', runId, '--sha', sha]],
])('rejects malformed or unapproved chromium CLI input: %j', args => {
  expect(() => parseChromiumArgs(args)).toThrow();
});

test('downloads only lockfile Playwright Chromium into private browser state', async () => {
  const base = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa05-chromium-')));
  const input = path.join(base, 'source'); const state = path.join(base, 'state');
  await mkdir(input); await mkdir(state, { mode: 0o700 });
  await writeFile(path.join(input, 'package.json'), '{"devDependencies":{"playwright":"1.63.0"}}');
  await writeFile(path.join(input, 'package-lock.json'), '{}');
  await writeFile(path.join(input, 'wrangler.example.json'), '{}');
  async function seal(directory) {
    for (const name of await readdir(directory)) {
      const file = path.join(directory, name); const stat = await lstat(file);
      if (stat.isDirectory()) await seal(file); else await chmod(file, 0o444);
    }
    await chmod(directory, 0o555);
  }
  async function unseal(directory) {
    await chmod(directory, 0o755);
    for (const name of await readdir(directory)) {
      const file = path.join(directory, name); const stat = await lstat(file);
      if (stat.isDirectory()) await unseal(file); else await chmod(file, 0o644);
    }
  }
  await seal(input);
  const calls = [];
  try {
    const result = await prepareChromium({ runId, sha, inputRoot: input, stateRoot: state, uid: 1000,
      runChildImpl: async options => {
        calls.push(options);
        if (options.argv[1]?.includes('npm-cli.js')) {
          const playwright = path.join(options.cwd, 'node_modules/playwright'); const core = path.join(options.cwd, 'node_modules/playwright-core');
          await mkdir(playwright, { recursive: true }); await mkdir(core, { recursive: true });
          await writeFile(path.join(playwright, 'package.json'), '{"version":"1.63.0"}');
          await writeFile(path.join(playwright, 'cli.js'), '');
          await writeFile(path.join(core, 'browsers.json'), JSON.stringify({ browsers: [
            { name: 'chromium', revision: '1234', installByDefault: true },
            { name: 'chromium-headless-shell', revision: '1234', installByDefault: true },
          ] }));
        } else if (options.argv[1]?.includes('/playwright/cli.js')) {
          await mkdir(path.join(options.env.PLAYWRIGHT_BROWSERS_PATH, 'chromium-1234/chrome-linux64'), { recursive: true });
          await mkdir(path.join(options.env.PLAYWRIGHT_BROWSERS_PATH, 'chromium_headless_shell-1234/chrome-headless-shell-linux64'), { recursive: true });
          await writeFile(path.join(options.env.PLAYWRIGHT_BROWSERS_PATH, 'chromium-1234/chrome-linux64/chrome'), 'bin');
          await writeFile(path.join(options.env.PLAYWRIGHT_BROWSERS_PATH, 'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell'), 'bin');
        }
        return { exitCode: 0, timedOut: false, stdout: '', stderr: '' };
      } });
    expect(result.status).toBe('PASS');
    expect(calls).toHaveLength(2);
    expect(calls[1].argv.slice(2)).toEqual(['install', 'chromium', '--no-remove', '--no-progress']);
    expect(calls[1].env.PLAYWRIGHT_BROWSERS_PATH).toBe(path.join(state, 'browsers'));
    expect(calls[1].env.HOME).toBe(path.join(state, 'home'));
    expect(calls[1].env.TMPDIR).toBe(path.join(state, 'tmp'));
    expect(Object.keys(calls[1].env)).not.toContain('CLOUDFLARE_API_TOKEN');
    expect(JSON.parse(await readFile(path.join(state, 'chromium-prepare.json'), 'utf8')).chromium).toHaveLength(2);
  } finally { await unseal(input); await rm(base, { recursive: true, force: true }); }
});

test('a blocked canary cannot start the site child', async () => {
  const base = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa05-canary-gate-')));
  const input = path.join(base, 'source'); const state = path.join(base, 'state');
  await mkdir(input); await mkdir(state, { mode: 0o700 }); await mkdir(path.join(state, 'snapshot'));
  for (const [name, contents] of Object.entries({ 'package.json': '{}', 'package-lock.json': '{}', 'wrangler.example.json': '{}' })) {
    await writeFile(path.join(input, name), contents, { mode: 0o444 });
  }
  await chmod(input, 0o555);
  await writeFile(path.join(state, 'pilot-prepare.json'), JSON.stringify({ runId, sha, status: 'PASS' }));
  let children = 0;
  try {
    const canary = await canaryChromium({ runId, sha, inputRoot: input, stateRoot: state, uid: 1000 });
    expect(canary.status).toBe('BLOCKED');
    const site = await runChromium({ runId, sha, inputRoot: input, stateRoot: state, uid: 1000,
      runChildImpl: async () => { children += 1; return { exitCode: 0, timedOut: false }; } });
    expect(site.status).toBe('BLOCKED');
    expect(children).toBe(0);
    expect(JSON.parse(await readFile(path.join(state, 'chromium-canary.json'), 'utf8')).status).toBe('BLOCKED');
  } finally { await chmod(input, 0o755); await rm(base, { recursive: true, force: true }); }
});
