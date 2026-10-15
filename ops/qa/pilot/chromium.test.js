import { expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import { chmod, chown, lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { canaryChromium, canaryChromiumUserns, parseChromiumArgs, prepareChromium, prepareChromiumReuse, readSealedChromiumJson, runChromium, runChromiumUserns, validateChromiumUsernsEvidence } from './chromium.js';
import { USERNS_EXE_SHA256 } from './apparmor-policy.js';
import { renderUsernsProfile, USERNS_PROFILE, USERNS_BROWSER_ROOT } from './apparmor-policy.js';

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
  await chmod(path.join(state, 'chromium-prepare.json'), 0o444);
  const nativeLstat = lstat;
  const fixtureOpen = async (target, flags) => {
    const handle = await open(target, flags);
    return { stat: async () => {
      const stat = await handle.stat();
      return { ...stat, uid: 0, isFile: () => stat.isFile() };
    }, readFile: (...args) => handle.readFile(...args), close: () => handle.close() };
  };
  const observed = {};
  const testAdapters = {
    open: fixtureOpen,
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
  const fixtureOpen = async (target, flags) => {
    const handle = await open(target, flags);
    return { stat: async () => {
      const stat = await handle.stat();
      return { ...stat, uid: 0, isFile: () => stat.isFile() };
    }, readFile: (...args) => handle.readFile(...args), close: () => handle.close() };
  };
  const parentPath = path.dirname(runtimeRoot);
  const adapters = {
    open: fixtureOpen,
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
  await chmod(path.join(f.state, 'chromium-prepare.json'), 0o444);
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

test('userns evidence rejects old render-only canaries and mismatched identity or incomplete observations', () => {
  const canary = { schemaVersion: 1, status: 'PASS', scope: 'chromium-render-canary-only', engine: 'chromium', version: '153.0.8010.12',
    title: 'QA05 Chromium canary', heading: 'Private browser sandbox', observationWindowMs: 8000, runtimePath: USERNS_BROWSER_ROOT, runId, sha, treeDigest: 'b'.repeat(64),
    executableSha256: USERNS_EXE_SHA256, expectedProfile: USERNS_PROFILE, expectedPolicySha256: createHash('sha256').update(renderUsernsProfile()).digest('hex'),
    unitInvocationId: 'd'.repeat(32), startedAt: '2026-10-13T10:00:00.000Z', finishedAt: '2026-10-13T10:00:08.000Z' };
  const evidence = { schemaVersion: 1, runId, sha, treeDigest: canary.treeDigest, executableSha256: USERNS_EXE_SHA256,
    profile: USERNS_PROFILE, policySha256: canary.expectedPolicySha256, unitInvocationId: canary.unitInvocationId,
    observedAt: '2026-10-13T10:00:04.000Z', browserProfileMatched: true, nodeProfileExcluded: true,
    rendererUsernsSeparated: true, rendererSeccomp: 2, rendererNoNewPrivs: 1,
    privateNetworkVerified: true, protectedPathsVerified: true, profileStillLoaded: true };
  expect(validateChromiumUsernsEvidence(evidence, canary, { runId, sha })).toMatchObject({ status: 'PASS' });
  expect(() => validateChromiumUsernsEvidence(evidence, { ...canary, status: 'BLOCKED' }, { runId, sha })).toThrow();
  expect(() => validateChromiumUsernsEvidence({ ...evidence, sha: 'e'.repeat(40) }, canary, { runId, sha })).toThrow();
  expect(() => validateChromiumUsernsEvidence({ ...evidence, rendererSeccomp: 0 }, canary, { runId, sha })).toThrow();
  expect(() => validateChromiumUsernsEvidence({ ...evidence, rendererUsernsSeparated: false }, canary, { runId, sha })).toThrow();
  expect(() => validateChromiumUsernsEvidence({ ...evidence, observedAt: '2026-10-13T10:00:09.000Z' }, canary, { runId, sha })).toThrow();
  expect(() => validateChromiumUsernsEvidence({ ...evidence, policySha256: 'f'.repeat(64) }, canary, { runId, sha })).toThrow();
});

test('sealed reader rejects real nonroot files and symlinks using O_NOFOLLOW and fstat', async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), 'qa05-sealed-read-'));
  const file = path.join(base, 'evidence.json'); const link = path.join(base, 'evidence-link.json');
  try {
    await writeFile(file, '{"status":"PASS"}', { mode: 0o444 }); await chmod(file, 0o444);
    if (process.getuid?.() === 0) await chown(file, 65534, 65534);
    await expect(readSealedChromiumJson(file)).rejects.toThrow(/root-owned/i);
    await symlink(file, link);
    await expect(readSealedChromiumJson(link)).rejects.toThrow();
    await chmod(file, 0o644);
    await expect(readSealedChromiumJson(file)).rejects.toThrow(/mode/i);
  } finally { await chmod(file, 0o644).catch(() => {}); await rm(base, { recursive: true, force: true }); }
});

