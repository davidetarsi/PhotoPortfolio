import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateDiagnosisEnvelope } from './diagnosis-validation.js';
import { isExecResult } from './exec-contract.js';
import { redactPromptText } from './input.js';
import { validateRunManifest } from './manifest.js';
import { validatePatch } from './patch-policy.js';
import { validateAgentPolicy } from './policy.js';
import { normalizeReviewResult } from './review-contract.js';

const SHA = /^[0-9a-f]{40}$/;
const promptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prompts', 'fix.md');
const emptyReview = () => ({ status: 'UNVERIFIED', findings: [] });
const result = (status, baseSha, candidateSha, attempts, review, evidencePaths = []) => ({ status, baseSha, candidateSha, attempts, review, evidencePaths });
const sameOracle = (left, right) => left && right && left.baseSha === right.baseSha && left.oracleSha256 === right.oracleSha256 && left.assertionId === right.assertionId && left.failureKind === right.failureKind && left.oracleApproved === true && right.oracleApproved === true;

function validOracle(value, baseSha) {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === 'assertionId,baseSha,failureKind,oracleApproved,oracleSha256' && value.baseSha === baseSha && typeof value.oracleSha256 === 'string' && /^[0-9a-f]{64}$/.test(value.oracleSha256) && typeof value.assertionId === 'string' && /^[A-Za-z0-9._:-]{1,200}$/.test(value.assertionId) && value.failureKind === 'assertion' && value.oracleApproved === true;
}

function diagnosisForPrompt(diagnosis) {
  return {
    schemaVersion: diagnosis.schemaVersion, runId: diagnosis.runId, sha: diagnosis.sha, status: diagnosis.status,
    findings: diagnosis.findings.map(finding => ({ suiteId: finding.suiteId, summary: redactPromptText(finding.summary, 1000), evidencePaths: finding.evidencePaths, proposedPaths: finding.proposedPaths })),
    usage: { inputTokens: diagnosis.usage.inputTokens, outputTokens: diagnosis.usage.outputTokens },
    reason: diagnosis.reason === null ? null : redactPromptText(diagnosis.reason, 1000),
  };
}

