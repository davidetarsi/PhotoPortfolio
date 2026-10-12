import { expect, test } from 'vitest';
import { validatePatch } from './patch-policy.js';
import { isAllowedFrontendPath } from './frontend-path-policy.js';
import { policyDigest, validateAgentPolicy } from './policy.js';

const policy = { allowedPaths: ['src/components/Nav.js', 'src/components/nav.css'] };
const sha = letter => letter.repeat(40);

test('agent cannot rewrite the oracle or change an unlisted path', () => {
  const findings = validatePatch({ changedPaths: ['tests/e2e/visual.spec.js', 'scripts/qa/pipeline/run.js'], policy, baseSha: sha('a'), candidateSha: sha('b') });
  expect(findings.length).toBeGreaterThan(0);
});

test('requires exact relative allowlisted files and matching SHA forms', () => {
  expect(validatePatch({ changedPaths: ['src/components/Nav.js'], policy, baseSha: sha('a'), candidateSha: sha('b') })).toEqual([]);
  expect(validatePatch({ changedPaths: ['src/components/../components/Nav.js'], policy, baseSha: sha('a'), candidateSha: sha('b') })).not.toEqual([]);
  expect(validatePatch({ changedPaths: ['src/components/Nav.js'], policy, baseSha: sha('a'), candidateSha: sha('a') })).not.toEqual([]);
  expect(validatePatch({ changedPaths: ['src/components/Nav.js'], policy, baseSha: sha('a').toUpperCase(), candidateSha: sha('b') })).not.toEqual([]);
  expect(validatePatch({ changedPaths: ['src/worker.js'], policy: { allowedPaths: ['src/worker.js'] }, baseSha: sha('a'), candidateSha: sha('b') })).not.toEqual([]);
  expect(validatePatch({ changedPaths: ['src/styles/nav.css'], policy: { allowedPaths: ['src/styles/nav.css'] }, baseSha: sha('a'), candidateSha: sha('b') })).toEqual([]);
  expect(validatePatch({ changedPaths: ['src/styles/tokens.css'], policy: { allowedPaths: ['src/styles/tokens.css'] }, baseSha: sha('a'), candidateSha: sha('b') })).not.toEqual([]);
  expect(isAllowedFrontendPath('src/styles/nav.css')).toBe(true);
  expect(isAllowedFrontendPath('src/styles/footer.css')).toBe(true);
  expect(isAllowedFrontendPath('src/styles/photo-grid.css')).toBe(true);
  expect(isAllowedFrontendPath('src/styles/themes/personal.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/tokens/palette.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/THEMES/personal.css')).toBe(false);
  expect(isAllowedFrontendPath('src/components/.git/hooks/pre-commit.js')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/.codex/config.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/.env.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/hook/update.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/qa-oracles/expected.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/QAoracles/expected.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/QAoracles.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/hooks.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/tokens.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/theme.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/admin.css')).toBe(false);
  expect(isAllowedFrontendPath('src/styles/main.css')).toBe(false);
  expect(isAllowedFrontendPath('src/components/auth-widget.js')).toBe(false);
  expect(validatePatch({ changedPaths: ['src/styles/nav.css\u0000'], policy: { allowedPaths: ['src/styles/nav.css'] }, baseSha: sha('a'), candidateSha: sha('b') })).not.toEqual([]);
  expect(() => validatePatch({ changedPaths: ['src/components/Nav.js'], baseSha: sha('a'), candidateSha: sha('b') })).not.toThrow();
  expect(validatePatch({ changedPaths: ['src/components/Nav.js'], baseSha: sha('a'), candidateSha: sha('b') })).not.toEqual([]);
  expect(() => validatePatch(null)).not.toThrow();
  expect(validatePatch(null)).not.toEqual([]);
});

test('digest-bound fix policy accepts only account mode, Luna implementer and explicit reviewer', async () => {
  const base = { schemaVersion: 1, enabled: true, mode: 'fix', model: 'gpt-6-luna', reviewerModel: 'gpt-6.1-sol', maxAttempts: 2, maxWallMs: 1200000, maxInputChars: 8000, authMode: 'account', budgetApproved: true, allowedPaths: ['src/components/Nav.js', 'src/styles/nav.css'] };
  const valid = { ...base, policyDigest: await policyDigest(base) };
  expect(await validateAgentPolicy(valid)).toEqual(valid);
  for (const changes of [
    { maxAttempts: 3 }, { maxWallMs: 1200001 }, { reviewerModel: null }, { model: 'gpt-6-astra' },
    { authMode: 'api' }, { budgetApproved: false }, { allowedPaths: ['src/components/'] }, { allowedPaths: ['src/worker.js'] }, { allowedPaths: ['src/components/Nav.test.js'] }, { allowedPaths: ['src/styles/tokens.css'] },
  ]) {
    const changed = { ...base, ...changes };
    const policy = { ...changed, policyDigest: await policyDigest(changed) };
    await expect(validateAgentPolicy(policy)).rejects.toThrow();
  }
});

test('existing digest-bound diagnosis policy remains valid', async () => {
  const diagnosis = { schemaVersion: 1, enabled: true, mode: 'diagnose', model: 'gpt-6-luna', reviewerModel: null, maxAttempts: 1, maxWallMs: 600000, maxInputChars: 8000, authMode: 'account', budgetApproved: true, allowedPaths: [] };
  const policy = { ...diagnosis, policyDigest: await policyDigest(diagnosis) };
  expect(await validateAgentPolicy(policy)).toEqual(policy);
});
