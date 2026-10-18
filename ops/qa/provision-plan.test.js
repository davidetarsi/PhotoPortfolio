import { describe, expect, test } from 'vitest';
import { buildProvisionPlan } from './provision-plan.js';

const runtimeManifest = { schemaVersion: 1, node: { version: '22.12.0', sha256: 'a'.repeat(64) } };
const approval = {
  schemaVersion: 1, approvalId: 'synthetic', approvedBy: 'operator', approvedAt: '2026-10-18T10:00:00Z',
  planDigest: 'b'.repeat(64), recoveryConfirmed: true, maintenanceMode: 'defer', maintenanceReason: 'deferred',
  packageNames: [], offsite: { backend: 's3', registeredDestinationId: 'private-bucket', retentionDays: 30 }, sourceTransfer: 'bundle',
};
const readiness = {
  schemaVersion: 1, status: 'PASS', checkedAt: '2026-10-18T10:00:00Z', reasons: [],
  evidence: { offsiteVerifiedAt: '2026-10-18T09:59:00Z', archiveSha256: 'c'.repeat(64), recoveryConfirmed: true, maintenanceAccepted: true, postBootVerified: false },
};

describe('buildProvisionPlan', () => {
  test('produces stable review-only descriptors and digest independent of object key order', () => {
    const first = buildProvisionPlan({ approval, readiness, runtimeManifest, now: new Date('2026-10-18T10:01:00Z') });
    const second = buildProvisionPlan({ approval: Object.fromEntries(Object.entries(approval).reverse()), readiness, runtimeManifest: { node: { sha256: 'a'.repeat(64), version: '22.12.0' }, schemaVersion: 1 }, now: new Date('2026-10-18T10:01:00Z') });
    expect(first.planDigest).toBe(second.planDigest);
    expect(first.executable).toBe(false);
    expect(first.blockers).toEqual(expect.arrayContaining([expect.stringMatching(/native|remote/i)]));
    expect(buildProvisionPlan({ approval: { ...approval, planDigest: first.planDigest }, readiness, runtimeManifest, now: new Date('2026-10-18T10:01:00Z') }).blockers)
      .toEqual(['NATIVE_OWNERSHIP_UNVERIFIED', 'REMOTE_INSTALL_GATE_REQUIRED']);
    expect(() => { first.operations[0].paths[0] = '/tmp/altered'; }).toThrow();
    expect(first.operations[0].paths[0]).toBe('/opt/portfolio-qa/controller');
    expect(first.planDigest).toBe(buildProvisionPlan({ runtimeManifest }).planDigest);
    expect(buildProvisionPlan({ approval, readiness, runtimeManifest: { ...runtimeManifest, node: { ...runtimeManifest.node, sha256: 'e'.repeat(64) } }, now: new Date('2026-10-18T10:01:00Z') }).planDigest)
      .not.toBe(first.planDigest);
  });

  test('rejects malformed or extended runtime manifests', () => {
    expect(() => buildProvisionPlan({ runtimeManifest: { ...runtimeManifest, browser: 'chromium' } })).toThrow();
    expect(() => buildProvisionPlan({ runtimeManifest: { ...runtimeManifest, node: { version: '22', sha256: 'A'.repeat(64) } } })).toThrow();
    expect(() => buildProvisionPlan({ runtimeManifest: { ...runtimeManifest, node: { ...runtimeManifest.node, version: '022.12.0' } } })).toThrow();
  });

  test('blocks missing or mismatched approval and stale, future, or malformed readiness', () => {
    const base = { approval, readiness, runtimeManifest, now: new Date('2026-10-18T10:01:00Z') };
    expect(buildProvisionPlan({ ...base, approval: undefined }).blockers).toContain('OPERATIONAL_APPROVAL_INVALID');
    expect(buildProvisionPlan({ ...base, approval: { ...approval, planDigest: 'd'.repeat(64) } }).blockers).toContain('APPROVAL_DIGEST_MISMATCH');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, status: 'BLOCKED' } }).blockers).toContain('READINESS_NOT_PASS');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, checkedAt: '2026-10-18T10:01:01Z' } }).blockers).toContain('READINESS_FUTURE');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, checkedAt: '2026-10-18T09:55:59Z' } }).blockers).toContain('READINESS_STALE');
    expect(buildProvisionPlan({ ...base, readiness: { status: 'PASS' } }).blockers).toContain('READINESS_MALFORMED');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, status: 'PASS', reasons: ['bad'] } }).blockers).toContain('READINESS_PASS_INCONSISTENT');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, evidence: { ...readiness.evidence, archiveSha256: null } } }).blockers).toContain('READINESS_PASS_INCONSISTENT');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, evidence: { ...readiness.evidence, offsiteVerifiedAt: null } } }).blockers).toContain('READINESS_PASS_INCONSISTENT');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, evidence: { ...readiness.evidence, offsiteVerifiedAt: '2026-10-18T10:02:00Z' } } }).blockers).toContain('OFFSITE_EVIDENCE_FUTURE');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, evidence: { ...readiness.evidence, offsiteVerifiedAt: '2026-10-17T09:59:59Z' } } }).blockers).toContain('OFFSITE_EVIDENCE_STALE');
    const rebootApproval = { ...approval, maintenanceMode: 'reboot', maintenanceReason: 'reboot planned', planDigest: buildProvisionPlan({ runtimeManifest }).planDigest };
    expect(buildProvisionPlan({ ...base, approval: rebootApproval, readiness: { ...readiness, evidence: { ...readiness.evidence, postBootVerified: false } } }).blockers)
      .toContain('READINESS_PASS_INCONSISTENT');
    expect(buildProvisionPlan({ ...base, now: 'not-a-clock' }).blockers).toContain('CLOCK_INVALID');
    expect(buildProvisionPlan({ ...base, readiness: { ...readiness, checkedAt: '2026-10-18T09:56:00Z' } }).blockers)
      .not.toContain('READINESS_STALE');
  });

  test('does not mutate caller evidence', () => {
    const evidence = structuredClone({ approval, readiness, runtimeManifest });
    expect(() => buildProvisionPlan({ ...evidence, now: new Date('2026-10-18T10:01:00Z') })).not.toThrow();
    expect(evidence).toEqual({ approval, readiness, runtimeManifest });
  });
});