function exactKeys(value, keys) {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

export async function runFixLoop({ diagnosis, policy, baseSha, worktreeRoot, execImpl, inspectCandidateImpl, qaImpl, reviewImpl }) {
  let safePolicy;
  try { safePolicy = await validateAgentPolicy(policy); } catch { return result('NEEDS_HUMAN', baseSha, null, 0, emptyReview()); }
  if (!safePolicy.enabled || safePolicy.mode !== 'fix' || safePolicy.authMode !== 'account' || safePolicy.budgetApproved !== true || typeof baseSha !== 'string' || !SHA.test(baseSha) || !validateDiagnosisEnvelope(diagnosis, { sha: baseSha, status: 'DIAGNOSED' }) || !worktreeRoot || typeof execImpl !== 'function' || typeof inspectCandidateImpl !== 'function' || typeof qaImpl !== 'function' || typeof reviewImpl !== 'function') return result('NEEDS_HUMAN', baseSha, null, 0, emptyReview());
  const proposed = [...new Set(diagnosis.findings.flatMap(finding => finding.proposedPaths))];
  if (proposed.length === 0 || validatePatch({ changedPaths: proposed, policy: safePolicy, baseSha, candidateSha: 'f'.repeat(40) }).some(finding => finding.startsWith('Path outside') || finding.includes('allowlist') || finding.includes('unsafe'))) return result('NEEDS_HUMAN', baseSha, null, 0, emptyReview());

  let red;
  try { red = await qaImpl({ phase: 'red', diagnosis, baseSha, worktreeRoot }); } catch { return result('NEEDS_HUMAN', baseSha, null, 0, emptyReview()); }
  if (!validOracle(red, baseSha)) return result('NEEDS_HUMAN', baseSha, null, 0, emptyReview());
  let instructions;
  try { instructions = (await readFile(promptPath, 'utf8')).trim(); } catch { return result('NEEDS_HUMAN', baseSha, null, 0, emptyReview()); }

  let previousFindings = [];
  let last = result('NEEDS_HUMAN', baseSha, null, 0, emptyReview());
  for (let attempt = 1; attempt <= safePolicy.maxAttempts; attempt += 1) {
    const prompt = `${instructions}\n\n<UNTRUSTED_FIX_INPUT>\n${JSON.stringify({ diagnosis: diagnosisForPrompt(diagnosis), allowlistedPaths: safePolicy.allowedPaths, redEvidence: { baseSha: red.baseSha, oracleSha256: red.oracleSha256, assertionId: red.assertionId, failureKind: red.failureKind }, previousReviewFindings: previousFindings.map(finding => redactPromptText(finding, 1000)) })}\n</UNTRUSTED_FIX_INPUT>`;
    if (prompt.length > safePolicy.maxInputChars) return result('NEEDS_HUMAN', baseSha, null, attempt - 1, last.review);
    let implementation;
    try {
      implementation = await execImpl({ phase: 'implement', argv: ['codex', 'exec', '--sandbox', 'workspace-write', '--ephemeral', '--model', safePolicy.model, '-'], cwd: worktreeRoot, stdin: prompt, timeoutMs: safePolicy.maxWallMs });
    } catch { return result('NEEDS_HUMAN', baseSha, null, attempt, last.review); }
    if (!isExecResult(implementation) || implementation.exitCode !== 0 || implementation.timedOut) return result('NEEDS_HUMAN', baseSha, null, attempt, last.review);
    let candidate;
    try { candidate = await inspectCandidateImpl({ worktreeRoot, baseSha, attempt, phase: 'inspect-candidate' }); }
    catch { return result('NEEDS_HUMAN', baseSha, null, attempt, last.review); }
    if (!exactKeys(candidate, ['candidateSha', 'changedPaths', 'diff']) || typeof candidate.diff !== 'string' || !candidate.diff.trim() || candidate.diff.length > 65536 || !Array.isArray(candidate.changedPaths) || candidate.changedPaths.length > 100) return result('NEEDS_HUMAN', baseSha, null, attempt, last.review);
    if (redactPromptText(candidate.diff, 65536) !== candidate.diff) return result('NEEDS_HUMAN', baseSha, candidate.candidateSha, attempt, emptyReview());
    const safeDiff = candidate.diff;
    const patchFindings = validatePatch({ changedPaths: candidate.changedPaths, policy: safePolicy, baseSha, candidateSha: candidate.candidateSha });
    if (patchFindings.length) return result('NEEDS_HUMAN', baseSha, candidate.candidateSha, attempt, { status: 'UNVERIFIED', findings: patchFindings });

    let qa;
    try { qa = await qaImpl({ phase: 'candidate', diagnosis: diagnosisForPrompt(diagnosis), baseSha, candidateSha: candidate.candidateSha, changedPaths: candidate.changedPaths, diff: safeDiff, redEvidence: red, worktreeRoot }); }
    catch { return result('NEEDS_HUMAN', baseSha, candidate.candidateSha, attempt, last.review); }
    let qaValid = false;
    try { validateRunManifest(qa?.manifest); qaValid = qa.manifest.status === 'PASS' && qa.manifest.sha === candidate.candidateSha && qa.candidateSha === candidate.candidateSha && sameOracle(red, qa); } catch { /* incomplete QA stays unverified */ }
    if (!qaValid) return result('NEEDS_HUMAN', baseSha, candidate.candidateSha, attempt, { status: 'UNVERIFIED', findings: ['Candidate QA is incomplete, failing, or does not attest the same approved oracle'] });

    let review;
    try { review = await reviewImpl({ baseSha, candidateSha: candidate.candidateSha, diff: safeDiff, qaManifest: qa.manifest, policy: safePolicy, attempt }); }
    catch { return result('NEEDS_HUMAN', baseSha, candidate.candidateSha, attempt, { status: 'UNVERIFIED', findings: ['Independent review failed'] }); }
    review = normalizeReviewResult(review, candidate.candidateSha) ?? { status: 'UNVERIFIED', candidateSha: candidate.candidateSha, findings: ['Review response did not match the candidate SHA or schema'] };
    last = result('NEEDS_HUMAN', baseSha, candidate.candidateSha, attempt, { status: review.status, findings: review.findings }, qa.manifest.suites.flatMap(suite => suite.artifacts));
    if (review.status === 'APPROVED') return result('ACCEPTED', baseSha, candidate.candidateSha, attempt, { status: review.status, findings: review.findings }, last.evidencePaths);
    if (review.status !== 'REJECTED') return last;
    previousFindings = review.findings;
  }
  return last;
}
