import { expect, test } from 'vitest';
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { canaryChromium, parseChromiumArgs, prepareChromium, prepareChromiumReuse, runChromium } from './chromium.js';
import { USERNS_EXE_SHA256 } from './apparmor-policy.js';

const runId = '00000000-0000-4000-8000-000000000001';
const sha = 'a'.repeat(40);
const isolationPaths = ['/home', '/root', '/srv/claude', '/data', '/run/docker.sock'];
const safeIsolation = { uid: 1000, method: 'lstat metadata + access(R_OK|X_OK)',
  paths: Object.fromEntries(isolationPaths.map(value => [value, false])),
  metadataVisible: Object.fromEntries(isolationPaths.map(value => [value, true])) };

async function makeReadyFixture() {
  const base = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa05-chromium-ready-')));
  const input = path.join(base, 'source'); const state = path.join(base, 'state');
  const browserRoot = path.join(state, 'browsers'); const snapshot = path.join(state, 'snapshot');
  await mkdir(input); await mkdir(state, { mode: 0o700 });
  for (const [name, contents] of Object.entries({ 'package.json': '{}', 'package-lock.json': '{}', 'wrangler.example.json': '{}' })) {
    await writeFile(path.join(input, name), contents, { mode: 0o444 });
  }
  await chmod(input, 0o555);
  const playwright = path.join(snapshot, 'node_modules/playwright'); const core = path.join(snapshot, 'node_modules/playwright-core');
  await mkdir(playwright, { recursive: true }); await mkdir(core, { recursive: true });
  await writeFile(path.join(playwright, 'package.json'), '{"version":"1.63.0"}');
  await writeFile(path.join(core, 'browsers.json'), JSON.stringify({ browsers: [
    { name: 'chromium', revision: '1234', installByDefault: true },
    { name: 'chromium-headless-shell', revision: '1234', installByDefault: true },
  ] }));
  await mkdir(path.join(browserRoot, 'chromium-1234/chrome-linux64'), { recursive: true });
  await mkdir(path.join(browserRoot, 'chromium_headless_shell-1234/chrome-headless-shell-linux64'), { recursive: true });
  const chrome = path.join(browserRoot, 'chromium-1234/chrome-linux64/chrome');
  const shell = path.join(browserRoot, 'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
  await writeFile(chrome, 'binary'); await writeFile(shell, 'binary'); await chmod(chrome, 0o555); await chmod(shell, 0o555);
  await writeFile(path.join(state, 'pilot-prepare.json'), JSON.stringify({ runId, sha, status: 'PASS' }));
  await writeFile(path.join(state, 'chromium-prepare.json'), JSON.stringify({ schemaVersion: 1, runId, sha, status: 'PASS', playwrightVersion: '1.63.0',
    chromium: [{ name: 'chromium', revision: '1234', installByDefault: true }, { name: 'chromium-headless-shell', revision: '1234', installByDefault: true }] }));
  const nativeLstat = lstat;
  const observed = {};
  const testAdapters = {
    lstat: async target => {
      const stat = await nativeLstat(target);
      return { ...stat, uid: 0, mode: stat.mode & ~0o222, isDirectory: () => stat.isDirectory(), isFile: () => stat.isFile(), isSymbolicLink: () => stat.isSymbolicLink() };
    },
    access: async (target, mode) => {
      if (mode === 2 && (target === browserRoot || target === '/browsers')) throw Object.assign(new Error('read-only'), { code: 'EACCES' });
      const fs = await import('node:fs/promises'); return fs.access(target, mode);
    },
    loadChromium: async () => ({ chromium: { launch: async options => {
      observed.launchOptionsSeen = options;
      return { version: () => '153.0.8010.12', newPage: async () => ({
        setContent: async () => {}, title: async () => 'QA05 Chromium canary', locator: () => ({ textContent: async () => 'Private browser sandbox' }),
        screenshot: async ({ path: target }) => writeFile(target, 'png'),
      }), close: async () => {} };
    } } }),
  };
  return { base, input, state, browserRoot, testAdapters, observed, cleanup: async () => { await chmod(input, 0o755); await rm(base, { recursive: true, force: true }); } };
}

test.each(['prepare-chromium', 'canary-chromium', 'run-chromium', 'prepare-chromium-reuse', 'canary-chromium-userns', 'run-chromium-userns'])('parses the fixed %s request', mode => {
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

test.each(['browserPath', 'profile', 'command', 'environment'])('refuses job-selected %s input', field => {
  expect(() => parseChromiumArgs(['--mode', 'canary-chromium-userns', '--run-id', runId, '--sha', sha, `--${field}`, '/tmp/override'])).toThrow();
});

async function makeReuseFixture({ revision = '1243', failure = null } = {}) {
  const base = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa05-reuse-')));
  const input = path.join(base, 'source'); const state = path.join(base, 'state'); const runtimeRoot = path.join(base, 'runtime');
  await mkdir(input); await mkdir(state, { mode: 0o700 });
  for (const [name, contents] of Object.entries({ 'package.json': '{}', 'package-lock.json': '{}', 'wrangler.example.json': '{}' })) await writeFile(path.join(input, name), contents, { mode: 0o444 });
  await chmod(input, 0o555);
  await mkdir(path.join(runtimeRoot, `chromium-${revision}/chrome-linux64`), { recursive: true });
  await mkdir(path.join(runtimeRoot, `chromium_headless_shell-${revision}/chrome-headless-shell-linux64`), { recursive: true });
  await writeFile(path.join(runtimeRoot, `chromium-${revision}/chrome-linux64/chrome`), 'browser');
  await writeFile(path.join(runtimeRoot, `chromium_headless_shell-${revision}/chrome-headless-shell-linux64/chrome-headless-shell`), failure === 'modified-executable' ? 'changed' : 'pinned');
  async function seal(directory) { for (const name of await readdir(directory)) { const file = path.join(directory, name); const info = await lstat(file); if (info.isDirectory()) await seal(file); else await chmod(file, 0o555); } await chmod(directory, 0o555); }
  await seal(runtimeRoot);
  if (failure === 'symlink') { const target = path.join(runtimeRoot, `chromium-${revision}/chrome-linux64/chrome`); await chmod(path.dirname(target), 0o755); await import('node:fs/promises').then(fs => fs.unlink(target)); await symlink('missing', target); }
  if (failure === 'writable') await chmod(path.join(runtimeRoot, `chromium-${revision}`), 0o755);
  if (failure === 'writable-file') await chmod(path.join(runtimeRoot, `chromium_headless_shell-${revision}/chrome-headless-shell-linux64/chrome-headless-shell`), 0o755);
  const nativeLstat = lstat;
  const parentPath = path.dirname(runtimeRoot);
  const adapters = {
    runtimeRoot,
    lstat: async target => { const stat = await nativeLstat(target); const withinRuntime = target === runtimeRoot || target.startsWith(`${runtimeRoot}${path.sep}`); const isParent = target === parentPath; const parentMode = failure === 'ancestor-0775' ? 0o775 : failure === 'ancestor-0777' ? 0o777 : 0o755; return { ...stat, uid: isParent && failure === 'ancestor-nonroot' || withinRuntime && failure === 'nonroot-runtime' ? 1001 : 0,
      mode: withinRuntime ? stat.mode : isParent ? parentMode : (stat.mode & 0o777) & ~0o022,
      isDirectory: () => failure === 'special-file' && target.endsWith('/chrome') ? false : stat.isDirectory(),
      isFile: () => failure === 'special-file' && target.endsWith('/chrome') ? false : stat.isFile(),
      isSymbolicLink: () => isParent && failure === 'ancestor-symlink' ? true : stat.isSymbolicLink() }; },
    sha256File: async target => (await readFile(target, 'utf8')) === 'pinned' ? USERNS_EXE_SHA256 : '0'.repeat(64),
  };
  async function unseal(directory) { await chmod(directory, 0o755).catch(() => {}); for (const name of await readdir(directory).catch(() => [])) { const file = path.join(directory, name); const info = await lstat(file).catch(() => null); if (info?.isDirectory()) await unseal(file); else if (info?.isFile()) await chmod(file, 0o644).catch(() => {}); } }
  return { base, input, state, adapters, cleanup: async () => { await chmod(input, 0o755); await unseal(runtimeRoot); await rm(base, { recursive: true, force: true }); } };
}

async function prepareReuseFixture(f, revision = '1243') {
  const calls = [];
  const result = await prepareChromiumReuse({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000, testAdapters: f.adapters,
    runChildImpl: async options => {
      calls.push(options);
      const playwright = path.join(options.cwd, 'node_modules/playwright'); const core = path.join(options.cwd, 'node_modules/playwright-core');
      await mkdir(playwright, { recursive: true }); await mkdir(core, { recursive: true });
      await writeFile(path.join(playwright, 'package.json'), '{"version":"1.63.0"}');
      await writeFile(path.join(core, 'browsers.json'), JSON.stringify({ browsers: [
        { name: 'chromium', revision, installByDefault: true }, { name: 'chromium-headless-shell', revision, installByDefault: true },
      ] }));
      return { exitCode: 0, timedOut: false, stdout: '', stderr: '' };
    } });
  return { result, calls };
}

test('reuse mode accepts root-owned 0755 ancestors and attests pinned runtime without browser install', async () => {
  const f = await makeReuseFixture();
  try {
    const { result, calls } = await prepareReuseFixture(f);
    expect(result.status).toBe('PASS'); expect(result.runId).toBe(runId); expect(result.sha).toBe(sha);
    expect(result.inventorySource).toBe('snapshot playwright-core/browsers.json');
    expect(calls).toHaveLength(1); expect(calls[0].argv[1]).toContain('npm-cli.js');
  } finally { await f.cleanup(); }
});

test.each([
  ['non-pinned revision', { revision: '1242' }], ['changed headless binary', { failure: 'modified-executable' }],
  ['runtime symlink', { failure: 'symlink' }], ['special runtime file', { failure: 'special-file' }], ['nonroot runtime file', { failure: 'nonroot-runtime' }],
  ['writable runtime directory', { failure: 'writable' }], ['writable runtime file', { failure: 'writable-file' }],
  ['writable 0775 ancestor', { failure: 'ancestor-0775' }], ['writable 0777 ancestor', { failure: 'ancestor-0777' }],
  ['nonroot ancestor', { failure: 'ancestor-nonroot' }], ['symlink ancestor', { failure: 'ancestor-symlink' }],
])('reuse mode blocks a %s', async (_name, options) => {
  const f = await makeReuseFixture(options);
  try { await expect(prepareReuseFixture(f)).rejects.toThrow(); }
  finally { await f.cleanup(); }
});

test.each(['wrong', 'symlink'])('reuse mode refuses an existing %s manifest without replacing it', async kind => {
  const f = await makeReuseFixture();
  const manifest = path.join(f.state, 'chromium-prepare.json'); const target = path.join(f.state, 'existing-manifest.json');
  const original = '{"runId":"old","sha":"old","status":"PASS"}';
  try {
    await writeFile(target, original);
    if (kind === 'symlink') await symlink(path.basename(target), manifest);
    else await writeFile(manifest, original);
    await expect(prepareReuseFixture(f)).rejects.toThrow();
    expect(await readFile(target, 'utf8')).toBe(original);
    if (kind === 'symlink') expect((await lstat(manifest)).isSymbolicLink()).toBe(true);
    else expect(await readFile(manifest, 'utf8')).toBe(original);
  } finally { await f.cleanup(); }
});

test('userns reuse rejects uid0 before npm or runtime inspection', async () => {
  const f = await makeReuseFixture(); let calls = 0;
  try {
    await expect(prepareChromiumReuse({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 0,
      runChildImpl: async () => { calls += 1; return { exitCode: 0, timedOut: false }; } })).rejects.toThrow(/uid0/i);
    expect(calls).toBe(0);
  } finally { await f.cleanup(); }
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

test('canary passes only with sandbox launch options and private browser environment', async () => {
  const f = await makeReadyFixture();
  try {
    const result = await canaryChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.testAdapters });
    expect(result.status).toBe('PASS');
    expect(f.observed.launchOptionsSeen.chromiumSandbox).toBe(true);
    expect(f.observed.launchOptionsSeen.env.PLAYWRIGHT_BROWSERS_PATH).toBe('/browsers');
    expect(f.observed.launchOptionsSeen.env.QA_BROWSER_CHANNEL).toBe('');
    expect(result.title).toBe('QA05 Chromium canary');
  } finally { await f.cleanup(); }
});

test.each([
  ['incomplete isolation', async () => ({ ...safeIsolation, paths: {} }), null],
  ['writable browser state copy', async () => safeIsolation, 'state'],
  ['writable browser alias', async () => safeIsolation, 'alias'],
])('%s blocks before launching Chromium', async (name, isolationProbe, writable) => {
  const f = await makeReadyFixture();
  let launches = 0;
  const adapters = { ...f.testAdapters, access: async (target, mode) => {
    if (mode === 2 && (writable === 'alias' && target === '/browsers' || writable === 'state' && target === f.browserRoot)) return;
    return f.testAdapters.access(target, mode);
  }, loadChromium: async url => {
    const loaded = await f.testAdapters.loadChromium(url);
    return { chromium: { launch: async options => { launches += 1; return loaded.chromium.launch(options); } } };
  } };
  try {
    const result = await canaryChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: isolationProbe ?? (async () => safeIsolation), testAdapters: adapters });
    expect(result.status).toBe('BLOCKED'); expect(launches).toBe(0);
  } finally { await f.cleanup(); }
});

test.each(['symlink', 'wrong-version', 'invalid-revision', 'launch-rejected'])('%s canary failure is BLOCKED', async failure => {
  const f = await makeReadyFixture();
  try {
    if (failure === 'symlink') await import('node:fs/promises').then(fs => fs.symlink('chrome-linux64/chrome', path.join(f.browserRoot, 'chromium-1234/chrome-linux64/alias')));
    if (failure === 'wrong-version') await writeFile(path.join(f.state, 'chromium-prepare.json'), JSON.stringify({ schemaVersion: 1, runId, sha, status: 'PASS', playwrightVersion: '0.0.0',
      chromium: [{ name: 'chromium', revision: '1234', installByDefault: true }, { name: 'chromium-headless-shell', revision: '1234', installByDefault: true }] }));
    if (failure === 'invalid-revision') await writeFile(path.join(f.state, 'snapshot/node_modules/playwright-core/browsers.json'), JSON.stringify({ browsers: [
      { name: 'chromium', revision: '../1234', installByDefault: true }, { name: 'chromium-headless-shell', revision: '1234', installByDefault: true },
    ] }));
    const adapters = failure === 'launch-rejected' ? { ...f.testAdapters, loadChromium: async () => ({ chromium: { launch: async options => {
      f.observed.launchOptionsSeen = options; throw new Error('Chromium sandbox launch rejected');
    } } }) } : f.testAdapters;
    const result = await canaryChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: adapters });
    expect(result.status).toBe('BLOCKED');
    if (failure !== 'launch-rejected') expect(f.observed.launchOptionsSeen).toBeUndefined();
    if (failure === 'launch-rejected') expect(f.observed.launchOptionsSeen.chromiumSandbox).toBe(true);
  } finally { await f.cleanup(); }
});

