import { MAX_REVIEW_OUTPUT_BYTES } from './review-contract.js';

export function isExecResult(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === 'exitCode,stderr,stdout,timedOut' && (value.exitCode === null || Number.isInteger(value.exitCode)) && typeof value.stdout === 'string' && value.stdout.length <= MAX_REVIEW_OUTPUT_BYTES && typeof value.stderr === 'string' && value.stderr.length <= MAX_REVIEW_OUTPUT_BYTES && typeof value.timedOut === 'boolean';
}
