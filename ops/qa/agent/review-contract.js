import { redactPromptText } from './input.js';

export const MAX_REVIEW_OUTPUT_BYTES = 65536;
export const MAX_REVIEW_FINDINGS = 20;

export function normalizeReviewResult(value, candidateSha) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'candidateSha,findings,status' || value.candidateSha !== candidateSha || !['APPROVED', 'REJECTED', 'UNVERIFIED'].includes(value.status) || !Array.isArray(value.findings) || value.findings.length > MAX_REVIEW_FINDINGS || !value.findings.every(item => typeof item === 'string' && item.length <= 1000) || (value.status === 'APPROVED' && value.findings.length !== 0)) return null;
  return { status: value.status, candidateSha, findings: value.findings.map(item => redactPromptText(item, 1000)) };
}