const passingBrowserReport = { result: 'PASS', browser: 'chromium', errors: [], pages: [
  { route: '/', viewport: { width: 800, height: 600 }, status: 200, heading: 'Home', smoke: true },
] };

test.each([
  ['PASS report', { exitCode: 0, timedOut: false, body: passingBrowserReport }, 'PASS'],
  ['missing report', { exitCode: 0, timedOut: false }, 'UNVERIFIED'],
  ['timed out despite PASS report', { exitCode: 0, timedOut: true, body: passingBrowserReport }, 'UNVERIFIED'],
])('site child result is %s', async (_name, child, expected) => {
  const f = await makeReadyFixture();
  try {
    await canaryChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.testAdapters });
    const result = await runChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.testAdapters,
      runChildImpl: async ({ argv }) => {
        if (child.body) await writeFile(path.join(argv.at(-1), 'report.json'), JSON.stringify(child.body));
        return { exitCode: child.exitCode, timedOut: child.timedOut, stdout: '', stderr: '' };
      } });
    expect(result.status, JSON.stringify(result)).toBe(expected);
    expect(result.scope).toBe('chromium-site-only'); expect(result.completeCore).toBe(false);
    expect(Date.parse(result.finishedAt)).toBeGreaterThanOrEqual(Date.parse(result.startedAt));
  } finally { await f.cleanup(); }
});

