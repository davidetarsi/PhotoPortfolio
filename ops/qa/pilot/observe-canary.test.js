import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, symlink, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { observeCanary, parsePacket } from './observe-canary.js';
import { USERNS_BROWSER_EXE } from './apparmor-policy.js';

const packet = JSON.stringify(['/usr/bin/systemd-run', '--unit=portfolio-qa-pilot-12345678-1234-1234-1234-123456789012-canary-chromium-userns', '--property=DynamicUser=yes', '--property=NoNewPrivileges=yes', '--property=PrivateNetwork=yes']);
const unit = 'portfolio-qa-pilot-12345678-1234-1234-1234-123456789012-canary-chromium-userns';
const statLine = (pid, comm = 'worker', start = '987654') => `${pid} (${comm}) ${['S', ...Array(18).fill('0'), start].join(' ')}`;
const depsFor = (overrides = {}) => {
  const files = new Map([
    [`/sys/fs/cgroup/system.slice/${unit}.service/cgroup.procs`, '10\n20\n30\n40\n'],
    ['/proc/10/cgroup', `0::/system.slice/${unit}.service\n`],
    ['/proc/20/cgroup', `0::/system.slice/${unit}.service\n`],
    ['/proc/30/cgroup', `0::/system.slice/${unit}.service\n`],
    ['/proc/40/cgroup', '0::/user.slice/other.service\n'],
    ['/proc/10/status', 'Uid:\t1000 1000 1000 1000\nSeccomp:\t2\nNoNewPrivs:\t1\n'],
    ['/proc/10/stat', statLine(10, 'node ) with (spaces)'),],
    ['/proc/10/cmdline', '/runtime/bin/node\0observer.js\0'],
    ['/proc/10/comm', 'MainThread\n'],
    ['/proc/20/comm', 'MainThread\n'], ['/proc/30/comm', 'setup\n'],
    ['/proc/20/status', 'Uid:\t1000 1000 1000 1000\nSeccomp:\t2\nNoNewPrivs:\t1\n'],
    ['/proc/30/status', 'Uid:\t0 0 0 0\nSeccomp:\t0\nNoNewPrivs:\t0\n'],
    ['/proc/20/stat', statLine(20, 'chrome renderer)')],
    ['/proc/30/stat', statLine(30, 'chrome (renderer)')],
    ['/proc/20/cmdline', '/rewritten-argv0\0'],
    ['/proc/30/cmdline', '/usr/bin/setup\0--env=SECRET\0'],
    ['/proc/10/attr/current', 'node_t\n'], ['/proc/20/attr/current', 'chrome_t\n'], ['/proc/30/attr/current', 'unconfined\n'],
    ['/proc/10/uid_map', '0 100000 65536\n'],
    ['/proc/20/uid_map', '0 100000 65536\n'], ['/proc/30/uid_map', '0 0 4294967295\n'],
  ]);
  let writes = [];
  let samples = 0;
  const d = {
    argv: ['node', 'observe-canary.js', `/var/tmp/portfolio-qa-pilot.Abc123xy/canary.json`, createHash('sha256').update(packet).digest('hex')],
    uid: () => 0, readPacket: async () => Buffer.from(packet), lstat: async () => ({isFile:()=>true,isSymbolicLink:()=>false,uid:0,mode:0o100400}),
    readFile: async p => {
      if (p.endsWith('/canary.json')) return Buffer.from(packet);
      if (p.endsWith('/cgroup.procs')) return '10\n20\n30\n40\n';
      if (p.endsWith('/status')) {
        const pid = Number(p.split('/')[2]);
        return `${files.get(p)}NSpid:\t${pid}${pid === 30 ? ' 2' : ''}\n`;
      }
      if (!files.has(p)) throw Object.assign(new Error(), {code:'ENOENT',path:p});
      return files.get(p);
    },
    readlink: async p => p === '/proc/self/ns/net' ? 'net:[1]' : p.includes('/ns/user') ? 'user:[2]' : 'net:[3]',
    stat: async p => {
      const inode = p === '/var/tmp/portfolio-qa-pilot.Abc123xy/runtime/bin/node' ? 10
        : p === USERNS_BROWSER_EXE ? 20
        : p === '/proc/10/exe' ? 10 : p === '/proc/20/exe' ? 20 : p === '/proc/30/exe' ? 30 : 40;
      return {dev:1,ino:inode,isFile:()=>true};
    },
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
  it('does not infer a Chromium role from rewritten argv0 without --type', async () => {
    const base = depsFor();
    const reads = [];
    const result = await observeCanary(depsFor({ readFile: async p => {
      reads.push(p);
      if (p.endsWith('/cmdline')) throw new Error('cmdline must not be read');
      return base.readFile(p);
    } }));
    expect(result.observations.find(x => x.pid === 20)).toMatchObject({
      type:'unknown', executableKind:'chromium', classificationReason:'role-not-attested', startTimeTicks:'987654', nsPids:[20],
    });
    expect(reads.some(p => p.endsWith('/cmdline'))).toBe(false);
  });
  it('classifies Node MainPID from executable despite MainThread comm', async () => {
    const { observations } = await observeCanary(depsFor());
    expect(observations.find(x => x.pid === 10)).toMatchObject({type:'node',mainPidDiagnostic:true,uid:'1000 1000 1000 1000'});
  });
  it('keeps an unrelated executable with a Chromium role flag as unknown', async () => {
    const base = depsFor();
    const { observations } = await observeCanary(depsFor({readFile: async p => p === '/proc/30/cmdline'
      ? '/usr/bin/setup\0--type=renderer\0' : base.readFile(p)}));
    expect(observations.find(x => x.pid === 30)).toMatchObject({type:'unknown',classificationReason:'unrecognized-executable'});
  });
  it('keeps the expected browser executable with an unknown role flag visible as unknown', async () => {
    const base = depsFor();
    const d = depsFor({readFile: async p => p === '/proc/20/cmdline'
      ? '/renamed\0--type=browser-process-unknown\0' : base.readFile(p)});
    const { observations } = await observeCanary(d);
    expect(observations.find(x => x.pid === 20)).toMatchObject({type:'unknown',executableKind:'chromium',classificationReason:'role-not-attested'});
  });
  it('keeps an unrelated setup MainPID unknown', async () => {
    const d = depsFor({ show: async key => ({ControlGroup:`/system.slice/${unit}.service`,MainPID:'30',InvocationID:'5d4193fd58e04884b3940295f4cb9c66'}[key] ?? '') });
    const { observations } = await observeCanary(d);
    expect(observations.find(x => x.pid === 30)).toMatchObject({type:'unknown',classificationReason:'unrecognized-executable'});
    expect(d.writes()[0].body.observations.some(x => x.type === 'node')).toBe(false);
  });
  it('requires unit cgroup membership and valid invocation before reading process metadata', async () => {
    let processReads = 0;
    const d = depsFor({ readFile: async p => { if (p.startsWith('/proc/') && !p.endsWith('/cgroup')) processReads++; return depsFor().readFile(p); }, show: async key => ({ControlGroup:`/system.slice/${unit}.service`,MainPID:'10',InvocationID:''}[key] ?? '') });
    const { observations } = await observeCanary(d);
    expect(processReads).toBe(0);
    expect(observations).toEqual([]);
  });
  it('rejects UUID-form InvocationID and reads no process argv', async () => {
    let processReads = 0;
    const d = depsFor({
      readFile: async p => { if (p.startsWith('/proc/') && !p.endsWith('/cgroup')) processReads++; return depsFor().readFile(p); },
      show: async key => ({ControlGroup:`/system.slice/${unit}.service`,MainPID:'10',InvocationID:'5d4193fd-58e0-4884-b394-0295f4cb9c66'}[key] ?? ''),
    });
    const { observations } = await observeCanary(d);
    expect(processReads).toBe(0);
    expect(observations).toEqual([]);
  });
  it('records own read failures by pid, stage and code without error text', async () => {
    const d = depsFor({ readFile: async p => { if (p === '/proc/20/status') throw Object.assign(new Error('secret argv'), {code:'EACCES'}); return depsFor().readFile(p); } });
    const { errors } = await observeCanary(d);
    expect(errors).toContainEqual({pid:20,stage:'status',code:'EACCES'});
    expect(JSON.stringify(errors)).not.toContain('secret');
  });
  it('keeps a root Node MainPID unknown with available metadata', async () => {
    const d = depsFor({readFile: async p => p === '/proc/10/status'
      ? 'Uid:\t0 0 0 0\nSeccomp:\t2\nNoNewPrivs:\t1\nNSpid:\t10\n' : depsFor().readFile(p)});
    const { observations } = await observeCanary(d);
    expect(observations.find(x => x.pid === 10)).toMatchObject({type:'unknown',classificationReason:'node-not-main-or-nonroot',uid:'0 0 0 0'});
  });
  it('keeps a MainPID Node process with malformed UID metadata unknown', async () => {
    const d = depsFor({readFile: async p => p === '/proc/10/status'
      ? 'Uid:\t1000 1000\nSeccomp:\t2\nNoNewPrivs:\t1\nNSpid:\t10\n' : depsFor().readFile(p)});
    const { observations } = await observeCanary(d);
    expect(observations.find(x => x.pid === 10)).toMatchObject({type:'unknown',classificationReason:'node-not-main-or-nonroot'});
  });
  it('does not classify a non-main PID with the Node executable as Node', async () => {
    const d = depsFor({stat: async p => p === '/proc/20/exe'
      ? {dev:1,ino:10,isFile:()=>true} : depsFor().stat(p)});
    const { observations } = await observeCanary(d);
    expect(observations.find(x => x.pid === 20)).toMatchObject({type:'unknown',classificationReason:'node-not-main-or-nonroot'});
  });
  it('requires both device and inode to match the expected executable', async () => {
    const d = depsFor({stat: async p => {
      if (p === '/proc/20/exe') return {dev:2,ino:20,isFile:()=>true};
      return depsFor().stat(p);
    }});
    const { observations } = await observeCanary(d);
    expect(observations.find(x => x.pid === 20)).toMatchObject({type:'unknown',classificationReason:'unrecognized-executable'});
  });
  it.each([
    ['/var/tmp/portfolio-qa-pilot.Abc123xy/runtime/bin/node','ENOENT'],
    ['/var/tmp/portfolio-qa-pilot.Abc123xy/runtime/bin/node','EACCES'],
    ['/var/tmp/portfolio-qa-pilot.Abc123xy/runtime/bin/node','nonfile'],
    [USERNS_BROWSER_EXE,'ENOENT'],
    [USERNS_BROWSER_EXE,'EACCES'],
    [USERNS_BROWSER_EXE,'nonfile'],
  ])('rejects unavailable pinned identity %s (%s) before spawning', async (target, failure) => {
    let spawns = 0;
    const base = depsFor();
    const d = depsFor({
      stat: async p => {
        if (p === target && failure === 'nonfile') return {dev:1,ino:1,isFile:()=>false};
        if (p === target) throw Object.assign(new Error('private path detail'), {code:failure});
        return base.stat(p);
      },
      spawn: () => { spawns++; return {}; },
    });
    await expect(observeCanary(d)).rejects.toThrow('Pinned executable identity unavailable');
    expect(spawns).toBe(0);
    expect(d.writes()).toEqual([]);
  });
  it('uses one status snapshot for Node UID classification and persisted metadata', async () => {
    let reads = 0;
    const base = depsFor();
    const d = depsFor({readFile: async p => {
      if (p === '/proc/10/status') {
        reads++;
        return reads === 1 ? 'Uid:\t1234 1234 1234 1234\nSeccomp:\t2\nNoNewPrivs:\t1\nNSpid:\t10\n'
          : 'Uid:\t0 0 0 0\nSeccomp:\t0\nNoNewPrivs:\t0\nNSpid:\t10\n';
      }
      return base.readFile(p);
    }});
    const { observations } = await observeCanary(d);
    expect(reads).toBe(1);
    expect(observations.find(x => x.pid === 10)).toMatchObject({type:'node',uid:'1234 1234 1234 1234',seccomp:2,noNewPrivs:1});
  });
  it('drops a process sample when start time changes during collection', async () => {
    let reads = 0;
    const base = depsFor();
    const { observations, errors } = await observeCanary(depsFor({ readFile: async p => {
      if (p === '/proc/20/stat') return reads++ === 0 ? base.readFile(p) : statLine(20, 'chrome renderer)', '123456');
      return base.readFile(p);
    } }));
    expect(observations.some(x => x.pid === 20)).toBe(false);
    expect(errors).toContainEqual({pid:20,stage:'stat-after',code:'PID_REUSED'});
  });
  it('drops a process sample when it leaves the cgroup during collection', async () => {
    let reads = 0;
    const base = depsFor();
    const { observations, errors } = await observeCanary(depsFor({ readFile: async p => {
      if (p === '/proc/20/cgroup') return reads++ === 0 ? base.readFile(p) : '0::/system.slice/other.service\n';
      return base.readFile(p);
    } }));
    expect(observations.some(x => x.pid === 20)).toBe(false);
    expect(errors).toContainEqual({pid:20,stage:'membership-after',code:'PID_MOVED'});
  });
  it.each(['EACCES','ENOENT'])('keeps executable stat %s unknown and records only safe error fields', async code => {
    const d = depsFor({stat: async p => {
      if (p === '/proc/20/exe') throw Object.assign(new Error('sensitive detail'), {code});
      return depsFor().stat(p);
    }});
    const { observations, errors } = await observeCanary(d);
    expect(observations.find(x => x.pid === 20)).toMatchObject({type:'unknown',classificationReason:'executable-unavailable'});
    expect(errors).toContainEqual({pid:20,stage:'exe',code});
    expect(JSON.stringify(errors)).not.toContain('sensitive');
  });
  it('does not read process metadata for a PID outside the unit cgroup', async () => {
    const reads = [];
    const base = depsFor();
    const d = depsFor({readFile: async p => { reads.push(p); return base.readFile(p); },stat: async p => {
      if (p === '/proc/40/exe') throw new Error('must not reach executable stat');
      return base.stat(p);
    }});
    await observeCanary(d);
    expect(reads).toContain('/proc/40/cgroup');
    expect(reads.some(p => p.startsWith('/proc/40/') && p !== '/proc/40/cgroup')).toBe(false);
  });
  it('ignores samples when the unit invocation changes after its first valid ID', async () => {
    const ids = ['5d4193fd58e04884b3940295f4cb9c66','6d4193fd58e04884b3940295f4cb9c66','5d4193fd58e04884b3940295f4cb9c66'];
    let idReads = 0, sleeps = 0;
    const d = depsFor({
      show: async key => key === 'InvocationID' ? ids[Math.min(idReads++,2)]
        : ({ControlGroup:`/system.slice/${unit}.service`,MainPID:'10'}[key] ?? ''),
      sleep: async () => { if (++sleeps >= 2) d.finished = true; },
    });
    const { observations } = await observeCanary(d);
    expect(observations.length).toBe(3);
    expect(observations.every(x => x.invocationId === ids[0])).toBe(true);
  });
  it('uses real filesystem stat identities through observeCanary and follows a symlink alias', async () => {
    const temp = await mkdtemp(path.join(os.tmpdir(), 'qa05-exe-'));
    try {
      const node = path.join(temp, 'node');
      const browser = path.join(temp, 'browser');
      const alias = path.join(temp, 'browser-alias');
      const other = path.join(temp, 'other');
      await Promise.all([writeFile(node, 'node'), writeFile(browser, 'browser'), writeFile(other, 'other')]);
      await symlink(browser, alias);
      const base = depsFor();
      const realStat = async p => {
        const mapped = p === '/var/tmp/portfolio-qa-pilot.Abc123xy/runtime/bin/node' ? node
          : p === USERNS_BROWSER_EXE ? alias
          : p === '/proc/10/exe' ? node
          : p === '/proc/20/exe' ? browser
          : p === '/proc/30/exe' ? other : p;
        const info = await stat(mapped);
        return {...info,isFile:()=>info.isFile()};
      };
      const identityAlias = await realStat(USERNS_BROWSER_EXE);
      const identityBrowser = await realStat('/proc/20/exe');
      expect([identityAlias.dev,identityAlias.ino]).toEqual([identityBrowser.dev,identityBrowser.ino]);
      const d = depsFor({stat: realStat});
      const { observations } = await observeCanary(d);
      expect(observations.find(x => x.pid === 20)).toMatchObject({type:'unknown',executableKind:'chromium',classificationReason:'role-not-attested'});
      expect(observations.find(x => x.pid === 30)).toMatchObject({type:'unknown',classificationReason:'unrecognized-executable'});
    } finally { await rm(temp, {recursive:true,force:true}); }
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
