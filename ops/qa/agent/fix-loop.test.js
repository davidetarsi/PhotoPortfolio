import { expect, test, vi } from 'vitest';
import { createManifest, finalizeManifest, recordSuite } from '../../../scripts/qa/pipeline/manifest.js';
import { policyDigest } from './policy.js';
import { runFixLoop } from './fix-loop.js';

const at = '2026-10-12T00:00:00Z';
const baseSha = 'a'.repeat(40);
const candidateSha = 'b'.repeat(40);
const oracle = { baseSha, oracleSha256: 'd'.repeat(64), assertionId: 'nav.menu.visible', failureKind: 'assertion', oracleApproved: true };
async function fixPolicy(overrides = {}) {
  const value = { schemaVersion: 1, enabled: true, mode: 'fix', model: 'gpt-6-luna', reviewerModel: 'gpt-6.1-sol', maxAttempts: 2, maxWallMs: 1200000, maxInputChars: 8000, authMode: 'account', budgetApproved: true, allowedPaths: ['src/components/Nav.js'], ...overrides };
  return { ...value, policyDigest: await policyDigest(value) };
}
function manifest(sha, status = 'PASS') {
  let value = createManifest({ request: { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha, profile: 'core' }, versions: {}, startedAt: at });
  for (const id of value.requiredSuites) {
    const failed = status === 'FAIL' && id === 'unit';
    value = recordSuite(value, { id, status: failed ? 'FAIL' : 'PASS', exitCode: failed ? 1 : 0, startedAt: at, finishedAt: at, durationMs: 1, artifacts: [], reason: failed ? 'assertion failed' : null, stats: { passed: failed ? 0 : 1, failed: failed ? 1 : 0, skipped: 0 } });
  }
  return finalizeManifest(value, { finishedAt: at });
}
const diagnosis = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: baseSha, status: 'DIAGNOSED', findings: [{ suiteId: 'unit', summary: 'Navigation assertion failure', evidencePaths: ['runs/unit.log'], proposedPaths: ['src/components/Nav.js'] }], usage: { inputTokens: null, outputTokens: null }, reason: null };

test('missing trusted RED oracle stops without invoking implementer', async () => {
  const execImpl = vi.fn();
  const result = await runFixLoop({ diagnosis, policy: await fixPolicy(), baseSha, worktreeRoot: '/mock/worktree', execImpl, qaImpl: vi.fn(), reviewImpl: vi.fn() });
  expect(result.status).toBe('NEEDS_HUMAN');
  expect(execImpl).not.toHaveBeenCalled();
});

test.each([
  ['unapproved', { ...oracle, oracleApproved: false }],
  ['nonboolean approval', { ...oracle, oracleApproved: 'true' }],
  ['wrong base SHA', { ...oracle, baseSha: 'c'.repeat(40) }],
  ['non-assertion failure', { ...oracle, failureKind: 'crash' }],
])('does not trust RED evidence marked %s', async (_name, attestation) => {
  const execImpl = vi.fn();
  const result = await runFixLoop({ diagnosis, policy: await fixPolicy(), baseSha, worktreeRoot: '/mock/worktree', execImpl, qaImpl: vi.fn(async () => attestation), reviewImpl: vi.fn() });
  expect(result.status).toBe('NEEDS_HUMAN');
  expect(execImpl).not.toHaveBeenCalled();
});

test('requires exact approved RED oracle and same QA oracle on the candidate', async () => {
  const execImpl = vi.fn(async () => ({ changedPaths: ['src/components/Nav.js'], candidateSha, diff: 'safe-looking diff' }));
  const qaImpl = vi.fn(async ({ phase }) => phase === 'red' ? oracle : { ...oracle, manifest: manifest(candidateSha), candidateSha });
  const reviewImpl = vi.fn(async () => ({ status: 'APPROVED', candidateSha, findings: [] }));
  const result = await runFixLoop({ diagnosis, policy: await fixPolicy(), baseSha, worktreeRoot: '/mock/worktree', execImpl, qaImpl, reviewImpl });
  expect(result.status).toBe('ACCEPTED');
  expect(qaImpl).toHaveBeenCalledTimes(2);
});