test('sealed reader binds metadata and content to the opened descriptor during path replacement', async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), 'qa05-sealed-race-'));
  const file = path.join(base, 'evidence.json'); const moved = path.join(base, 'opened.json'); let opened = 0;
  try {
    await writeFile(file, '{"status":"PASS"}', { mode: 0o444 }); await chmod(file, 0o444);
    const openedJson = readSealedChromiumJson(file, { openImpl: async (target, flags) => {
      const handle = await open(target, flags); opened += 1;
      await rename(target, moved); await writeFile(target, '{"status":"FORGED"}', { mode: 0o444 }); await chmod(target, 0o444);
      return { stat: async () => {
        const stat = await handle.stat();
        return { ...stat, uid: 0, isFile: () => stat.isFile() };
      }, readFile: (...args) => handle.readFile(...args), close: () => handle.close() };
    } });
    await expect(openedJson).resolves.toEqual({ status: 'PASS' });
    expect(opened).toBe(1);
  } finally { await chmod(file, 0o644).catch(() => {}); await chmod(moved, 0o644).catch(() => {}); await rm(base, { recursive: true, force: true }); }
});

test('userns canary reports rendering only and holds the browser for the fixed observation window', async () => {
  const f = await makeReuseFixture();
  const events = [];
  try {
    await prepareReuseFixture(f);
    const result = await canaryChromiumUserns({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000, isolationProbe: async () => safeIsolation,
      testAdapters: { ...f.adapters, invocationId: 'd'.repeat(32), wait: async ms => { events.push('wait'); expect(ms).toBe(8000); },
        loadChromium: async () => ({ chromium: { launch: async () => ({ version: () => '153.0.8010.12', newBrowserCDPSession: async () => ({
          send: async method => { events.push('cdp'); expect(method).toBe('SystemInfo.getProcessInfo'); return { processInfo: [{ id: 20, type: 'browser' }, { id: 30, type: 'renderer' }] }; },
          detach: async () => { events.push('detach'); },
        }), newPage: async () => ({
          setContent: async () => {}, title: async () => 'QA05 Chromium canary', locator: () => ({ textContent: async () => 'Private browser sandbox' }),
          screenshot: async ({ path: target }) => { events.push('screenshot'); return writeFile(target, 'png'); },
        }), close: async () => { events.push('close'); } }) } }) } });
    expect(result.status, JSON.stringify(result)).toBe('PASS'); expect(result.scope).toBe('chromium-render-canary-only');
    expect(result.expectedProfile).toBe(USERNS_PROFILE); expect(result.runtimePath).toBe(USERNS_BROWSER_ROOT);
    expect(result.processRoles).toMatchObject({ schemaVersion:1, source:'cdp-system-info', status:'OBSERVED', runId, sha, unitInvocationId:'d'.repeat(32), processes:[{pid:20,type:'browser'},{pid:30,type:'renderer'}] });
    expect(JSON.parse(await readFile(path.join(f.state, 'chromium-canary.json'), 'utf8')).processRoles).toEqual(result.processRoles);
    expect(events).toEqual(['screenshot','cdp','detach','wait','close']);
    expect(result).not.toHaveProperty('sandboxCertified', true);
  } finally { await f.cleanup(); }
});

