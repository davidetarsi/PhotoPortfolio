import { mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { buildControllerPackage, runPackageControllerCli } from './package-controller.js';

const sha = 'a'.repeat(40);
const integrity = `sha512-${Buffer.alloc(64, 7).toString('base64')}`;
const sourceFiles = {
  'ops/qa/backup-args.js': Buffer.from('export const args = true;\n'),
  'ops/qa/admin/approval.js': Buffer.from('export const approval = true;\n'),
};

function lockWithPackages(packages) {
  return {
    name: 'photo-portfolio',
    version: '0.0.0',
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': { name: 'photo-portfolio', version: '0.0.0' },
      ...packages,
    },
  };
}

function entry(name, version, extra = {}) {
  return {
    version,
    resolved: `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`,
    integrity,
    ...extra,
  };
}

function validLock() {
  return lockWithPackages({
    'node_modules/@aws-sdk/client-s3': entry('@aws-sdk/client-s3', '3.1083.0', {
      dependencies: { alpha: '^1.0.0', 'peer-needing': '^1.0.0' },
      optionalDependencies: { optional: '^0.5.0' },
    }),
    'node_modules/alpha': entry('alpha', '1.2.0', {
      dependencies: { nested: '^2.0.0' },
    }),
    'node_modules/alpha/node_modules/nested': entry('nested', '2.1.0'),
    'node_modules/peer-needing': entry('peer-needing', '1.3.0', {
      peerDependencies: { beta: '^4.0.0' },
    }),
    'node_modules/beta': entry('beta', '4.2.0'),
    'node_modules/optional': entry('optional', '0.5.2'),
    'node_modules/vite': entry('vite', '8.1.1'),
  });
}