test('rejected review gets at most one retry and then NEEDS_HUMAN with findings', async () => {
  const execImpl = vi.fn(async () => ({ changedPaths: ['src/components/Nav.js'], candidateSha, diff: 'diff' }));
  const qaImpl = vi.fn(async ({ phase }) => phase === 'red' ? oracle : { ...oracle, candidateSha, manifest: manifest(candidateSha) });
  const reviewImpl = vi.fn(async ({ attempt }) => ({ status: 'REJECTED', candidateSha, findings: [`finding ${attempt}`] }));
  const result = await runFixLoop({ diagnosis, policy: await fixPolicy(), baseSha, worktreeRoot: '/mock/worktree', execImpl, qaImpl, reviewImpl });
  expect(execImpl).toHaveBeenCalledTimes(2);
  expect(reviewImpl).toHaveBeenCalledTimes(2);
  expect(result.status).toBe('NEEDS_HUMAN');
  expect(result.attempts).toBe(2);
  expect(result.review.findings).toContain('finding 2');
  expect(execImpl.mock.calls[1][0].stdin).toContain('finding 1');
  expect(JSON.parse(execImpl.mock.calls[1][0].stdin.split('<UNTRUSTED_FIX_INPUT>\n')[1].split('\n</UNTRUSTED_FIX_INPUT>')[0]).diagnosis).toEqual(diagnosis);
});

test('wrong candidate SHA, invalid fix policy, or QA failure cannot be accepted', async () => {
  const execImpl = vi.fn(async () => ({ changedPaths: ['src/components/Nav.js'], candidateSha: 'c'.repeat(40), diff: 'diff' }));
  const qaImpl = vi.fn(async ({ phase }) => phase === 'red' ? oracle : { ...oracle, candidateSha: 'c'.repeat(40), manifest: manifest('c'.repeat(40), 'FAIL') });
  const reviewImpl = vi.fn(async () => ({ status: 'APPROVED', candidateSha: 'c'.repeat(40), findings: [] }));
  const result = await runFixLoop({ diagnosis, policy: await fixPolicy(), baseSha, worktreeRoot: '/mock/worktree', execImpl, qaImpl, reviewImpl });
  expect(result.status).not.toBe('ACCEPTED');
  expect(reviewImpl).not.toHaveBeenCalled();
  const missingBudget = await fixPolicy({ budgetApproved: false });
  expect((await runFixLoop({ diagnosis, policy: missingBudget, baseSha, worktreeRoot: '/mock/worktree', execImpl, qaImpl, reviewImpl })).status).toBe('NEEDS_HUMAN');
});

test.each([
  ['third attempt', { maxAttempts: 3 }],
  ['wall time over the cap', { maxWallMs: 1200001 }],
  ['missing reviewer', { reviewerModel: null }],
])('rejects fix policy with %s', async (_name, overrides) => {
  const execImpl = vi.fn();
  expect((await runFixLoop({ diagnosis, policy: await fixPolicy(overrides), baseSha, worktreeRoot: '/mock/worktree', execImpl, qaImpl: vi.fn(), reviewImpl: vi.fn() })).status).toBe('NEEDS_HUMAN');
  expect(execImpl).not.toHaveBeenCalled();
});

test('candidate QA must preserve oracle identity and the exact SHA', async () => {
  const execImpl = vi.fn(async () => ({ changedPaths: ['src/components/Nav.js'], candidateSha, diff: 'diff' }));
  const qaImpl = vi.fn(async ({ phase }) => phase === 'red' ? oracle : { ...oracle, oracleSha256: 'e'.repeat(64), candidateSha, manifest: manifest(candidateSha) });
  const reviewImpl = vi.fn();
  const result = await runFixLoop({ diagnosis, policy: await fixPolicy(), baseSha, worktreeRoot: '/mock/worktree', execImpl, qaImpl, reviewImpl });
  expect(result.status).toBe('NEEDS_HUMAN');
  expect(reviewImpl).not.toHaveBeenCalled();
});
