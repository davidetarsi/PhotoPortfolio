import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { validateBaselineApproval, verifyBaselineApprovalFiles } from './baseline-policy.js';

const temporaryRoots = [];
async function setup() {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'qa02-policy-')));
  temporaryRoots.push(root);
  const repositoryRoot = path.join(root, 'repository');
  const baselineRoot = path.join(root, 'owner', 'baselines');
  const approvalPath = path.join(root, 'owner', 'approval.json');
  await mkdir(path.join(repositoryRoot, 'tests'), { recursive: true });
  await mkdir(baselineRoot, { recursive: true });
  const bytes = Buffer.from('approved synthetic baseline');
  await writeFile(path.join(baselineRoot, 'atlas.png'), bytes);
  const files = [{ path: 'atlas.png' }];
  const approval = {
    schemaVersion: 1,
    environmentId: 'darwin-arm64-webkit-1.63.0-390x844-fonts-a1',
    files: [{ path: 'atlas.png', sha256: createHash('sha256').update(bytes).digest('hex') }],
    approvedBy: 'owner',
    approvedAt: '2026-10-11T00:00:00Z',
  };
  await writeFile(approvalPath, JSON.stringify(approval));
  return { root, repositoryRoot, baselineRoot, approvalPath, bytes, files, approval };
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map(root => rm(root, { recursive: true, force: true })));
});

test('approval must match the image digest and environment before comparison', async () => {
  const fixture = await setup();
  const input = {
    approval: fixture.approval,
    files: fixture.files,
    environmentId: fixture.approval.environmentId,
  };
  expect(() => validateBaselineApproval(input)).not.toThrow();
  expect(() =>
    validateBaselineApproval({ ...input, environmentId: 'linux-x64-webkit-1.63.0-390x844-fonts-a1' }),
  ).toThrow(/environment/i);
  expect(() =>
    validateBaselineApproval({ ...input, files: [{ ...fixture.files[0], sha256: 'b'.repeat(64) }] }),
  ).toThrow(/digest/i);
  fixture.approval.files[0].sha256 = 'a'.repeat(64);
  await writeFile(fixture.approvalPath, JSON.stringify(fixture.approval));
  const validated = validateBaselineApproval({ ...input, approval: fixture.approval });
  expect(() =>
    verifyBaselineApprovalFiles({
      approval: fixture.approval,
      approvalPath: fixture.approvalPath,
      baselineRoot: fixture.baselineRoot,
      repositoryRoot: fixture.repositoryRoot,
      validated,
    }),
  ).toThrow(/hash|digest/i);
});

test('missing, escaping, symlinked, or unapproved baseline files are rejected', async () => {
  const fixture = await setup();
  const approvalInput = { approval: fixture.approval, environmentId: fixture.approval.environmentId };
  expect(() => validateBaselineApproval({ ...approvalInput, files: [{ path: 'missing.png' }] })).toThrow(
    /case|list/i,
  );
  expect(() => validateBaselineApproval({ ...approvalInput, files: [{ path: '../approval.json' }] })).toThrow(
    /path|escape/i,
  );
  await rm(path.join(fixture.baselineRoot, 'atlas.png'));
  await symlink(fixture.approvalPath, path.join(fixture.baselineRoot, 'atlas.png'));
  const validated = validateBaselineApproval({ ...approvalInput, files: fixture.files });
  expect(() =>
    verifyBaselineApprovalFiles({
      approval: fixture.approval,
      approvalPath: fixture.approvalPath,
      baselineRoot: fixture.baselineRoot,
      repositoryRoot: fixture.repositoryRoot,
      validated,
    }),
  ).toThrow(/symlink|realpath|path/i);
});

test('approval provenance must be owner supplied outside the checkout', async () => {
  const fixture = await setup();
  await writeFile(path.join(fixture.repositoryRoot, 'approval.json'), JSON.stringify(fixture.approval));
  const validated = validateBaselineApproval({
    approval: fixture.approval,
    files: fixture.files,
    environmentId: fixture.approval.environmentId,
  });
  expect(() =>
    verifyBaselineApprovalFiles({
      approval: fixture.approval,
      files: fixture.files,
      environmentId: fixture.approval.environmentId,
      approvalPath: path.join(fixture.repositoryRoot, 'approval.json'),
      baselineRoot: fixture.baselineRoot,
      repositoryRoot: fixture.repositoryRoot,
      validated,
    }),
  ).toThrow(/owner|outside|checkout/i);
});

test('approval and baseline ancestor symlinks are rejected', async () => {
  const fixture = await setup();
  const ownerAlias = path.join(fixture.root, 'owner-alias');
  await symlink(path.dirname(fixture.approvalPath), ownerAlias);
  const validated = validateBaselineApproval({
    approval: fixture.approval,
    files: fixture.files,
    environmentId: fixture.approval.environmentId,
  });
  expect(() =>
    verifyBaselineApprovalFiles({
      approval: fixture.approval,
      approvalPath: path.join(ownerAlias, path.basename(fixture.approvalPath)),
      baselineRoot: fixture.baselineRoot,
      repositoryRoot: fixture.repositoryRoot,
      validated,
    }),
  ).toThrow(/ancestor.*symlink/i);
  expect(() =>
    verifyBaselineApprovalFiles({
      approval: fixture.approval,
      approvalPath: fixture.approvalPath,
      baselineRoot: ownerAlias,
      repositoryRoot: fixture.repositoryRoot,
      validated,
    }),
  ).toThrow(/ancestor.*symlink/i);
});

test('baseline roots cannot contain the repository or the job output', async () => {
  const fixture = await setup();
  const validated = validateBaselineApproval({
    approval: fixture.approval,
    files: fixture.files,
    environmentId: fixture.approval.environmentId,
  });
  expect(() =>
    verifyBaselineApprovalFiles({
      approval: fixture.approval,
      approvalPath: fixture.approvalPath,
      baselineRoot: fixture.root,
      repositoryRoot: fixture.repositoryRoot,
      validated,
    }),
  ).toThrow(/outside the checkout/i);
  expect(() =>
    verifyBaselineApprovalFiles({
      approval: fixture.approval,
      approvalPath: fixture.approvalPath,
      baselineRoot: fixture.baselineRoot,
      repositoryRoot: fixture.repositoryRoot,
      outDir: path.join(fixture.baselineRoot, 'job-output'),
      validated,
    }),
  ).toThrow(/outside the run output/i);
});

test('snapshot update flags are rejected by the compare policy', () => {
  expect(() => validateBaselineApproval({ mode: 'compare', args: ['--update-snapshots'] })).toThrow(
    /update/i,
  );
});
