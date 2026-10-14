import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { observeCanary, parsePacket } from './observe-canary.js';

const packet = JSON.stringify(['/usr/bin/systemd-run', '--unit=portfolio-qa-pilot-12345678-1234-1234-1234-123456789012-canary-chromium-userns', '--property=DynamicUser=yes', '--property=NoNewPrivileges=yes', '--property=PrivateNetwork=yes']);
const unit = 'portfolio-qa-pilot-12345678-1234-1234-1234-123456789012-canary-chromium-userns';
const depsFor = (overrides = {}) => {
  const files = new Map([
    [`/sys/fs/cgroup/system.slice/${unit}.service/cgroup.procs`, '20\n30\n40\n'],
    ['/proc/10/cgroup', `0::/system.slice/${unit}.service\n`],
    ['/proc/20/cgroup', `0::/system.slice/${unit}.service\n`],
    ['/proc/30/cgroup', `0::/system.slice/${unit}.service\n`],
    ['/proc/40/cgroup', '0::/user.slice/other.service\n'],
    ['/proc/20/comm', 'CrRendererMain\n'], ['/proc/30/comm', 'setup\n'],
    ['/proc/20/status', 'Uid:\t1000 1000 1000 1000\nSeccomp:\t2\nNoNewPrivs:\t1\n'],
    ['/proc/30/status', 'Uid:\t0 0 0 0\nSeccomp:\t0\nNoNewPrivs:\t0\n'],
    ['/proc/20/cmdline', '/usr/bin/chrome-headless-shell\0--type=renderer\0--password=secret\0'],
    ['/proc/30/cmdline', '/usr/bin/setup\0--env=SECRET\0'],
    ['/proc/20/attr/current', 'chrome_t\n'], ['/proc/30/attr/current', 'unconfined\n'],
    ['/proc/20/uid_map', '0 100000 65536\n'], ['/proc/30/uid_map', '0 0 4294967295\n'],
  ]);
  let writes = [];
  let samples = 0;
  const d = {
    argv: ['node', 'observe-canary.js', `/var/tmp/portfolio-qa-pilot.Abc123xy/canary.json`, createHash('sha256').update(packet).digest('hex')],
    uid: () => 0, readPacket: async () => Buffer.from(packet), lstat: async () => ({isFile:()=>true,isSymbolicLink:()=>false,uid:0,mode:0o100400}),
    readFile: async p => { if (p.endsWith('/canary.json')) return Buffer.from(packet); if (p.endsWith('/cgroup.procs')) return '20\n30\n40\n'; if (!files.has(p)) throw Object.assign(new Error(), {code:'ENOENT',path:p}); return files.get(p); },
    readlink: async p => p === '/proc/self/ns/net' ? 'net:[1]' : p.includes('/ns/user') ? 'user:[2]' : 'net:[3]',
    show: async key => ({ControlGroup:`/system.slice/${unit}.service`,MainPID:'10',InvocationID:'5d4193fd58e04884b3940295f4cb9c66'}[key] ?? ''),
    spawn: () => ({on(){}}), wait: async () => ({code:0,signal:null}), sleep: async()=>{ if (++samples > 0) d.finished = true; },
    open: async (name, flags, mode) => ({writeFile:async body=>writes.push({name:name.split('/').at(-1),body:JSON.parse(body),mode}),close:async()=>{}}),
    isFinished: () => d.finished,
    now: () => '2026-10-14T00:00:00.000Z', ...overrides,
  };
  d.writes = () => writes;
  return d;
};

describe('observeCanary', () => {
  it('classifies renderer by executable and --type despite a different comm', async () => {
    const d = depsFor();
    const result = await observeCanary(d);
    expect(result.observations.find(x => x.pid === 20)?.type).toBe('renderer');
    expect(result.observations.some(x => x.pid === 40)).toBe(false);
  });
  it('does not classify setup MainPID as Node', async () => {
    const d = depsFor({ show: async key => ({ControlGroup:`/system.slice/${unit}.service`,MainPID:'30',InvocationID:'5d4193fd58e04884b3940295f4cb9c66'}[key] ?? '') });
    const { observations } = await observeCanary(d);
    expect(observations.find(x => x.pid === 30)?.type).toBeUndefined();
    expect(d.writes()[0].body.observations.some(x => x.type === 'node')).toBe(false);
  });
  it('requires unit cgroup membership and valid invocation before reading argv', async () => {
    let argvReads = 0;
    const d = depsFor({ readFile: async p => { if (p.endsWith('/cmdline')) argvReads++; return depsFor().readFile(p); }, show: async key => ({ControlGroup:`/system.slice/${unit}.service`,MainPID:'10',InvocationID:''}[key] ?? '') });
    const { observations } = await observeCanary(d);
    expect(argvReads).toBe(0);
    expect(observations).toEqual([]);
  });
  it('rejects UUID-form InvocationID and reads no process argv', async () => {
    let argvReads = 0;
    const d = depsFor({
      readFile: async p => { if (p.endsWith('/cmdline')) argvReads++; return depsFor().readFile(p); },
      show: async key => ({ControlGroup:`/system.slice/${unit}.service`,MainPID:'10',InvocationID:'5d4193fd-58e0-4884-b394-0295f4cb9c66'}[key] ?? ''),
    });
    const { observations } = await observeCanary(d);
    expect(argvReads).toBe(0);
    expect(observations).toEqual([]);
  });
  it('records own read failures by pid, stage and code without error text', async () => {
    const d = depsFor({ readFile: async p => { if (p === '/proc/20/status') throw Object.assign(new Error('secret argv'), {code:'EACCES'}); return depsFor().readFile(p); } });
    const { errors } = await observeCanary(d);
    expect(errors).toContainEqual({pid:20,stage:'status',code:'EACCES'});
    expect(JSON.stringify(errors)).not.toContain('secret');
  });
  it('never persists raw argv or environment and writes output exclusively as 0600', async () => {
    const d = depsFor();
    const result = await observeCanary(d);
    expect(d.writes()[0]).toMatchObject({name:'canary-observations.json',mode:0o600});
    expect(JSON.stringify(result)).not.toMatch(/password|secret|SECRET/);
    expect(d.writes()[0].body).toHaveProperty('hostNet');
    expect(d.writes()[0].body).toHaveProperty('result');
    expect(d.writes()[0].body).toHaveProperty('observations');
    expect(d.writes()[0].body).toHaveProperty('errors');
  });
  it('imports without running the root CLI', async () => {
    const module = await import('./observe-canary.js?side-effect-check');
    expect(typeof module.observeCanary).toBe('function');
  });
});

describe('parsePacket', () => {
  it('rejects bad paths, hash and altered systemd properties', () => {
    expect(() => parsePacket('/tmp/canary.json', 'a'.repeat(64), Buffer.from(packet))).toThrow();
    expect(() => parsePacket('/var/tmp/portfolio-qa-pilot.Abc123xy/canary.json', 'A'.repeat(64), Buffer.from(packet))).toThrow();
    expect(() => parsePacket('/var/tmp/portfolio-qa-pilot.Abc123xy/canary.json', 'a'.repeat(64), Buffer.from('[]'))).toThrow();
  });
});
