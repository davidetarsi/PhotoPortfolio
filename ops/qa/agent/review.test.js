import { expect, test, vi } from 'vitest';
import { createManifest, finalizeManifest, recordSuite } from '../../../scripts/qa/pipeline/manifest.js';
import { policyDigest } from './policy.js';
import { runIndependentReview } from './review.js';

const at = '2026-10-12T00:00:00Z';
const sha = 'b'.repeat(40);
async function fixPolicy(overrides = {}) {
  const value = { schemaVersion: 1, enabled: true, mode: 'fix', model: 'gpt-6-luna', reviewerModel: 'gpt-6.1-sol', maxAttempts: 2, maxWallMs: 1200000, maxInputChars: 8000, authMode: 'account', budgetApproved: true, allowedPaths: ['src/components/Nav.js'], ...overrides };
  return { ...value, policyDigest: await policyDigest(value) };
}
function passManifest(runSha = sha) {
  let manifest = createManifest({ request: { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: runSha, profile: 'core' }, versions: {}, startedAt: at });
  for (const id of manifest.requiredSuites) manifest = recordSuite(manifest, { id, status: 'PASS', exitCode: 0, startedAt: at, finishedAt: at, durationMs: 1, artifacts: [], reason: null, stats: { passed: 1, failed: 0, skipped: 0 } });
  return finalizeManifest(manifest, { finishedAt: at });
}

test('review requires complete PASS QA at the exact candidate SHA', async () => {
  const execImpl = vi.fn(async () => ({ exitCode: 0, stdout: JSON.stringify({ status: 'APPROVED', candidateSha: sha, findings: [] }), stderr: '', timedOut: false }));
  const result = await runIndependentReview({ baseSha: 'a'.repeat(40), candidateSha: sha, diff: 'diff', qaManifest: passManifest(), policy: await fixPolicy(), execImpl });
  expect(result).toEqual({ status: 'APPROVED', candidateSha: sha, findings: [] });
  expect(execImpl).toHaveBeenCalledTimes(1);
  expect(execImpl.mock.calls[0][0].stdin).toContain('diff');
});

test.each([
  ['manifest SHA mismatch', passManifest('c'.repeat(40))],
  ['QA is not PASS', { ...passManifest(), status: 'FAIL' }],
])('review is UNVERIFIED when %s', async (_name, qaManifest) => {
  const execImpl = vi.fn();
  const result = await runIndependentReview({ baseSha: 'a'.repeat(40), candidateSha: sha, diff: 'diff', qaManifest, policy: await fixPolicy(), execImpl });
  expect(result.status).toBe('UNVERIFIED');
  expect(execImpl).not.toHaveBeenCalled();
});

test('reviewer unavailable and malformed JSONL response are never approval', async () => {
  const qaManifest = passManifest();
  expect((await runIndependentReview({ baseSha: 'a'.repeat(40), candidateSha: sha, diff: 'd', qaManifest, policy: await fixPolicy() })).status).toBe('UNVERIFIED');
  const execImpl = vi.fn(async () => ({ exitCode: 0, stdout: '{"status":"APPROVED"}\n{"event":"turn.completed"}', stderr: '', timedOut: false }));
  expect((await runIndependentReview({ baseSha: 'a'.repeat(40), candidateSha: sha, diff: 'd', qaManifest, policy: await fixPolicy(), execImpl })).status).toBe('UNVERIFIED');
});

test.each([
  ['approval with warning', { status: 'APPROVED', candidateSha: sha, findings: ['Security change requires human approval'] }],
  ['approval with human gate', { status: 'APPROVED', candidateSha: sha, findings: [], needsHuman: true }],
  ['approval with wrong SHA', { status: 'APPROVED', candidateSha: 'c'.repeat(40), findings: [] }],
])('does not return APPROVED for %s', async (_name, body) => {
  const qaManifest = passManifest();
  qaManifest.versions.node = 'debugSecret=synthetic_sensitive_marker';
  const execImpl = vi.fn(async () => ({ exitCode: 0, stdout: JSON.stringify(body), stderr: '', timedOut: false }));
  const result = await runIndependentReview({ baseSha: 'a'.repeat(40), candidateSha: sha, diff: '<nav>safe markup</nav>', qaManifest, policy: await fixPolicy(), execImpl });
  expect(result.status).toBe('UNVERIFIED');
  expect(result.findings).not.toContain('Security change requires human approval');
  expect(execImpl.mock.calls[0][0].stdin).toContain('<nav>');
  expect(execImpl.mock.calls[0][0].stdin).not.toContain('synthetic_sensitive_marker');
});

test('sensitive diff is UNVERIFIED without invoking the reviewer', async () => {
  const execImpl = vi.fn(async () => ({ exitCode: 0, stdout: JSON.stringify({ status: 'APPROVED', candidateSha: sha, findings: [] }), stderr: '', timedOut: false }));
  const result = await runIndependentReview({ baseSha: 'a'.repeat(40), candidateSha: sha, diff: '<nav>email davide@example.test</nav>', qaManifest: passManifest(), policy: await fixPolicy(), execImpl });
  expect(result.status).toBe('UNVERIFIED');
  expect(execImpl).not.toHaveBeenCalled();
});

test('rejects oversized reviewer output before JSON parsing', async () => {
  const execImpl = vi.fn(async () => ({ exitCode: 0, stdout: `{"status":"APPROVED"}${' '.repeat(65536)}`, stderr: '', timedOut: false }));
  const result = await runIndependentReview({ baseSha: 'a'.repeat(40), candidateSha: sha, diff: 'diff', qaManifest: passManifest(), policy: await fixPolicy(), execImpl });
  expect(result.status).toBe('UNVERIFIED');
});

test('rejects output exceeding 64 KiB in UTF-8 bytes before parsing', async () => {
  const execImpl = vi.fn(async () => ({ exitCode: 0, stdout: 'é'.repeat(32769), stderr: '', timedOut: false }));
  const result = await runIndependentReview({ baseSha: 'a'.repeat(40), candidateSha: sha, diff: 'diff', qaManifest: passManifest(), policy: await fixPolicy(), execImpl });
  expect(result.status).toBe('UNVERIFIED');
  expect(execImpl).toHaveBeenCalledTimes(1);
});
