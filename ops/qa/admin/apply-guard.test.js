import { mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { assertApplyAuthorization, validateApplyPacket, verifyOperatorFile } from './apply-guard.js';

const approval = { schemaVersion: 1, approvalId: 'synthetic', planDigest: 'a'.repeat(64) };
const packet = {
  schemaVersion: 1,
  approval,
  programSha256: 'b'.repeat(64),
  gates: { restrictedCredentialsVerified: true, quotaVerified: true, passwordCustodyVerified: true,
    offsiteCopyVerified: true, scheduleApproved: true },
};
const registry = { schemaVersion: 1, destinations: [{ id: 'fixture-r2', backend: 's3' }] };
const dirs = [];

afterEach(async () => Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))));

describe('validateApplyPacket', () => {
  test('accepts only the matching approved packet, program digest, and registry schema', () => {
    expect(validateApplyPacket({ packet, registry, approval, expectedPlanDigest: approval.planDigest,
      programSha256: packet.programSha256 }).destinations).toEqual(registry.destinations);
  });

  test('allows first-upload gates without a prior offsite copy but requires it for maintenance', () => {
    const bootstrapPacket = { ...packet, gates: { ...packet.gates, offsiteCopyVerified: false } };
    expect(() => validateApplyPacket({ packet: bootstrapPacket, registry, approval,
      expectedPlanDigest: approval.planDigest, programSha256: packet.programSha256 })).not.toThrow();
    expect(() => validateApplyPacket({ packet: bootstrapPacket, registry, approval,
      expectedPlanDigest: approval.planDigest, programSha256: packet.programSha256,
      requiredGates: ['restrictedCredentialsVerified', 'quotaVerified', 'passwordCustodyVerified', 'offsiteCopyVerified'] }))
      .toThrow(/gate/i);
  });

  test('rejects a packet or program changed after approval', () => {
    expect(() => validateApplyPacket({ packet: { ...packet, approval: { ...approval, planDigest: 'c'.repeat(64) } },
      registry, approval, expectedPlanDigest: approval.planDigest, programSha256: packet.programSha256 })).toThrow(/digest/i);
    expect(() => validateApplyPacket({ packet, registry, approval, expectedPlanDigest: approval.planDigest,
      programSha256: 'c'.repeat(64) })).toThrow(/digest/i);
  });

  test('requires the exact running program and rejects non-root or symlinked protected files', async () => {
    const dir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa04-guard-')));
    dirs.push(dir);
    const ordinaryFile = path.join(dir, 'operator-packet.json');
    const alias = path.join(dir, 'operator-packet-link.json');
    await writeFile(ordinaryFile, '{"synthetic":true}', { mode: 0o600 });
    await symlink(ordinaryFile, alias);

    expect(() => verifyOperatorFile(alias)).toThrow(/symlink/i);
    expect(() => verifyOperatorFile(ordinaryFile)).toThrow(/owner/i);
    expect(() => assertApplyAuthorization({ approval, expectedPlanDigest: approval.planDigest,
      authorization: { approvalPacketPath: ordinaryFile, registryPath: ordinaryFile, programPath: '/tmp/other-program' } }))
      .toThrow(/program/i);
  });
});
