import { describe, expect, test } from 'vitest';
import { recoverRun } from './recover.js';
import { CORE_SUITES } from '../../scripts/qa/pipeline/manifest.js';

const runId = '00000000-0000-4000-8000-000000000001';
const sha = 'a'.repeat(40);
const startedAt = '2026-10-12T10:00:00.000Z';
function runningManifest() {
  return {
    schemaVersion: 1, runId, sha, profile: 'core', startedAt, finishedAt: null,
    status: 'RUNNING', requiredSuites: [...CORE_SUITES], suites: [],
    versions: { node: '24', playwright: '1', wrangler: '4', os: 'linux', arch: 'x64' },
    gates: [], interrupted: false,
  };
}
function unitState(state = 'active', changes = {}) {
  const identity = { runId, sha, unit: 'portfolio-qa@run.service', cgroup: '/system.slice/portfolio-qa@run.service', bootId: 'boot-1', pid: 42, processStartTime: '9001' };
  return { schemaVersion: 1, trust: 'controller', observedAt: '2026-10-12T10:05:00.000Z', state,
    expected: { ...identity }, observed: { ...identity }, ...changes };
}

describe('recoverRun', () => {
  test('keeps a run RUNNING only when controller expected and observed identities match', () => {
    expect(recoverRun({ manifest: runningManifest(), unitState: unitState(), now: new Date('2026-10-12T10:06:00Z') }).status).toBe('RUNNING');
  });

  test('marks a confirmed interrupted unit CANCELLED with a coherent terminal manifest', () => {
    const recovered = recoverRun({ manifest: runningManifest(), unitState: unitState('dead'), now: new Date('2026-10-12T10:06:00Z') });
    expect(recovered).toMatchObject({ status: 'CANCELLED', interrupted: true, finishedAt: '2026-10-12T10:06:00.000Z' });
    expect(recovered.gates).toContain('Run interrupted; no automatic restart was attempted');
  });

  test('does not treat a reused PID or incomplete controller identity as evidence of death', () => {
    const reused = unitState('active');
    reused.observed.processStartTime = '9999';
    const ambiguous = recoverRun({ manifest: runningManifest(), unitState: reused, now: new Date('2026-10-12T10:06:00Z') });
    expect(ambiguous.status).toBe('UNVERIFIED');
    const missing = unitState('dead');
    delete missing.observed.bootId;
    expect(recoverRun({ manifest: runningManifest(), unitState: missing, now: new Date('2026-10-12T10:06:00Z') }).status).toBe('UNVERIFIED');
    expect(recoverRun({ manifest: runningManifest(), unitState: unitState('active', { observedAt: '2026-10-12T09:00:00.000Z' }), now: new Date('2026-10-12T10:06:00Z') }).status).toBe('UNVERIFIED');
  });

  test('rejects malformed, duplicate, mismatched, and nonterminal QA01 manifests closed', () => {
    const manifest = runningManifest();
    manifest.suites = [{ id: 'unit' }, { id: 'unit' }];
    expect(() => recoverRun({ manifest, unitState: unitState(), now: new Date('2026-10-12T10:06:00Z') })).toThrowError('Invalid recovery manifest');
    const invalidOutcome = runningManifest();
    invalidOutcome.suites = [{ id: 'unit', status: 'PASS' }];
    expect(() => recoverRun({ manifest: invalidOutcome, unitState: unitState(), now: new Date('2026-10-12T10:06:00Z') })).toThrowError('Invalid recovery manifest');
    expect(() => recoverRun({ manifest: { ...runningManifest(), extra: true }, unitState: unitState(), now: new Date('2026-10-12T10:06:00Z') })).toThrowError('Invalid recovery manifest');
    expect(recoverRun({ manifest: runningManifest(), unitState: unitState('dead', { expected: { runId, sha: 'b'.repeat(40) } }), now: new Date('2026-10-12T10:06:00Z') }).status).toBe('UNVERIFIED');
  });

  test('throws a documented TypeError for unrecoverable malformed input and rejects coercible identity arrays', () => {
    const manifest = runningManifest();
    delete manifest.gates;
    expect(() => recoverRun({ manifest, unitState: unitState(), now: new Date('2026-10-12T10:06:00Z') })).toThrowError('Invalid recovery manifest');
    const arraySha = runningManifest();
    arraySha.sha = ['a'.repeat(40)];
    expect(() => recoverRun({ manifest: arraySha, unitState: unitState(), now: new Date('2026-10-12T10:06:00Z') })).toThrowError('Invalid recovery manifest');
    const malformedIdentity = unitState();
    malformedIdentity.expected.sha = [sha];
    expect(recoverRun({ manifest: runningManifest(), unitState: malformedIdentity, now: new Date('2026-10-12T10:06:00Z') }).status).toBe('UNVERIFIED');
    expect(() => recoverRun({ manifest: null, unitState: unitState() })).toThrowError('Invalid recovery manifest');
  });

  test('preserves QA01 aggregation when recovery evidence is ambiguous', () => {
    const outcome = (status, exitCode, reason) => ({ id: 'unit', status, exitCode,
      startedAt: '2026-10-12T10:00:00.000Z', finishedAt: '2026-10-12T10:01:00.000Z', durationMs: 60000,
      artifacts: [], reason, stats: null });
    for (const [suiteStatus, exitCode, reason] of [['FAIL', 1, 'unit failure'], ['BLOCKED', null, 'preflight blocked']]) {
      const manifest = { ...runningManifest(), suites: [outcome(suiteStatus, exitCode, reason)] };
      const ambiguous = unitState('active');
      ambiguous.observed.bootId = 'different-boot';
      const recovered = recoverRun({ manifest, unitState: ambiguous, now: new Date('2026-10-12T10:06:00Z') });
      expect(recovered.status).toBe(suiteStatus);
      expect(recovered.gates).toContain('Recovery evidence is ambiguous; no dead/active claim or process action was made');
    }
  });
});
