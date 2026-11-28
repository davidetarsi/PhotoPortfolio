import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { captureNativeIdentity, observeNativeIdentity } from './native-observer.js';

const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' };
const unit = `portfolio-qa-${request.runId}-test.service`;
const cgroup = `/portfolio.slice/portfolio-qa.slice/${unit}`;
const pid = 421;
const bootId = '01234567-89ab-cdef-0123-456789abcdef';
const invocationId = 'abcdef0123456789abcdef0123456789';
const startTicks = '998877';

function statText(start = startTicks) {
  return `${pid} (node worker (barrier)) S ${Array(18).fill('0').join(' ')} ${start} 0 0`;
}

function systemctl({ state = 'active', sub = 'running', mainPid = pid, execPid = pid, execCode = 0, execStatus = 0, invocation = invocationId, group = cgroup, execStart = '1234567' } = {}) {
  return `ActiveState=${state}\nSubState=${sub}\nMainPID=${mainPid}\nExecMainPID=${execPid}\nExecMainCode=${execCode}\nExecMainStatus=${execStatus}\nInvocationID=${invocation}\nControlGroup=${group}\nExecMainStartTimestampMonotonic=${execStart}\n`;
}

function fixture({ show = systemctl(), showValues, procStat = statText(), procStatValues, extra = {}, missing = [], bootValues, noProc = false } = {}) {
  const files = new Map([
    ['/proc/sys/kernel/random/boot_id', `${bootId}\n`],
    [`/proc/${pid}/stat`, procStat],
    [`/proc/${pid}/cgroup`, `0::${cgroup}\n`],
    [`/sys/fs/cgroup${cgroup}/cgroup.events`, 'populated 1\nfrozen 0\n'],
    [`/sys/fs/cgroup${cgroup}/cgroup.procs`, `${pid}\n`],
    ...Object.entries(extra),
  ]);
  let showRead = 0;
  let bootRead = 0;
  let procRead = 0;
  return {
    calls: [],
    async execFile(file, args, options) {
      this.calls.push({ file, args, options });
      if (file !== '/usr/bin/systemctl' || args[0] !== 'show') throw new Error('unexpected command');
      const value = showValues?.[Math.min(showRead++, showValues.length - 1)] ?? show;
      return { stdout: value };
    },
    async readFile(file) {
      if (missing.includes(file) || noProc && file.startsWith(`/proc/${pid}/`) || !files.has(file)) {
        const error = new Error('ENOENT'); error.code = 'ENOENT'; throw error;
      }
      if (file === '/proc/sys/kernel/random/boot_id' && bootValues) return `${bootValues[Math.min(bootRead++, bootValues.length - 1)]}\n`;
      if (file === `/proc/${pid}/stat` && procStatValues) return procStatValues[Math.min(procRead++, procStatValues.length - 1)];
      return files.get(file);
    },
    async readdir(directory) {
      if (directory === `/sys/fs/cgroup${cgroup}`) return Object.keys(extra).some(key => key.startsWith(`/sys/fs/cgroup${cgroup}/child/`)) ? [{ name: 'child', isDirectory: () => true }] : [];
      if (directory === `/sys/fs/cgroup${cgroup}/child`) return [];
      throw new Error('unexpected cgroup directory');
    },
    now() { return new Date('2026-10-18T10:00:00.000Z'); },
  };
}