describe('buildControllerPackage', () => {
  test('projects the exact S3 dependency closure, including nested packages and peers', () => {
    const result = buildControllerPackage({ lock: validLock(), sourceFiles, sourceSha: sha });

    expect(Object.keys(result).sort()).toEqual(['manifest', 'packageJson', 'packageLock']);
    expect(result.packageJson).toEqual({
      name: 'portfolio-qa-backup-controller',
      version: '1.0.0',
      private: true,
      type: 'module',
      dependencies: { '@aws-sdk/client-s3': '3.1083.0' },
    });
    expect(Object.keys(result.packageLock.packages).sort()).toEqual([
      '',
      'node_modules/@aws-sdk/client-s3',
      'node_modules/alpha',
      'node_modules/alpha/node_modules/nested',
      'node_modules/beta',
      'node_modules/optional',
      'node_modules/peer-needing',
    ]);
    expect(result.packageLock.packages['node_modules/@aws-sdk/client-s3']).toMatchObject({
      version: '3.1083.0',
      resolved: 'https://registry.npmjs.org/@aws-sdk/client-s3/-/client-s3-3.1083.0.tgz',
      integrity,
    });
    expect(result.packageLock.packages['node_modules/alpha/node_modules/nested']).toMatchObject({
      version: '2.1.0', integrity,
    });
    expect(result.manifest).toMatchObject({ schemaVersion: 1, sourceSha: sha });
    expect(result.manifest.files['ops/qa/backup-args.js']).toMatch(/^[a-f0-9]{64}$/);
    expect(result.manifest.files['ops/qa/admin/approval.js']).toMatch(/^[a-f0-9]{64}$/);
    expect(result.manifest.files['package.json']).toMatch(/^[a-f0-9]{64}$/);
    expect(result.manifest.files['package-lock.json']).toMatch(/^[a-f0-9]{64}$/);
    expect(result.packageLock.packages['node_modules/vite']).toBeUndefined();
  });

  test('rejects an invalid source SHA before producing a package', () => {
    expect(() => buildControllerPackage({ lock: validLock(), sourceFiles, sourceSha: 'bad' }))
      .toThrow('PACKAGE_SOURCE_SHA_INVALID');
  });

  test('projects the current lockfile closure without site or QA dependencies', async () => {
    const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
    const result = buildControllerPackage({ lock, sourceFiles, sourceSha: sha });
    const selected = Object.keys(result.packageLock.packages).filter(name => name !== '');
    expect(selected).toHaveLength(26);
    for (const packagePath of selected) {
      expect(result.packageLock.packages[packagePath]).toMatchObject({
        version: lock.packages[packagePath].version,
        resolved: lock.packages[packagePath].resolved,
        integrity: lock.packages[packagePath].integrity,
      });
    }
    expect(selected.some(name => /(?:vite|react|playwright|wrangler)/i.test(name))).toBe(false);
  });

  test.each([
    ['outside source path', { ...sourceFiles, 'content/private.md': Buffer.from('secret') }],
    ['environment file', { ...sourceFiles, 'ops/qa/admin/.env': Buffer.from('secret') }],
  ])('rejects %s from source payload', (_label, files) => {
    expect(() => buildControllerPackage({ lock: validLock(), sourceFiles: files, sourceSha: sha }))
      .toThrow('PACKAGE_SOURCE_PATH_INVALID');
  });

  test.each([
    ['unresolved dependency', { 'node_modules/@aws-sdk/client-s3': entry('@aws-sdk/client-s3', '3.1083.0', { dependencies: { missing: '^1.0.0' } }) }],
    ['non-registry tarball', { 'node_modules/@aws-sdk/client-s3': entry('@aws-sdk/client-s3', '3.1083.0', { resolved: 'https://example.com/sdk.tgz' }) }],
    ['non-SHA512 integrity', { 'node_modules/@aws-sdk/client-s3': entry('@aws-sdk/client-s3', '3.1083.0', { integrity: 'sha1-abc' }) }],
    ['missing integrity', { 'node_modules/@aws-sdk/client-s3': entry('@aws-sdk/client-s3', '3.1083.0', { integrity: undefined }) }],
    ['lifecycle hook', { 'node_modules/@aws-sdk/client-s3': entry('@aws-sdk/client-s3', '3.1083.0', { hasInstallScript: true }) }],
    ['lock link', { 'node_modules/@aws-sdk/client-s3': { link: true, resolved: 'node_modules/local-sdk' } }],
    ['native platform package', { 'node_modules/@aws-sdk/client-s3': entry('@aws-sdk/client-s3', '3.1083.0', { os: ['darwin'] }) }],
  ])('rejects %s in the selected graph', (_label, packages) => {
    expect(() => buildControllerPackage({
      lock: lockWithPackages({ ...validLock().packages, ...packages }),
      sourceFiles,
      sourceSha: sha,
    })).toThrow();
  });

  test('rejects a peer package whose installed version does not satisfy the lock range', () => {
    const lock = validLock();
    lock.packages['node_modules/beta'] = entry('beta', '3.9.0');
    expect(() => buildControllerPackage({ lock, sourceFiles, sourceSha: sha }))
      .toThrow('PACKAGE_PEER_RANGE_UNRESOLVED');
  });
});

const allowedPaths = [
  'ops/qa/backup-args.js',
  'ops/qa/admin/approval.js',
  'ops/qa/admin/apply-guard.js',
  'ops/qa/admin/exec-restic.js',
  'ops/qa/admin/export-backup.js',
  'ops/qa/admin/export-lock.js',
  'ops/qa/admin/export-transaction.js',
  'ops/qa/admin/native-context.js',
  'ops/qa/admin/offsite-service.js',
  'ops/qa/admin/r2-usage.js',
  'ops/qa/admin/remote-budget.js',
];

async function sourceRootFixture() {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'qa04-package-')));
  for (const relative of allowedPaths) {
    const file = path.join(root, relative);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `// fixture ${relative}\n`);
  }
  return root;
}

