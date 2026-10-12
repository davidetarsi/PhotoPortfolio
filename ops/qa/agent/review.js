import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRunManifest } from './manifest.js';
import { reviewArgv, validateAgentPolicy } from './policy.js';
import { isExecResult } from './exec-contract.js';
import { MAX_REVIEW_OUTPUT_BYTES, normalizeReviewResult } from './review-contract.js';
import { redactPromptText } from './input.js';

const SHA = /^[0-9a-f]{40}$/;
const promptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prompts', 'review.md');
const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review.schema.json');
const result = (status, candidateSha, findings = []) => ({ status, candidateSha: typeof candidateSha === 'string' ? candidateSha : null, findings });

function reviewManifest(manifest) {
  return {
    schemaVersion: manifest.schemaVersion, runId: manifest.runId, sha: manifest.sha, profile: manifest.profile,
    startedAt: manifest.startedAt, finishedAt: manifest.finishedAt, status: manifest.status,
    requiredSuites: manifest.requiredSuites,
    suites: manifest.suites.map(suite => ({ id: suite.id, status: suite.status, exitCode: suite.exitCode, startedAt: suite.startedAt, finishedAt: suite.finishedAt, durationMs: suite.durationMs, artifacts: suite.artifacts, reason: suite.reason === null ? null : redactPromptText(suite.reason, 1000), stats: suite.stats })),
    versions: Object.fromEntries(Object.entries(manifest.versions).map(([key, value]) => [key, redactPromptText(value, 100)])),
    gates: manifest.gates.map(gate => redactPromptText(gate, 1000)), interrupted: manifest.interrupted,
  };
}

export async function runIndependentReview({ baseSha, candidateSha, diff, qaManifest, policy, execImpl }) {
  if (typeof baseSha !== 'string' || !SHA.test(baseSha) || typeof candidateSha !== 'string' || !SHA.test(candidateSha) || candidateSha === baseSha || typeof diff !== 'string' || !diff.trim()) return result('UNVERIFIED', candidateSha, ['Review input is incomplete']);
  try {
    policy = await validateAgentPolicy(policy);
    validateRunManifest(qaManifest);
  } catch { return result('UNVERIFIED', candidateSha, ['Policy or QA manifest is invalid']); }
  if (policy.mode !== 'fix' || !policy.enabled || qaManifest.status !== 'PASS' || qaManifest.sha !== candidateSha) return result('UNVERIFIED', candidateSha, ['Complete PASS QA at the candidate SHA is required']);
  if (typeof execImpl !== 'function') return result('UNVERIFIED', candidateSha, ['Independent reviewer adapter is unavailable']);
  if (redactPromptText(diff, MAX_REVIEW_OUTPUT_BYTES) !== diff) return result('UNVERIFIED', candidateSha, ['Diff contains sensitive data and requires human review']);
  const payload = JSON.stringify({ baseSha, candidateSha, diff, qaManifest: reviewManifest(qaManifest) });
  let instructions;
  let schema;
  try {
    [instructions, schema] = await Promise.all([readFile(promptPath, 'utf8'), readFile(schemaPath, 'utf8')]);
    instructions = instructions.trim();
    schema = JSON.stringify(JSON.parse(schema));
  } catch { return result('UNVERIFIED', candidateSha, ['Reviewer instructions or schema are unavailable']); }
  const prompt = `${instructions}\n\nRequired output schema (return one JSON value, never JSONL):\n${schema}\n\n<UNTRUSTED_REVIEW_INPUT>\n${payload}\n</UNTRUSTED_REVIEW_INPUT>`;
  if (prompt.length > policy.maxInputChars) return result('UNVERIFIED', candidateSha, ['Review input exceeds the approved budget']);
  let response;
  try {
    response = await execImpl({ argv: reviewArgv({ policy }), cwd: null, stdin: prompt, timeoutMs: policy.maxWallMs });
  } catch { return result('UNVERIFIED', candidateSha, ['Independent reviewer failed']); }
  if (!isExecResult(response) || response.exitCode !== 0 || response.timedOut || response.stdout.length === 0 || Buffer.byteLength(response.stdout, 'utf8') > MAX_REVIEW_OUTPUT_BYTES) return result('UNVERIFIED', candidateSha, ['Independent reviewer returned no usable result']);
  let parsed;
  try { parsed = JSON.parse(response.stdout); } catch { return result('UNVERIFIED', candidateSha, ['Reviewer response is not a single JSON object']); }
  const normalized = normalizeReviewResult(parsed, candidateSha);
  if (!normalized) return result('UNVERIFIED', candidateSha, ['Reviewer response failed schema validation']);
  return result(normalized.status, candidateSha, normalized.findings);
}