test('CDP unavailable leaves the userns canary render successful without security evidence', async () => {
  const f = await makeReuseFixture();
  try {
    await prepareReuseFixture(f);
    const result = await canaryChromiumUserns({ runId, sha, inputRoot:f.input, stateRoot:f.state, uid:1000, isolationProbe:async()=>safeIsolation,
      testAdapters:{ ...f.adapters, invocationId:'d'.repeat(32), wait:async ms=>expect(ms).toBe(8000),
        loadChromium:async()=>({ chromium:{ launch:async()=>({ version:()=> '153.0.8010.12', newBrowserCDPSession:async()=>({send:async()=>{throw new Error('CDP unavailable');},detach:async()=>{} }),
          newPage:async()=>({ setContent:async()=>{}, title:async()=> 'QA05 Chromium canary', locator:()=>({textContent:async()=> 'Private browser sandbox'}), screenshot:async({path:target})=>writeFile(target,'png') }), close:async()=>{} }) } }) } });
    expect(result.status).toBe('PASS');
    expect(result.processRoles).toMatchObject({status:'UNVERIFIED',reason:'CDP_UNAVAILABLE',runId,sha,unitInvocationId:'d'.repeat(32)});
    await expect(lstat(path.join(f.state, 'chromium-userns-evidence.json'))).rejects.toMatchObject({code:'ENOENT'});
  } finally { await f.cleanup(); }
});

test('rendering PASS without root sealed administrative evidence cannot start the site', async () => {
  const f = await makeReuseFixture(); let children = 0;
  try {
    await prepareReuseFixture(f);
    const manifest = JSON.parse(await readFile(path.join(f.state, 'chromium-prepare.json'), 'utf8'));
    const canary = { schemaVersion: 1, status: 'PASS', scope: 'chromium-render-canary-only', runId, sha, engine: 'chromium', version: '153.0.8010.12',
      treeDigest: manifest.runtimeDigest, executableSha256: USERNS_EXE_SHA256, expectedProfile: USERNS_PROFILE,
      expectedPolicySha256: createHash('sha256').update(renderUsernsProfile()).digest('hex'), unitInvocationId: 'd'.repeat(32),
      observationWindowMs: 8000, runtimePath: USERNS_BROWSER_ROOT, title: 'QA05 Chromium canary', heading: 'Private browser sandbox',
      startedAt: '2026-10-13T10:00:00.000Z', finishedAt: '2026-10-13T10:00:08.000Z' };
    await writeFile(path.join(f.state, 'chromium-canary.json'), JSON.stringify(canary));
    const result = await runChromiumUserns({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      testAdapters: { ...f.adapters, lstat: async target => {
        if (target.endsWith('chromium-userns-evidence.json')) throw Object.assign(new Error('missing evidence'), { code: 'ENOENT' });
        return f.adapters.lstat(target);
      }, open: async (target, flags) => {
        if (target.endsWith('chromium-userns-evidence.json')) throw Object.assign(new Error('missing evidence'), { code: 'ENOENT' });
        return f.adapters.open(target, flags);
      } }, runChildImpl: async () => { children += 1; return { exitCode: 0, timedOut: false }; } });
    expect(result.status).toBe('BLOCKED'); expect(children).toBe(0);
  } finally { await f.cleanup(); }
});

test('a real nonroot sealed-manifest read blocks userns site before child launch', async () => {
  const f = await makeReuseFixture(); let children = 0;
  try {
    await prepareReuseFixture(f);
    await canaryChromiumUserns({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: { ...f.adapters, invocationId: 'd'.repeat(32), wait: async () => {} } });
    const result = await runChromiumUserns({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      testAdapters: { ...f.adapters, open: async (target, flags) => target.endsWith('chromium-prepare.json') ? open(target, flags) : f.adapters.open(target, flags) },
      runChildImpl: async () => { children += 1; return { exitCode: 0, timedOut: false }; } });
    expect(result.status).toBe('BLOCKED'); expect(result.reason).toMatch(/root-owned/i); expect(children).toBe(0);
  } finally { await f.cleanup(); }
});