describe('runPackageControllerCli', () => {
  test('default arguments do not create output files', async () => {
    const root = await realpath(await mkdtemp(path.join(tmpdir(), 'qa04-package-empty-')));
    try {
      await expect(runPackageControllerCli([], { sourceRoot: root })).resolves.toMatchObject({ exitCode: 2 });
      expect(await readFile(path.join(root, 'manifest.json')).catch(() => null)).toBeNull();
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  test('writes a complete package only into a new directory', async () => {
    const root = await sourceRootFixture();
    const output = path.join(root, 'package');
    try {
      await expect(runPackageControllerCli(['--source-sha', sha, '--out', output], {
        sourceRoot: root,
        lock: validLock(),
      })).resolves.toMatchObject({ exitCode: 0, message: 'PACKAGE_CREATED' });
      const manifest = JSON.parse(await readFile(path.join(output, 'manifest.json'), 'utf8'));
      expect(manifest.sourceSha).toBe(sha);
      expect(Object.keys(manifest.files).sort()).toEqual([
        ...allowedPaths,
        'package-lock.json',
        'package.json',
      ].sort());
      for (const name of ['ops/qa/admin/remote-budget.js', 'package.json', 'package-lock.json']) {
        const bytes = await readFile(path.join(output, name));
        expect(manifest.files[name]).toBe(createHash('sha256').update(bytes).digest('hex'));
      }
      expect(JSON.parse(await readFile(path.join(output, 'package.json'), 'utf8'))).toMatchObject({
        private: true,
        type: 'module',
        dependencies: { '@aws-sdk/client-s3': '3.1083.0' },
      });
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  test('packages the checked-in controller sources against the checked-in lock', async () => {
    const root = await realpath(await mkdtemp(path.join(tmpdir(), 'qa04-package-real-lock-')));
    const output = path.join(root, 'package');
    try {
      await expect(runPackageControllerCli(['--source-sha', sha, '--out', output], {
        sourceRoot: process.cwd(),
      })).resolves.toMatchObject({ exitCode: 0, message: 'PACKAGE_CREATED' });
      const lock = JSON.parse(await readFile(path.join(output, 'package-lock.json'), 'utf8'));
      expect(Object.keys(lock.packages)).toHaveLength(27);
      expect(lock.packages['node_modules/@aws-sdk/client-s3']).toMatchObject({
        version: '3.1083.0',
        resolved: 'https://registry.npmjs.org/@aws-sdk/client-s3/-/client-s3-3.1083.0.tgz',
      });
      expect(lock.packages['node_modules/vite']).toBeUndefined();
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  test('refuses an existing output directory without changing it', async () => {
    const root = await sourceRootFixture();
    const output = path.join(root, 'existing');
    try {
      await mkdir(output);
      await writeFile(path.join(output, 'keep.txt'), 'keep');
      await expect(runPackageControllerCli(['--source-sha', sha, '--out', output], {
        sourceRoot: root,
        lock: validLock(),
      })).resolves.toMatchObject({ exitCode: 2, message: 'PACKAGE_OUTPUT_EXISTS' });
      await expect(readFile(path.join(output, 'keep.txt'), 'utf8')).resolves.toBe('keep');
      await expect(readFile(path.join(output, 'manifest.json'))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  test('rejects symlinked source files instead of copying their target bytes', async () => {
    const root = await sourceRootFixture();
    const target = path.join(root, 'outside.js');
    const source = path.join(root, 'ops/qa/backup-args.js');
    try {
      await writeFile(target, 'not allowed');
      await rm(source);
      await symlink(target, source);
      const output = path.join(root, 'package');
      await expect(runPackageControllerCli(['--source-sha', sha, '--out', output], {
        sourceRoot: root,
        lock: validLock(),
      })).resolves.toMatchObject({ exitCode: 2, message: 'PACKAGE_SOURCE_FILE_INVALID' });
      await expect(readFile(path.join(output, 'manifest.json'))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally { await rm(root, { recursive: true, force: true }); }
  });
});
