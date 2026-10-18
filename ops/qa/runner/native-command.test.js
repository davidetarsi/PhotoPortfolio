import { describe, expect, it } from 'vitest';
import { buildNativeCommand } from './native-command.js';

const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' };

describe('buildNativeCommand', () => {
  it('builds a fixed, non-launching systemd-run argv for each phase', () => {
    for (const phase of ['prepare', 'test']) {
      const argv = buildNativeCommand({ request, phase });
      expect(Object.isFrozen(argv)).toBe(true);
      expect(argv[0]).toBe('/usr/bin/systemd-run');
      expect(argv).toContain(`--unit=portfolio-qa-${request.runId}-${phase}.service`);
      expect(argv).toContain('--property=Type=exec');
      expect(argv).toContain('--property=User=portfolio-qa');
      expect(argv).toContain('--property=Slice=portfolio-qa.slice');
      expect(argv).toContain('--property=CapabilityBoundingSet=');
      expect(argv).toContain('--property=ProtectControlGroups=yes');
      expect(argv).toContain('--property=MountAPIVFS=yes');
      expect(argv).toContain('--property=PrivateNetwork=yes');
      expect(argv).toContain('--property=RemainAfterExit=yes');
      expect(argv).not.toContain('--wait');
      expect(argv).not.toContain('--collect');
      expect(argv).toContain('--');
      expect(argv.slice(argv.indexOf('--') + 1)).toEqual([
        '/opt/portfolio-qa/runtime/bin/node',
        '/opt/portfolio-qa/controller/ops/qa/runner/worker.js',
        '--phase', phase,
      ]);
      expect(argv.join(' ')).toContain('/gate');
      expect(argv.join(' ')).toContain('/request.json');
      expect(argv.filter(arg => arg.startsWith('--property=BindReadOnlyPaths=')).length).toBe(1);
      expect(argv.filter(arg => arg.startsWith('--property=BindPaths=')).length).toBe(1);
      expect(argv.join(' ')).not.toMatch(/(?:^|[:=])\/home(?:\/|$)|docker|backup|--uid|--gid/i);
    }
  });

  it('pins resource limits and rejects malformed request or phase input', () => {
    const argv = buildNativeCommand({ request, phase: 'prepare' });
    for (const property of ['CPUQuota=200%', 'MemoryHigh=2G', 'MemoryMax=3G', 'TasksMax=256', 'RuntimeMaxSec=45min', 'TimeoutStopSec=10s', 'KillMode=control-group', 'Restart=no', 'UMask=0077']) {
      expect(argv).toContain(`--property=${property}`);
    }
    expect(() => buildNativeCommand({ request: { ...request, runId: '../bad' }, phase: 'prepare' })).toThrow();
    expect(() => buildNativeCommand({ request: { ...request, argv: ['evil'] }, phase: 'prepare' })).toThrow();
    expect(() => buildNativeCommand({ request, phase: 'other' })).toThrow();
  });
});
