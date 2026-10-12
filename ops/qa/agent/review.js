import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRunManifest } from './manifest.js';
import { reviewArgv, validateAgentPolicy } from './policy.js';

const SHA = /^[0-9a-f]{40}$/;
const promptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prompts', 'review.md');
const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review.schema.json');
const result = (status, candidateSha, findings = []) => ({ status, candidateSha: typeof candidateSha === 'string' ? candidateSha : null, findings });

export async function runIndependentReview({ baseSha, candidateSha, diff, qaManifest, policy, execImpl }) {
  if (typeof baseSha !== 'string' || !SHA.test(baseSha) || typeof candidateSha !== 'string' || !SHA.test(candidateSha) || candidateSha === baseSha || typeof diff !== 'string' || !diff.trim()) return result('UNVERIFIED', candidateSha, ['Review input is incomplete']);
  try {
    policy = await validateAgentPolicy(policy);
    validateRunManifest(qaManifest);
  } catch { return result('UNVERIFIED', candidateSha, ['Policy or QA manifest is invalid']); }
  if (policy.mode !== 'fix' || !policy.enabled || qaManifest.status !== 'PASS' || qaManifest.sha !== candidateSha) return result('UNVERIFIED', candidateSha, ['Complete PASS QA at the candidate SHA is required']);
  if (typeof execImpl !== 'function') return result('UNVERIFIED', candidateSha, ['Independent reviewer adapter is unavailable']);
  const payload = JSON.stringify({ baseSha, candidateSha, diff, qaManifest });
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
  if (!response || response.exitCode !== 0 || response.timedOut === true || typeof response.stdout !== 'string') return result('UNVERIFIED', candidateSha, ['Independent reviewer returned no usable result']);
  let parsed;
  try { parsed = JSON.parse(response.stdout); } catch { return result('UNVERIFIED', candidateSha, ['Reviewer response is not a single JSON object']); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).sort().join(',') !== 'candidateSha,findings,status' || !['APPROVED', 'REJECTED', 'UNVERIFIED'].includes(parsed.status) || parsed.candidateSha !== candidateSha || !Array.isArray(parsed.findings) || !parsed.findings.every(item => typeof item === 'string' && item.length <= 1000)) return result('UNVERIFIED', candidateSha, ['Reviewer response failed schema validation']);
  return result(parsed.status, candidateSha, parsed.findings);
}