test('site rejects a symlinked canary marker before starting the child', async () => {
  const f = await makeReadyFixture(); let children = 0;
  try {
    await canaryChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.testAdapters });
    await import('node:fs/promises').then(fs => fs.rename(path.join(f.state, 'chromium-canary.json'), path.join(f.state, 'canary-real.json')));
    await import('node:fs/promises').then(fs => fs.symlink('canary-real.json', path.join(f.state, 'chromium-canary.json')));
    const result = await runChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.testAdapters,
      runChildImpl: async () => { children += 1; return { exitCode: 0, timedOut: false }; } });
    expect(result.status).toBe('BLOCKED'); expect(children).toBe(0);
  } finally { await f.cleanup(); }
});

test('pilot marker symlink is rejected before the browser driver loads', async () => {
  const f = await makeReadyFixture();
  try {
    await import('node:fs/promises').then(fs => fs.rename(path.join(f.state, 'pilot-prepare.json'), path.join(f.state, 'pilot-real.json')));
    await import('node:fs/promises').then(fs => fs.symlink('pilot-real.json', path.join(f.state, 'pilot-prepare.json')));
    const result = await canaryChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.testAdapters });
    expect(result.status).toBe('BLOCKED'); expect(f.observed.launchOptionsSeen).toBeUndefined();
  } finally { await f.cleanup(); }
});

test('canary from another SHA cannot start the site child', async () => {
  const f = await makeReadyFixture(); let children = 0;
  try {
    await canaryChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.testAdapters });
    const marker = JSON.parse(await readFile(path.join(f.state, 'chromium-canary.json'), 'utf8'));
    marker.sha = 'b'.repeat(40);
    await writeFile(path.join(f.state, 'chromium-canary.json'), JSON.stringify(marker));
    const result = await runChromium({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.testAdapters,
      runChildImpl: async () => { children += 1; return { exitCode: 0, timedOut: false }; } });
    expect(result.status).toBe('BLOCKED'); expect(children).toBe(0);
  } finally { await f.cleanup(); }
});

test('uid0 is blocked before the canary driver is loaded', async () => {
  let loaded = 0;
  const result = await canaryChromium({ runId, sha, uid: 0, testAdapters: { loadChromium: async () => { loaded += 1; } } });
  expect(result.status).toBe('BLOCKED'); expect(loaded).toBe(0);
});