test.each(['bad-isolation', 'launch-failure', 'page-failure', 'runtime-mutation'])('userns canary blocks %s without a false render PASS', async failure => {
  const f = await makeReuseFixture(); let launches = 0; let closes = 0;
  try {
    await prepareReuseFixture(f);
    if (failure === 'runtime-mutation') {
      const executable = path.join(f.adapters.runtimeRoot, 'chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell');
      await chmod(path.dirname(executable), 0o755); await chmod(executable, 0o755); await writeFile(executable, 'mutated');
      await chmod(executable, 0o555); await chmod(path.dirname(executable), 0o555);
    }
    const testAdapters = { ...f.adapters, invocationId: 'd'.repeat(32), wait: async () => {}, loadChromium: async () => ({ chromium: { launch: async options => {
      launches += 1; expect(options.chromiumSandbox).toBe(true); expect(options.env.PLAYWRIGHT_BROWSERS_PATH).toBe(USERNS_BROWSER_ROOT);
      if (failure === 'launch-failure') throw new Error('launch failed');
      return { version: () => '153.0.8010.12', newPage: async () => {
        if (failure === 'page-failure') throw new Error('page creation failed');
        return { setContent: async () => {}, title: async () => 'QA05 Chromium canary',
          locator: () => ({ textContent: async () => 'Private browser sandbox' }), screenshot: async ({ path: target }) => writeFile(target, 'png') };
      }, close: async () => { closes += 1; } };
    } } }) };
    const isolationProbe = failure === 'bad-isolation' ? async () => ({ ...safeIsolation, paths: { ...safeIsolation.paths, '/root': true } }) : async () => safeIsolation;
    const result = await canaryChromiumUserns({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000, isolationProbe, testAdapters });
    expect(result.status).toBe('BLOCKED'); expect(result.scope).not.toBe('chromium-render-canary-only');
    expect(launches).toBe(failure === 'bad-isolation' || failure === 'runtime-mutation' ? 0 : 1);
    expect(closes).toBe(failure === 'page-failure' ? 1 : 0);
  } finally { await f.cleanup(); }
});

test.each(['nonroot', 'writable', 'symlink', 'mismatch'])('site blocks %s evidence before child launch', async kind => {
  const f = await makeReuseFixture(); let children = 0;
  try {
    await prepareReuseFixture(f);
    const manifest = JSON.parse(await readFile(path.join(f.state, 'chromium-prepare.json'), 'utf8'));
    const finishedAt = new Date().toISOString(); const startedAt = new Date(Date.now() - 8000).toISOString();
    await writeFile(path.join(f.state, 'chromium-canary.json'), JSON.stringify({ schemaVersion: 1, status: 'PASS', scope: 'chromium-render-canary-only',
      runId, sha, engine: 'chromium', version: '153.0.8010.12', treeDigest: manifest.runtimeDigest, executableSha256: USERNS_EXE_SHA256,
      expectedProfile: USERNS_PROFILE, expectedPolicySha256: createHash('sha256').update(renderUsernsProfile()).digest('hex'), unitInvocationId: 'd'.repeat(32),
      observationWindowMs: 8000, runtimePath: USERNS_BROWSER_ROOT, title: 'QA05 Chromium canary', heading: 'Private browser sandbox', startedAt, finishedAt }));
    const evidence = { schemaVersion: 1, runId: kind === 'mismatch' ? '00000000-0000-4000-8000-000000000002' : runId, sha,
      treeDigest: manifest.runtimeDigest, executableSha256: USERNS_EXE_SHA256, profile: USERNS_PROFILE,
      policySha256: createHash('sha256').update(renderUsernsProfile()).digest('hex'), unitInvocationId: 'd'.repeat(32), observedAt: finishedAt,
      browserProfileMatched: true, nodeProfileExcluded: true, rendererUsernsSeparated: true, rendererSeccomp: 2,
      rendererNoNewPrivs: 1, privateNetworkVerified: true, protectedPathsVerified: true, profileStillLoaded: true };
    const evidencePath = path.join(f.state, 'chromium-userns-evidence.json');
    if (kind === 'symlink') {
      const payload = path.join(f.state, 'evidence-payload.json');
      await writeFile(payload, JSON.stringify(evidence), { mode: 0o444 }); await chmod(payload, 0o444); await symlink(path.basename(payload), evidencePath);
    } else {
      await writeFile(evidencePath, JSON.stringify(evidence), { mode: kind === 'writable' ? 0o644 : 0o444 });
      if (kind !== 'writable') await chmod(evidencePath, 0o444);
    }
    const result = await runChromiumUserns({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: kind === 'nonroot' ? { ...f.adapters, open: async (target, flags) => target === evidencePath ? open(target, flags) : f.adapters.open(target, flags) } : f.adapters,
      runChildImpl: async () => { children += 1; return { exitCode: 0, timedOut: false }; } });
    expect(result.status).not.toBe('PASS'); expect(children).toBe(0);
  } finally { await f.cleanup(); }
});

