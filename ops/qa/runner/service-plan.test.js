import { describe, expect, it } from 'vitest';
import { buildServicePlan } from './service-plan.js';

const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' };
describe('buildServicePlan', () => {
  it('returns a deeply frozen, non-executable fixed packet with isolated phases and bounded resources', () => {
    const plan = buildServicePlan({ request });
    expect(plan).toMatchObject({ executable: false, runId: request.runId, blockers: ['OUTER_CONTROLLER_BINDING_OPEN', 'REGISTRY_EGRESS_ENFORCEMENT_OPEN'] });
    expect(plan.phases).toHaveLength(2);
    expect(plan.phases.every(phase => phase.request.source === `/var/lib/portfolio-qa/control/${request.runId}/request.json` && phase.request.target === '/request.json' && phase.request.owner === 0 && phase.request.mode === '0444' && phase.request.access === 'read-only')).toBe(true);
    for (const phase of plan.phases) {
      expect(phase.properties).toMatchObject({ Type: 'exec', Restart: 'no', KillMode: 'control-group', NoNewPrivileges: true, ProtectSystem: 'strict', ProtectHome: true, PrivateTmp: true, UMask: '0077' });
      expect(phase.properties).toMatchObject({ CPUQuota: '200%', MemoryHigh: '2G', MemoryMax: '3G', TasksMax: 256, RuntimeMaxSec: '45min', TimeoutStopSec: '10s', PrivateDevices: true, ProtectProc: 'invisible' });
      expect(phase.argv).toEqual(['/opt/portfolio-qa/runtime/bin/node', '/opt/portfolio-qa/controller/ops/qa/runner/worker.js', '--phase', phase.name]);
      expect(phase.argv).not.toContain('--no-sandbox');
      expect(phase.mounts.some(mount => mount.source === '/home' || mount.source === '/etc' || /backup|docker|other-job/i.test(mount.source))).toBe(false);
    }
    expect(plan.phases.find(item => item.name === 'test').properties.PrivateNetwork).toBe(true);
    expect(Object.isFrozen(plan.phases[0].mounts[0])).toBe(true);
    expect(() => { plan.phases[0].mounts[0].target = '/etc'; }).toThrow();
  });

  it('derives only fixed UUID paths and rejects caller path overrides or malformed IDs', () => {
    expect(() => buildServicePlan({ request: { ...request, workspace: '/tmp/evil' } })).toThrow();
    expect(() => buildServicePlan({ request: { ...request, runId: '../../x' } })).toThrow();
  });
});
