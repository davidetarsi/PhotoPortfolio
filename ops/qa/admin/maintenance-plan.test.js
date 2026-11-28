import { describe, expect, test } from 'vitest';
import { prepareMaintenance } from './maintenance-plan.js';

const approval = {
  schemaVersion: 1,
  approvalId: 'synthetic',
  approvedBy: 'test-owner',
  approvedAt: '2026-10-11T00:00:00Z',
  planDigest: 'a'.repeat(64),
  recoveryConfirmed: true,
  maintenanceMode: 'selected-packages-and-reboot',
  maintenanceReason: 'Approved package-only simulation fixture.',
  packageNames: ['ca-certificates', 'curl'],
  offsite: { backend: 's3', registeredDestinationId: 'fixture-r2', retentionDays: 30 },
  sourceTransfer: 'bundle',
};

describe('prepareMaintenance', () => {
  test('plans simulation for exactly the owner-approved package list without reboot commands', () => {
    const plan = prepareMaintenance({ approval, observedPackages: ['curl', 'ca-certificates'] });

    expect(plan.argvs).toEqual([['apt-get', '--simulate', 'install', '--only-upgrade', 'ca-certificates', 'curl']]);
    expect(plan.requiresReboot).toBe(true);
    expect(plan.argvs.flat().join(' ')).not.toMatch(/full-upgrade|reboot/i);
    expect(plan.planDigest).toMatch(/^[a-f0-9]{64}$/);
  });

  test('rejects a changed package list and leaves deferred maintenance as a recorded risk', () => {
    expect(() => prepareMaintenance({ approval, observedPackages: ['curl'] })).toThrow(/package/i);
    expect(() => prepareMaintenance({ approval, observedPackages: ['curl'], mode: 'apply', applyAuthorization: {} }))
      .toThrow(/package/i);
    const plan = prepareMaintenance({ approval: { ...approval, maintenanceMode: 'defer', packageNames: [],
      maintenanceReason: 'Kernel update deferred pending live checks.' }, observedPackages: [] });
    expect(plan.argvs).toEqual([]);
    expect(plan.requiresReboot).toBe(false);
    expect(plan.maintenanceReason).toMatch(/deferred/i);
  });

  test('refuses apply before any execution when the operator-owned packet is absent', async () => {
    let calls = 0;
    expect(() => prepareMaintenance({ approval, observedPackages: approval.packageNames, mode: 'apply',
      applyAuthorization: {}, execImpl: async () => { calls += 1; } })).toThrow(/operator|root|packet/i);
    expect(calls).toBe(0);
  });
});