test.each([
  ['passing report', { exitCode: 0, timedOut: false, report: true }, 'PASS'],
  ['missing report', { exitCode: 0, timedOut: false, report: false }, 'UNVERIFIED'],
  ['timeout despite a passing report', { exitCode: 0, timedOut: true, report: true }, 'UNVERIFIED'],
])('site handling %s with matching root evidence', async (_label, child, expected) => {
  const f = await makeReuseFixture(); let children = 0;
  try {
    await prepareReuseFixture(f);
    const manifest = JSON.parse(await readFile(path.join(f.state, 'chromium-prepare.json'), 'utf8'));
    const finishedAt = new Date().toISOString(); const startedAt = new Date(Date.now() - 8000).toISOString();
    await writeFile(path.join(f.state, 'chromium-canary.json'), JSON.stringify({ schemaVersion: 1, status: 'PASS', scope: 'chromium-render-canary-only',
      runId, sha, engine: 'chromium', version: '153.0.8010.12', treeDigest: manifest.runtimeDigest, executableSha256: USERNS_EXE_SHA256,
      expectedProfile: USERNS_PROFILE, expectedPolicySha256: createHash('sha256').update(renderUsernsProfile()).digest('hex'), unitInvocationId: 'd'.repeat(32),
      observationWindowMs: 8000, runtimePath: USERNS_BROWSER_ROOT, title: 'QA05 Chromium canary', heading: 'Private browser sandbox', startedAt, finishedAt }));
    const evidence = { schemaVersion: 1, runId, sha, treeDigest: manifest.runtimeDigest, executableSha256: USERNS_EXE_SHA256,
      profile: USERNS_PROFILE, policySha256: createHash('sha256').update(renderUsernsProfile()).digest('hex'), unitInvocationId: 'd'.repeat(32),
      observedAt: finishedAt, browserProfileMatched: true, nodeProfileExcluded: true, rendererUsernsSeparated: true,
      rendererSeccomp: 2, rendererNoNewPrivs: 1, privateNetworkVerified: true, protectedPathsVerified: true, profileStillLoaded: true };
    const evidencePath = path.join(f.state, 'chromium-userns-evidence.json');
    await writeFile(evidencePath, JSON.stringify(evidence), { mode: 0o444 }); await chmod(evidencePath, 0o444);
    const result = await runChromiumUserns({ runId, sha, inputRoot: f.input, stateRoot: f.state, uid: 1000,
      isolationProbe: async () => safeIsolation, testAdapters: f.adapters,
      runChildImpl: async ({ argv, env }) => {
        children += 1; expect(env.PLAYWRIGHT_BROWSERS_PATH).toBe(USERNS_BROWSER_ROOT);
        if (child.report) await writeFile(path.join(argv.at(-1), 'report.json'), JSON.stringify(passingBrowserReport));
        return { exitCode: child.exitCode, timedOut: child.timedOut, stdout: '', stderr: '' };
      } });
    expect(result.status).toBe(expected); expect(result.scope).toBe('chromium-site-only'); expect(result.completeCore).toBe(false); expect(children).toBe(1);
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
    if (failure === 'wrong-version') {
      await chmod(path.join(f.state, 'chromium-prepare.json'), 0o644);
      await writeFile(path.join(f.state, 'chromium-prepare.json'), JSON.stringify({ schemaVersion: 1, runId, sha, status: 'PASS', playwrightVersion: '0.0.0',
      chromium: [{ name: 'chromium', revision: '1234', installByDefault: true }, { name: 'chromium-headless-shell', revision: '1234', installByDefault: true }] }));
      await chmod(path.join(f.state, 'chromium-prepare.json'), 0o444);
    }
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