describe('native systemd/cgroup observer', () => {
  it('imports observer and command modules without native calls or signal handlers', () => {
    const observerUrl = pathToFileURL(path.resolve('ops/qa/runner/native-observer.js')).href;
    const commandUrl = pathToFileURL(path.resolve('ops/qa/runner/native-command.js')).href;
    const source = `import child from 'node:child_process'; import { syncBuiltinESMExports } from 'node:module'; child.execFile = () => { throw new Error('native call during import'); }; syncBuiltinESMExports(); const count = process.listenerCount('SIGTERM'); await import(${JSON.stringify(observerUrl)}); await import(${JSON.stringify(commandUrl)}); if (process.listenerCount('SIGTERM') !== count) throw new Error('signal handler installed'); console.log('import-safe');`;
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', source], {
      cwd: process.cwd(), encoding: 'utf8', env: { PATH: process.env.PATH ?? '/usr/bin:/bin' },
    });
    expect(output.trim()).toBe('import-safe');
  });

  it('captures the matching active process while it is held at the start barrier', async () => {
    const deps = fixture();
    const receipt = await captureNativeIdentity({ request, phase: 'test' }, deps);
    expect(receipt).toEqual({
      schemaVersion: 1,
      identity: { runId: request.runId, sha: request.sha, unit, cgroup, bootId, pid, processStartTime: startTicks },
      invocationId,
      execStartMonotonic: '1234567',
    });
    expect(deps.calls).toHaveLength(2);
    expect(deps.calls[0].args).toEqual(['show', unit, '--no-pager', '--property=ActiveState,SubState,MainPID,ExecMainPID,ExecMainCode,ExecMainStatus,InvocationID,ControlGroup,ExecMainStartTimestampMonotonic']);
    expect(deps.calls[0].options).toMatchObject({ timeout: 2000, maxBuffer: 16384, shell: false, env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', SYSTEMD_PAGER: 'cat', SYSTEMD_COLORS: '0' } });
  });

  it.each([
    ['wrong cgroup', { extra: { [`/proc/${pid}/cgroup`]: '0::/system.slice/other.service\n' } }],
    ['empty cgroup', { extra: { [`/sys/fs/cgroup${cgroup}/cgroup.procs`]: '' } }],
    ['populated says empty', { extra: { [`/sys/fs/cgroup${cgroup}/cgroup.events`]: 'populated 0\nfrozen 0\n' } }],
    ['unit is not active', { show: systemctl({ state: 'inactive', sub: 'dead' }) }],
    ['duplicate properties', { show: `${systemctl()}ActiveState=active\n` }],
    ['wrong invocation bracket', { showValues: [systemctl(), systemctl({ invocation: '1'.repeat(32) })] }],
    ['unexpected cgroup', { show: systemctl({ group: '/user.slice/other.service' }) }],
    ['wrong aggregate slice', { show: systemctl({ group: `/system.slice/${unit}` }) }],
    ['missing cgroup data', { missing: [`/sys/fs/cgroup${cgroup}/cgroup.events`] }],
    ['PID vanished during capture', { noProc: true }],
    ['boot changed during capture', { bootValues: [bootId, 'ffffffff-ffff-ffff-ffff-ffffffffffff'] }],
    ['PID reused during capture', { procStatValues: [statText(), statText('998878')] }],
  ])('returns null for ambiguous capture: %s', async (_label, options) => {
    expect(await captureNativeIdentity({ request, phase: 'test' }, fixture(options))).toBeNull();
  });

  it('recognizes terminal quiet only for the saved invocation and confirms recursive cgroup emptiness', async () => {
    const active = fixture();
    const receipt = await captureNativeIdentity({ request, phase: 'test' }, active);
    const done = fixture({
      show: systemctl({ state: 'active', sub: 'exited', mainPid: 0, execCode: 1 }), noProc: true,
      extra: { [`/sys/fs/cgroup${cgroup}/cgroup.events`]: 'populated 0\nfrozen 0\n', [`/sys/fs/cgroup${cgroup}/cgroup.procs`]: '' },
    });
    const state = await observeNativeIdentity({ request, identity: receipt.identity, receipt }, done);
    expect(state).toEqual({
      schemaVersion: 1, trust: 'controller', observedAt: '2026-10-18T10:00:00.000Z', state: 'dead',
      expected: receipt.identity, observed: receipt.identity,
    });
  });

  it('does not infer death from disappearance, boot or invocation change, populated descendants, or observer error', async () => {
    const active = fixture();
    const receipt = await captureNativeIdentity({ request, phase: 'test' }, active);
    const quiet = { [`/sys/fs/cgroup${cgroup}/cgroup.events`]: 'populated 0\nfrozen 0\n', [`/sys/fs/cgroup${cgroup}/cgroup.procs`]: '' };
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, fixture({ noProc: true, extra: quiet }))).toBeNull();
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, fixture({
      show: systemctl({ state: 'inactive', sub: 'dead', mainPid: 0, invocation: '1'.repeat(32) }), extra: quiet, noProc: true,
    }))).toBeNull();
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, fixture({
      show: systemctl({ state: 'inactive', sub: 'dead', mainPid: 0 }), extra: {
        ...quiet,
        [`/sys/fs/cgroup${cgroup}/child/cgroup.events`]: 'populated 1\nfrozen 0\n',
        [`/sys/fs/cgroup${cgroup}/child/cgroup.procs`]: '777\n',
      }, noProc: true,
    }))).toBeNull();
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, fixture({
      show: systemctl({ state: 'inactive', sub: 'dead', mainPid: 0 }), extra: quiet,
      bootValues: [bootId, 'ffffffff-ffff-ffff-ffff-ffffffffffff'], noProc: true,
    }))).toBeNull();
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, { ...active, execFile: async () => { throw new Error('timeout'); } })).toBeNull();
  });

  it('rejects a saved PID identity if its start ticks changed before observation', async () => {
    const receipt = await captureNativeIdentity({ request, phase: 'test' }, fixture());
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, fixture({ procStat: statText('998878') }))).toBeNull();
  });

  it('accepts RemainAfterExit active/exited only with recorded PID, empty recursive cgroup, and absent process', async () => {
    const receipt = await captureNativeIdentity({ request, phase: 'test' }, fixture());
    const exited = fixture({
      show: systemctl({ state: 'active', sub: 'exited', mainPid: 0, execCode: 1, execStatus: 1 }),
      noProc: true, extra: { [`/sys/fs/cgroup${cgroup}/cgroup.events`]: 'populated 0\nfrozen 0\n', [`/sys/fs/cgroup${cgroup}/cgroup.procs`]: '' },
    });
    expect((await observeNativeIdentity({ request, identity: receipt.identity, receipt }, exited))?.state).toBe('dead');
    const stillPopulated = fixture({
      show: systemctl({ state: 'active', sub: 'exited', mainPid: 0, execCode: 1 }),
      extra: { [`/sys/fs/cgroup${cgroup}/cgroup.events`]: 'populated 1\nfrozen 0\n', [`/sys/fs/cgroup${cgroup}/cgroup.procs`]: '777\n' },
    });
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, stillPopulated)).toBeNull();
    const quietWithoutTerminalExit = fixture({
      show: systemctl({ state: 'active', sub: 'exited', mainPid: 0, execCode: 0 }), noProc: true,
      extra: { [`/sys/fs/cgroup${cgroup}/cgroup.events`]: 'populated 0\nfrozen 0\n', [`/sys/fs/cgroup${cgroup}/cgroup.procs`]: '' },
    });
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, quietWithoutTerminalExit)).toBeNull();
    const quietWithMainPid = fixture({
      show: systemctl({ state: 'active', sub: 'exited', mainPid: pid, execCode: 1 }), noProc: true,
      extra: { [`/sys/fs/cgroup${cgroup}/cgroup.events`]: 'populated 0\nfrozen 0\n', [`/sys/fs/cgroup${cgroup}/cgroup.procs`]: '' },
    });
    expect(await observeNativeIdentity({ request, identity: receipt.identity, receipt }, quietWithMainPid)).toBeNull();
  });
});
