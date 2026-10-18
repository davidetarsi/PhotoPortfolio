import { createHash } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildNativePlanDigest, loadNativeContext, NATIVE_PATHS } from './native-context.js';
import { createNativeAdapter } from './native-adapter.js';

const runId = '00000000-0000-4000-8000-000000000001';
const sha = 'a'.repeat(40);
const request = { schemaVersion: 1, runId, sha, profile: 'core' };
const hash = data => createHash('sha256').update(data).digest('hex');
const seedFile = `${NATIVE_PATHS.seed}/.seed-marker`;
const seedBytes = Buffer.from('offline cache sentinel');
const fileStats = new Map([[NATIVE_PATHS.node, Buffer.from('node binary')], [NATIVE_PATHS.npm, Buffer.from('npm cli')], [seedFile, seedBytes]]);
const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}` : JSON.stringify(value);

function statFor(file) {
  const bytes = fileStats.get(file);
  return { uid: 0, mode: bytes ? 0o100755 : 0o040755, nlink: 1, size: bytes?.length ?? 0, dev: 1, ino: file.length + 1,
    mtimeMs: 1, ctimeMs: 1, isFile: () => !!bytes, isDirectory: () => !bytes, isSymbolicLink: () => false };
}
function fakeHandle(file) {
  const bytes = fileStats.get(file) ?? Buffer.alloc(0);
  let cursor = 0;
  return {
    stat: async () => statFor(file), close: async () => {},
    async read(target, offset, length, position) {
      const start = Number.isInteger(position) ? position : cursor;
      const size = Math.min(length, Math.max(0, bytes.length - start));
      bytes.copy(target, offset, start, start + size);
      if (!Number.isInteger(position)) cursor += size;
      return { bytesRead: size };
    },
  };
}

async function readyContext(options = {}) {
  const now = new Date('2026-10-18T10:00:00.000Z');
  const requested = options.request ?? request;
  const policy = { sourceRoot: NATIVE_PATHS.sourceRoot, workspaceRoot: NATIVE_PATHS.workspaceRoot, approvedShas: [sha], profiles: ['core'] };
  const runtime = { schemaVersion: 1, node: { version: '24.21.0', sha256: hash(fileStats.get(NATIVE_PATHS.node)) }, npm: { sha256: hash(fileStats.get(NATIVE_PATHS.npm)) },
    versions: { node: '24.21.0', playwright: '1.63.0', wrangler: '4.149.0', os: 'linux', arch: 'x64' } };
  if (options.runtimeMutation) options.runtimeMutation(runtime);
  const cacheProvenance = { schemaVersion: 1, lockSha256: hash(Buffer.from('locked tree')),
    treeSha256: options.emptySeed ? hash('[]') : hash(canonical([{ path: '.seed-marker', size: seedBytes.length, sha256: hash(seedBytes) }])) };
  const approval = { schemaVersion: 1, approvalId: 'approval-1', approvedBy: 'operator', approvedAt: now.toISOString(), planDigest: 'b'.repeat(64),
    recoveryConfirmed: true, maintenanceMode: 'defer', maintenanceReason: 'defer', packageNames: [],
    offsite: { backend: 's3', registeredDestinationId: 'dest', retentionDays: 30 }, sourceTransfer: 'bundle' };
  const evidence = { offsiteVerifiedAt: options.offsiteVerifiedAt ?? '2026-10-18T09:59:00.000Z', archiveSha256: 'c'.repeat(64), recoveryConfirmed: true,
    maintenanceAccepted: true, postBootVerified: false };
  if (options.evidenceMutation) options.evidenceMutation(evidence);
  const readiness = { schemaVersion: 1, checkedAt: now.toISOString(), approval, evidence, sourceArchiveSha256: evidence.archiveSha256,
    registeredDestination: { id: 'dest', backend: 's3' } };
  if (options.readinessMutation) options.readinessMutation(readiness);
  const digest = buildNativePlanDigest({ request: requested, policy, runtime, cacheProvenance });
  const activation = { schemaVersion: 1, runId, sha, profile: 'core', approvedBy: 'operator', approvedAt: now.toISOString(), nativePlanDigest: digest };
  if (options.activationMutation) options.activationMutation(activation);
  const values = new Map([[pathRequest(), requested], [NATIVE_PATHS.policy, policy], [NATIVE_PATHS.activation, activation],
    [NATIVE_PATHS.readiness, readiness], [NATIVE_PATHS.runtime, runtime], [NATIVE_PATHS.cacheProvenance, cacheProvenance]]);
  const context = await loadNativeContext({ runId }, {
    platform: options.platform ?? 'linux', uid: options.uid ?? 0, now: () => now, readProtectedJson: async file => values.get(file), account: async () => options.account ?? ({ uid: 998, gid: 998, groups: ['portfolio-qa'] }),
    lstat: async file => statFor(file), realpath: async file => file,
    open: async file => fakeHandle(file), opendir: async directory => ({ async *[Symbol.asyncIterator]() { if (directory === NATIVE_PATHS.seed && !options.emptySeed) yield { name: '.seed-marker', isDirectory: () => false }; } }),
    execFile: async () => ({ stdout: Buffer.from('locked tree') }),
  });
  return context;
}
function pathRequest() { return `${NATIVE_PATHS.requests}/${runId}.json`; }

function memoryCopyFs(seedContents, { failOutput = false, rootEntries = [] } = {}) {
  const workspace = `${NATIVE_PATHS.workspaceRoot}/${runId}`;
  const nodes = new Map([[workspace, { kind: 'dir', uid: 0, mode: 0o40700 }],
    [NATIVE_PATHS.seed, { kind: 'dir', uid: 0, mode: 0o40700 }],
    [seedFile, { kind: 'file', uid: 0, mode: 0o100644, bytes: seedContents }]]);
  let sourceClosed = false;
  const stat = file => {
    const node = nodes.get(file);
    if (!node && file.startsWith(`${workspace}/dir-`)) return { uid: 0, gid: 0, mode: 0o40700, nlink: 1, size: 0, dev: 1, ino: file.length + 1,
      mtimeMs: 1, ctimeMs: 1, isDirectory: () => true, isFile: () => false, isSymbolicLink: () => false };
    if (!node) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    const bytes = node.bytes ?? Buffer.alloc(0);
    return { uid: node.uid, gid: node.gid ?? 0, mode: node.mode, nlink: 1, size: bytes.length,
      dev: 1, ino: file.length + 1, mtimeMs: 1, ctimeMs: 1,
      isDirectory: () => node.kind === 'dir', isFile: () => node.kind === 'file', isSymbolicLink: () => false };
  };
  return {
    workspace, nodes, get sourceClosed() { return sourceClosed; },
    lstat: async file => stat(file), realpath: async file => file,
    opendir: async directory => ({ async *[Symbol.asyncIterator]() {
      if (directory === workspace) { for (const name of rootEntries) yield { name, isDirectory: () => true, isFile: () => false }; }
      for (const candidate of nodes.keys()) if (path.dirname(candidate) === directory) yield {
        name: path.basename(candidate), isDirectory: () => nodes.get(candidate).kind === 'dir', isFile: () => nodes.get(candidate).kind === 'file',
      };
    } }),
    mkdir: async directory => { if (!nodes.has(directory)) nodes.set(directory, { kind: 'dir', uid: 0, gid: 0, mode: 0o40700 }); },
    chmod: async (file, mode) => { const node = nodes.get(file); if (node) node.mode = (node.kind === 'dir' ? 0o40000 : 0o100000) | mode; },
    chown: async (file, uid, gid) => { const node = nodes.get(file); if (node) { node.uid = uid; node.gid = gid; } },
    open: async (file, flags) => {
      if (file === seedFile) {
        let cursor = 0;
        return { stat: async () => stat(file), close: async () => { sourceClosed = true; }, async read(target, offset, length, position) {
          const start = Number.isInteger(position) ? position : cursor; const amount = Math.min(length, Math.max(0, seedContents.length - start));
          seedContents.copy(target, offset, start, start + amount); if (!Number.isInteger(position)) cursor += amount; return { bytesRead: amount };
        } };
      }
      if (file.startsWith(`${NATIVE_PATHS.cacheRoot}/${runId}`) && flags & fsConstants.O_CREAT) {
        if (failOutput) throw new Error('destination open failed');
        const chunks = []; const node = { kind: 'file', uid: 0, gid: 0, mode: 0o100600, bytes: Buffer.alloc(0) }; nodes.set(file, node);
        return { async write(buffer, offset, length) { const bytes = Buffer.from(buffer.subarray(offset, offset + length)); chunks.push(bytes); return { bytesWritten: bytes.length }; }, async close() { node.bytes = Buffer.concat(chunks); } };
      }
      throw new Error(`unexpected open ${file}`);
    },
  };
}

function completedReceipt(phase) {
  return { schemaVersion: 1, identity: { runId, sha, unit: `portfolio-qa-${runId}-${phase}.service`,
    cgroup: `/portfolio.slice/portfolio-qa.slice/portfolio-qa-${runId}-${phase}.service`, bootId: '00000000-0000-4000-8000-000000000001', pid: 321, processStartTime: '42' },
    invocationId: '1'.repeat(32), execStartMonotonic: '123' };
}

describe('native execution adapter', () => {
  it('persists identity and awaits controller persistence before publishing the release gate', async () => {
    const context = await readyContext();
    expect(context.blockers).toEqual([]);
    const order = [];
    const receipts = {};
    const identityFor = phase => ({ runId, sha, unit: `portfolio-qa-${runId}-${phase}.service`, cgroup: `/portfolio.slice/portfolio-qa.slice/portfolio-qa-${runId}-${phase}.service`, bootId: '00000000-0000-4000-8000-000000000001', pid: phase === 'prepare' ? 321 : 322, processStartTime: phase === 'prepare' ? '42' : '43' });
    const receiptFor = phase => ({ schemaVersion: 1, identity: identityFor(phase), invocationId: (phase === 'prepare' ? '1' : '2').repeat(32), execStartMonotonic: phase === 'prepare' ? '123' : '124' });
    const adapter = createNativeAdapter(context, {
      loadContext: async () => context,
      transferWorkspace: async () => order.push('workspace'),
      verifyJobVolumes: async () => order.push('volumes-verified'),
      mkdir: async directory => { if (directory === `${NATIVE_PATHS.jailsRoot}/${runId}`) order.push('jail'); },
      chmod: async (file, mode) => { if (mode === 0o755) order.push('jail-permissions'); if (mode === 0o555) order.push('gate-locked'); },
      chown: async () => {}, lstat: async file => statFor(file), realpath: async file => file,
      opendir: async directory => ({ async *[Symbol.asyncIterator]() { if (directory === NATIVE_PATHS.seed) yield { name: '.seed-marker', isDirectory: () => false }; } }),
      open: async file => {
        if (file === seedFile) return fakeHandle(file);
        return { async write(buffer, offset, length) { return { bytesWritten: length }; }, async close() { order.push('cache-copy'); } };
      }, now: () => 0,
      execFile: async (file, args, options) => {
        expect(file).toBe('/usr/bin/systemctl'); expect(options.shell).toBe(false); order.push(`poll-${args[1].split('-').at(-1).split('.')[0]}`);
        return { stdout: 'ActiveState=active\nSubState=exited\nMainPID=0\nExecMainCode=1\nExecMainStatus=0\nResult=success\n' };
      },
      launch: async (_deps, _request, phase) => { order.push(`launch-${phase}`); }, capture: async ({ phase }) => { order.push(`capture-${phase}`); return receiptFor(phase); },
      writeReceipt: async (_context, phase, receipt) => { order.push(`receipt-${phase}`); receipts[phase] = receipt; },
      readReceipt: async (_context, phase) => receipts[phase],
      observe: async ({ identity }) => { order.push('observe'); return { state: 'dead', expected: identity, observed: identity }; },
      releaseGate: async (_gate, release) => order.push(`release-${release.phase}`),
    });
    const execute = phase => adapter.execute({ phase, request, root: `${NATIVE_PATHS.workspaceRoot}/${runId}`,
      requestPath: `/var/lib/portfolio-qa/control/${runId}/request.json`, onIdentity: async () => { order.push(`controller-persist-${phase}`); } });
    expect(await execute('prepare')).toEqual({ exitCode: 0, timedOut: false });
    expect(await execute('test')).toEqual({ exitCode: 0, timedOut: false });
    expect(await adapter.observe({ request, identity: identityFor('test') })).toMatchObject({ state: 'dead' });
    for (const [before, after] of [['workspace', 'cache-copy'], ['cache-copy', 'launch-prepare'], ['launch-prepare', 'capture-prepare'],
      ['receipt-prepare', 'controller-persist-prepare'], ['controller-persist-prepare', 'release-prepare'], ['release-prepare', 'poll-prepare'],
      ['poll-prepare', 'volumes-verified'], ['volumes-verified', 'launch-test'], ['launch-test', 'capture-test'],
      ['receipt-test', 'controller-persist-test'], ['controller-persist-test', 'release-test'], ['release-test', 'poll-test'], ['poll-test', 'observe']]) {
      expect(order.indexOf(before)).toBeLessThan(order.indexOf(after));
    }
    expect(order).toContain('gate-locked');
  });

  it('blocks stale/future or incomplete QA04, activation mismatches, runtime pin changes, unsafe identity and unsupported OS before launch', async () => {
    const cases = [
      ['stale readiness', { readinessMutation: packet => { packet.checkedAt = '2026-10-18T09:54:59.999Z'; } }, 'NATIVE_READINESS_STALE'],
      ['future readiness', { readinessMutation: packet => { packet.checkedAt = '2026-10-18T10:00:00.001Z'; } }, 'NATIVE_READINESS_STALE'],
      ['unconfirmed recovery', { evidenceMutation: evidence => { evidence.recoveryConfirmed = false; } }, 'NATIVE_QA04_NOT_PASS'],
      ['offsite evidence missing', { evidenceMutation: evidence => { evidence.offsiteVerifiedAt = null; } }, 'NATIVE_QA04_NOT_PASS'],
      ['offsite verification stale', { offsiteVerifiedAt: '2026-10-17T09:00:00.000Z' }, 'NATIVE_QA04_NOT_PASS'],
      ['activation digest mismatch', { activationMutation: packet => { packet.nativePlanDigest = 'f'.repeat(64); } }, 'NATIVE_ACTIVATION_DIGEST_MISMATCH'],
      ['activation SHA mismatch', { activationMutation: packet => { packet.sha = 'd'.repeat(40); } }, 'NATIVE_ACTIVATION_IDENTITY_MISMATCH'],
      ['node binary pin mismatch', { runtimeMutation: runtime => { runtime.node.sha256 = 'e'.repeat(64); } }, 'NATIVE_RUNTIME_PIN_MISMATCH'],
      ['npm pin mismatch', { runtimeMutation: runtime => { runtime.npm.sha256 = 'e'.repeat(64); } }, 'NATIVE_RUNTIME_PIN_MISMATCH'],
      ['empty seed cache', { emptySeed: true }, 'NATIVE_CACHE_EMPTY'],
      ['root worker UID', { account: { uid: 0, gid: 0, groups: ['root'] } }, 'NATIVE_WORKER_ACCOUNT_INVALID'],
      ['privileged worker group', { account: { uid: 998, gid: 998, groups: ['portfolio-qa', 'docker'] } }, 'NATIVE_WORKER_ACCOUNT_INVALID'],
      ['non-Linux host', { platform: 'darwin' }, 'NATIVE_ROOT_LINUX_REQUIRED'],
      ['non-root controller', { uid: 501 }, 'NATIVE_ROOT_LINUX_REQUIRED'],
      ['unapproved source SHA', { request: { ...request, sha: 'd'.repeat(40) } }, 'NATIVE_REQUEST_NOT_APPROVED'],
    ];
    for (const [label, options, blocker] of cases) {
      const context = await readyContext(options); let launches = 0;
      const adapter = createNativeAdapter(context, { execFile: async () => { launches++; } });
      expect(context.blockers, label).toContain(blocker);
      await expect(adapter.execute({ phase: 'prepare', request: context.request ?? request, root: `${NATIVE_PATHS.workspaceRoot}/${runId}`, requestPath: `/var/lib/portfolio-qa/control/${runId}/request.json`, onIdentity() {} }), label).rejects.toThrow();
      expect(launches, label).toBe(0);
    }
  });

  it('does not launch when per-job materialization partially fails', async () => {
    const context = await readyContext(); let launches = 0;
    const adapter = createNativeAdapter(context, { loadContext: async () => context,
      transferWorkspace: async () => { throw new Error('workspace ownership transfer failed'); },
      launch: async () => { launches++; } });
    await expect(adapter.execute({ phase: 'prepare', request, root: `${NATIVE_PATHS.workspaceRoot}/${runId}`,
      requestPath: `/var/lib/portfolio-qa/control/${runId}/request.json`, onIdentity() {} })).rejects.toThrow(/transfer failed/);
    expect(launches).toBe(0);
  });

  it('keeps the gate closed when identity capture or controller persistence fails', async () => {
    const context = await readyContext(); let now = 0; let releases = 0;
    const base = { loadContext: async () => context, transferWorkspace: async () => {}, copySeed: async () => {},
      createJail: async () => ({ jail: '/jail', gate: '/gate' }), launch: async () => {},
      now: () => now, sleep: async ms => { now += ms; }, releaseGate: async () => { releases++; } };
    const input = { phase: 'prepare', request, root: `${NATIVE_PATHS.workspaceRoot}/${runId}`,
      requestPath: `/var/lib/portfolio-qa/control/${runId}/request.json`, onIdentity() {} };
    const captureFailure = createNativeAdapter(context, { ...base, capture: async () => null });
    await expect(captureFailure.execute(input)).resolves.toMatchObject({ exitCode: null, timedOut: true });
    const identity = { runId, sha, unit: `portfolio-qa-${runId}-prepare.service`, cgroup: `/portfolio.slice/portfolio-qa.slice/portfolio-qa-${runId}-prepare.service`, bootId: '00000000-0000-4000-8000-000000000001', pid: 321, processStartTime: '42' };
    const persistenceFailure = createNativeAdapter(context, { ...base, capture: async () => ({ schemaVersion: 1, identity, invocationId: '1'.repeat(32), execStartMonotonic: '123' }),
      writeReceipt: async () => {}, onIdentity: async () => { throw new Error('identity persistence failed'); } });
    await expect(persistenceFailure.execute({ ...input, onIdentity: async () => { throw new Error('identity persistence failed'); } })).rejects.toThrow(/persistence failed/);
    expect(releases).toBe(0);
  });

  it('returns timeout ambiguity instead of success when terminal observation misses its deadline', async () => {
    const context = await readyContext();
    const identity = { runId, sha, unit: `portfolio-qa-${runId}-test.service`, cgroup: `/portfolio.slice/portfolio-qa.slice/portfolio-qa-${runId}-test.service`, bootId: '00000000-0000-4000-8000-000000000001', pid: 322, processStartTime: '43' };
    let clock = 0;
    const adapter = createNativeAdapter(context, { loadContext: async () => context, transferWorkspace: async () => {},
      verifyJobVolumes: async () => {},
      mkdir: async () => {}, chmod: async () => {}, chown: async () => {}, now: () => clock,
      execFile: async () => ({ stdout: 'ActiveState=active\nSubState=running\nMainPID=21\nExecMainCode=0\nExecMainStatus=0\nResult=success\n' }),
      sleep: async () => { clock = 45 * 60 * 1000 + 1; }, launch: async () => {},
      capture: async () => ({ schemaVersion: 1, identity, invocationId: '2'.repeat(32), execStartMonotonic: '124' }),
      writeReceipt: async () => {}, releaseGate: async () => {}, });
    const result = await adapter.execute({ phase: 'test', request, root: `${NATIVE_PATHS.workspaceRoot}/${runId}`,
      requestPath: `/var/lib/portfolio-qa/control/${runId}/request.json`, onIdentity: async () => {} });
    expect(result).toEqual({ exitCode: null, timedOut: true });
  });

  it('uses the default tree/copy/jail helpers with bounded entry walking, postorder ownership, and copied-byte tree verification', async () => {
    const context = await readyContext();
    const workspace = `${NATIVE_PATHS.workspaceRoot}/${runId}`;
    const nested = `${workspace}/nested`;
    const jobCache = `${NATIVE_PATHS.cacheRoot}/${runId}`;
    const nodes = new Map([
      [workspace, { kind: 'dir', uid: 0, mode: 0o40700 }], [nested, { kind: 'dir', uid: 0, mode: 0o40700 }],
      [`${nested}/source.txt`, { kind: 'file', uid: 0, mode: 0o100644, bytes: Buffer.from('source') }],
      [NATIVE_PATHS.seed, { kind: 'dir', uid: 0, mode: 0o40700 }],
      [seedFile, { kind: 'file', uid: 0, mode: 0o100644, bytes: seedBytes }],
    ]);
    const owners = []; const closed = []; const writes = new Map(); const jailModes = new Map();
    const info = file => {
      const node = nodes.get(file);
      if (!node) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      const bytes = node.bytes ?? Buffer.alloc(0);
      return { uid: node.uid, gid: node.gid ?? 0, mode: node.mode, nlink: 1, size: bytes.length,
        dev: 1, ino: [...file].reduce((sum, ch) => sum + ch.charCodeAt(0), 1), mtimeMs: 1, ctimeMs: 1,
        isDirectory: () => node.kind === 'dir', isFile: () => node.kind === 'file', isSymbolicLink: () => false };
    };
    const makeParents = directory => {
      const missing = []; let current = directory;
      while (current !== '/' && !nodes.has(current)) { missing.unshift(current); current = path.dirname(current); }
      for (const item of missing) nodes.set(item, { kind: 'dir', uid: 0, gid: 0, mode: 0o40700 });
    };
    const fs = {
      lstat: async file => info(file), realpath: async file => file,
      opendir: async directory => ({ async *[Symbol.asyncIterator]() {
        for (const candidate of nodes.keys()) if (path.dirname(candidate) === directory) yield {
          name: path.basename(candidate), isDirectory: () => nodes.get(candidate).kind === 'dir', isFile: () => nodes.get(candidate).kind === 'file',
        };
      } }),
      mkdir: async (directory, options = {}) => { makeParents(path.dirname(directory)); if (nodes.has(directory) && !options.recursive) throw Object.assign(new Error('exists'), { code: 'EEXIST' }); if (!nodes.has(directory)) nodes.set(directory, { kind: 'dir', uid: 0, gid: 0, mode: 0o40000 | ((options.mode ?? 0o755) & ~0o077) }); },
      chmod: async (file, mode) => { const node = nodes.get(file); if (!node) throw new Error(`missing chmod ${file}`); node.mode = (node.kind === 'dir' ? 0o40000 : 0o100000) | mode; jailModes.set(file, mode); },
      chown: async (file, uid, gid) => { const node = nodes.get(file); if (!node) throw new Error(`missing chown ${file}`); node.uid = uid; node.gid = gid; owners.push(file); },
      open: async (file, flags) => {
        if (file === seedFile) {
          const bytes = nodes.get(file).bytes;
          let cursor = 0;
          return { stat: async () => info(file), close: async () => closed.push(file), async read(target, offset, length, position) {
            const start = Number.isInteger(position) ? position : cursor; const amount = Math.min(length, Math.max(0, bytes.length - start));
            bytes.copy(target, offset, start, start + amount); if (!Number.isInteger(position)) cursor += amount; return { bytesRead: amount };
          } };
        }
        if (String(flags).includes(String(fsConstants.O_WRONLY)) && file.startsWith(jobCache) && nodes.has(file)) throw new Error('collision');
        if (file.startsWith(jobCache) && flags & fsConstants.O_CREAT) {
          const bytes = []; makeParents(path.dirname(file)); const node = { kind: 'file', uid: 0, gid: 0, mode: 0o100600, bytes: Buffer.alloc(0) }; nodes.set(file, node);
          return { async write(buffer, offset, length) { const part = Buffer.from(buffer.subarray(offset, offset + length)); bytes.push(part); return { bytesWritten: part.length }; }, async close() { node.bytes = Buffer.concat(bytes); closed.push(file); } };
        }
        throw new Error(`unexpected open ${file}`);
      },
    };
    const adapter = createNativeAdapter(context, { ...fs, loadContext: async () => context,
      launch: async () => {
        for (const directory of [`${NATIVE_PATHS.jailsRoot}/${runId}/prepare/opt`, `${NATIVE_PATHS.jailsRoot}/${runId}/prepare/opt/portfolio-qa`, `${NATIVE_PATHS.jailsRoot}/${runId}/prepare/opt/portfolio-qa/runtime`]) {
          expect(nodes.get(directory)?.mode & 0o777).toBe(0o755);
        }
      },
      capture: async ({ phase }) => ({ schemaVersion: 1, identity: { runId, sha, unit: `portfolio-qa-${runId}-${phase}.service`, cgroup: `/portfolio.slice/portfolio-qa.slice/portfolio-qa-${runId}-${phase}.service`, bootId: '00000000-0000-4000-8000-000000000001', pid: 321, processStartTime: '42' }, invocationId: '1'.repeat(32), execStartMonotonic: '123' }),
      writeReceipt: async () => {}, releaseGate: async () => {}, pollUnit: async () => ({ exitCode: 0, timedOut: false }),
    });
    await expect(adapter.execute({ phase: 'prepare', request, root: workspace,
      requestPath: `${NATIVE_PATHS.controlRoot}/${runId}/request.json`, onIdentity() {} })).resolves.toEqual({ exitCode: 0, timedOut: false });
    expect(nodes.get(nested).uid).toBe(998);
    expect(nodes.get(nested).mode & 0o777).toBe(0o700);
    expect(nodes.get(workspace).uid).toBe(998);
    expect(nodes.get(jobCache).uid).toBe(998);
    expect(nodes.get(`${NATIVE_PATHS.jailsRoot}/${runId}`).mode & 0o777).toBe(0o700);
    expect(nodes.get(`${NATIVE_PATHS.jailsRoot}/${runId}/prepare`).mode & 0o777).toBe(0o755);
    expect(nodes.get(`${NATIVE_PATHS.jailsRoot}/${runId}/prepare/gate`).mode & 0o777).toBe(0o555);
    expect([...jailModes.entries()].some(([file, mode]) => file.endsWith('/prepare/usr') && mode === 0o755)).toBe(true);
    expect(closed).toContain(seedFile);
    expect(nodes.get(`${jobCache}/.seed-marker`).bytes).toEqual(seedBytes);
    expect(owners.indexOf(nested)).toBeLessThan(owners.indexOf(workspace));
  });

  it('rejects a changed copied cache digest before launch and closes source fd if destination open fails', async () => {
    const context = await readyContext();
    const workspace = `${NATIVE_PATHS.workspaceRoot}/${runId}`;
    const nodes = new Map([
      [workspace, { kind: 'dir', uid: 0, mode: 0o40700 }], [NATIVE_PATHS.seed, { kind: 'dir', uid: 0, mode: 0o40700 }],
      [seedFile, { kind: 'file', uid: 0, mode: 0o100644, bytes: Buffer.alloc(seedBytes.length, 88) }],
    ]);
    let sourceClosed = false; let launches = 0;
    const info = file => { const node = nodes.get(file); if (!node) throw Object.assign(new Error('missing'), { code: 'ENOENT' }); const bytes = node.bytes ?? Buffer.alloc(0);
      return { uid: node.uid, gid: 0, mode: node.mode, nlink: 1, size: bytes.length, dev: 1, ino: file.length, mtimeMs: 1, ctimeMs: 1,
        isDirectory: () => node.kind === 'dir', isFile: () => node.kind === 'file', isSymbolicLink: () => false }; };
    const adapter = createNativeAdapter(context, { loadContext: async () => context,
      lstat: async file => info(file), realpath: async file => file,
      opendir: async directory => ({ async *[Symbol.asyncIterator]() { for (const name of directory === NATIVE_PATHS.seed ? ['.seed-marker'] : []) yield { name, isDirectory: () => false }; } }),
      mkdir: async directory => { nodes.set(directory, { kind: 'dir', uid: 0, mode: 0o40700 }); },
      chown: async (file, uid) => { const node = nodes.get(file); if (node) node.uid = uid; }, chmod: async () => {},
      open: async (file, flags) => {
        if (file === seedFile) return { stat: async () => info(file), close: async () => { sourceClosed = true; }, async read(target, offset, length) { const bytes = nodes.get(file).bytes; const amount = Math.min(length, bytes.length); bytes.copy(target, offset, 0, amount); return { bytesRead: amount }; } };
        if (file.startsWith(`${NATIVE_PATHS.cacheRoot}/${runId}`) && flags & fsConstants.O_CREAT) throw new Error('destination unavailable');
        throw new Error(`unexpected open ${file}`);
      }, launch: async () => { launches++; },
    });
    await expect(adapter.execute({ phase: 'prepare', request, root: workspace,
      requestPath: `${NATIVE_PATHS.controlRoot}/${runId}/request.json`, onIdentity() {} })).rejects.toThrow(/destination unavailable/);
    expect(sourceClosed).toBe(true);
    expect(launches).toBe(0);
  });

  it('hashes copied cache bytes and rejects a mismatch before launch using the default copy helper', async () => {
    const context = await readyContext(); const fs = memoryCopyFs(Buffer.alloc(seedBytes.length, 88)); let launches = 0;
    const adapter = createNativeAdapter(context, { ...fs, loadContext: async () => context,
      launch: async () => { launches++; }, capture: async ({ phase }) => completedReceipt(phase),
      writeReceipt: async () => {}, releaseGate: async () => {}, pollUnit: async () => ({ exitCode: 0, timedOut: false }),
    });
    await expect(adapter.execute({ phase: 'prepare', request, root: fs.workspace,
      requestPath: `${NATIVE_PATHS.controlRoot}/${runId}/request.json`, onIdentity() {} })).rejects.toThrow('NATIVE_CACHE_COPY_DIGEST_MISMATCH');
    expect(fs.sourceClosed).toBe(true);
    expect(launches).toBe(0);
  });

  it('bounds the default walker by total entries including directories before materializing them', async () => {
    const context = await readyContext(); const names = Array.from({ length: 20_001 }, (_, index) => `dir-${index}`); let launches = 0;
    const fs = memoryCopyFs(seedBytes, { rootEntries: names });
    const adapter = createNativeAdapter(context, { ...fs, loadContext: async () => context, launch: async () => { launches++; } });
    await expect(adapter.execute({ phase: 'prepare', request, root: fs.workspace,
      requestPath: `${NATIVE_PATHS.controlRoot}/${runId}/request.json`, onIdentity() {} })).rejects.toThrow('NATIVE_TREE_ENTRY_LIMIT');
    expect(launches).toBe(0);
  });

});
