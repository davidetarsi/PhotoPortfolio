import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SDK_NAME = '@aws-sdk/client-s3';
const SDK_VERSION = '3.1083.0';
const SOURCE_SHA = /^[a-f0-9]{40}$/i;
const REGISTRY_ORIGIN = 'https://registry.npmjs.org';
const CONTROLLER_NAME = 'portfolio-qa-backup-controller';
const CONTROLLER_VERSION = '1.0.0';
const SOURCE_PATHS = Object.freeze([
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
]);
const NATIVE_PACKAGE_NAME = /(?:^|\/)(?:node-gyp|prebuild-install|node-pre-gyp|sharp|@img\/sharp-[^/]+|@napi-rs\/[^/]+|@swc\/core|@esbuild\/[^/]+|@rollup\/rollup-[^/]+|lightningcss)(?:\/|$)/i;

function fail(code) {
  throw new Error(code);
}

function parseVersion(value) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(value ?? '');
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), prerelease: match[4] ?? null };
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return null;
  for (const field of ['major', 'minor', 'patch']) {
    if (a[field] !== b[field]) return a[field] < b[field] ? -1 : 1;
  }
  if (a.prerelease === b.prerelease) return 0;
  if (a.prerelease === null) return 1;
  if (b.prerelease === null) return -1;
  return a.prerelease < b.prerelease ? -1 : a.prerelease > b.prerelease ? 1 : 0;
}

function satisfiesComparator(version, token) {
  if (token === '*' || /^x$/i.test(token)) return true;
  const match = /^(\^|~|>=|>|<=|<|=)?(.*)$/.exec(token);
  const operator = match?.[1] ?? '';
  const expected = match?.[2] ?? '';
  const parsed = parseVersion(expected);
  if (!parsed) return false;
  const order = compareVersions(version, expected);
  if (order === null) return false;
  if (operator === '^') {
    if (order < 0) return false;
    if (parsed.major > 0) return compareVersions(version, `${parsed.major + 1}.0.0`) < 0;
    if (parsed.minor > 0) return compareVersions(version, `0.${parsed.minor + 1}.0`) < 0;
    return compareVersions(version, `0.0.${parsed.patch + 1}`) < 0;
  }
  if (operator === '~') return order >= 0 && compareVersions(version, `${parsed.major}.${parsed.minor + 1}.0`) < 0;
  if (operator === '>=') return order >= 0;
  if (operator === '>') return order > 0;
  if (operator === '<=') return order <= 0;
  if (operator === '<') return order < 0;
  return order === 0;
}

function satisfies(version, range) {
  if (typeof range !== 'string' || range.trim() === '') return false;
  return range.split('||').some(alternative => {
    const tokens = alternative.trim().split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every(token => satisfiesComparator(version, token));
  });
}

function packageFor(lock, packagePath, range, kind) {
  const entry = lock.packages[packagePath];
  if (!entry) fail('PACKAGE_DEPENDENCY_UNRESOLVED');
  if (entry.link === true || entry.inBundle === true) fail('PACKAGE_LINK_OR_BUNDLE_REJECTED');
  if (typeof entry.version !== 'string') fail('PACKAGE_DEPENDENCY_RANGE_UNRESOLVED');
  if (!satisfies(entry.version, range)) {
    fail(kind === 'peer' ? 'PACKAGE_PEER_RANGE_UNRESOLVED' : 'PACKAGE_DEPENDENCY_RANGE_UNRESOLVED');
  }
  if (!/^https:\/\//i.test(entry.resolved ?? '')) fail('PACKAGE_REGISTRY_INVALID');
  let resolved;
  try { resolved = new URL(entry.resolved); } catch { fail('PACKAGE_REGISTRY_INVALID'); }
  if (resolved.origin !== REGISTRY_ORIGIN || resolved.username || resolved.password || resolved.search || resolved.hash) {
    fail('PACKAGE_REGISTRY_INVALID');
  }
  if (typeof entry.integrity !== 'string' || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(entry.integrity)) {
    fail('PACKAGE_INTEGRITY_INVALID');
  }
  const digest = Buffer.from(entry.integrity.slice('sha512-'.length), 'base64');
  if (digest.length !== 64 || digest.toString('base64') !== entry.integrity.slice('sha512-'.length)) {
    fail('PACKAGE_INTEGRITY_INVALID');
  }
  if (entry.hasInstallScript === true || (entry.scripts && Object.keys(entry.scripts).length > 0)) {
    fail('PACKAGE_LIFECYCLE_HOOK_REJECTED');
  }
  if (entry.os || entry.cpu || entry.libc || NATIVE_PACKAGE_NAME.test(packagePath)) fail('PACKAGE_NATIVE_BINARY_REJECTED');
  return entry;
}

function resolvePackagePath(lock, parentPath, name) {
  if (!/^(?:[a-z0-9~][a-z0-9._~-]*|@[a-z0-9~][a-z0-9._~-]*\/[a-z0-9~][a-z0-9._~-]*)$/.test(name)) {
    fail('PACKAGE_DEPENDENCY_NAME_INVALID');
  }
  let directory = parentPath;
  while (directory && directory !== 'node_modules') {
    const candidate = path.posix.join(directory, 'node_modules', name);
    if (Object.hasOwn(lock.packages, candidate)) return candidate;
    directory = path.posix.dirname(directory);
  }
  const rootCandidate = path.posix.join('node_modules', name);
  return Object.hasOwn(lock.packages, rootCandidate) ? rootCandidate : null;
}

function projectDependencyGraph(lock) {
  if (!lock || lock.lockfileVersion !== 3 || !lock.packages || typeof lock.packages !== 'object') {
    fail('PACKAGE_LOCK_INVALID');
  }
  const rootPath = `node_modules/${SDK_NAME}`;
  const rootEntry = lock.packages[rootPath];
  if (!rootEntry || rootEntry.version !== SDK_VERSION) fail('PACKAGE_SDK_VERSION_INVALID');

  const selected = new Map();
  const queue = [[rootPath, '3.1083.0', 'dependency']];
  const constraints = new Map();
  while (queue.length) {
    const [packagePath, requestedRange, kind] = queue.shift();
    const entry = packageFor(lock, packagePath, requestedRange, kind);
    const prior = constraints.get(packagePath) ?? [];
    if (!prior.includes(requestedRange)) {
      constraints.set(packagePath, [...prior, requestedRange]);
    }
    selected.set(packagePath, entry);

    for (const [dependencyKind, dependencies] of [
      ['dependency', entry.dependencies],
      ['optional', entry.optionalDependencies],
      ['peer', entry.peerDependencies],
    ]) {
      if (!dependencies) continue;
      if (typeof dependencies !== 'object' || Array.isArray(dependencies)) fail('PACKAGE_DEPENDENCY_METADATA_INVALID');
      for (const [name, range] of Object.entries(dependencies)) {
        if (typeof name !== 'string' || name === '' || typeof range !== 'string') fail('PACKAGE_DEPENDENCY_METADATA_INVALID');
        const resolvedPath = resolvePackagePath(lock, packagePath, name);
        if (!resolvedPath) {
          if (dependencyKind === 'peer' && entry.peerDependenciesMeta?.[name]?.optional === true) continue;
          fail('PACKAGE_DEPENDENCY_UNRESOLVED');
        }
        const resolvedEntry = packageFor(lock, resolvedPath, range, dependencyKind === 'peer' ? 'peer' : 'dependency');
        const priorRanges = constraints.get(resolvedPath) ?? [];
        if (!priorRanges.includes(range)) constraints.set(resolvedPath, [...priorRanges, range]);
        if (priorRanges.some(priorRange => !satisfies(resolvedEntry.version, priorRange)) || !satisfies(resolvedEntry.version, range)) {
          fail(dependencyKind === 'peer' ? 'PACKAGE_PEER_RANGE_UNRESOLVED' : 'PACKAGE_DEPENDENCY_RANGE_UNRESOLVED');
        }
        if (!selected.has(resolvedPath)) queue.push([resolvedPath, range, dependencyKind === 'peer' ? 'peer' : 'dependency']);
      }
    }
  }
  return selected;
}

function copyLockEntry(entry) {
  const { dev: _dev, devOptional: _devOptional, ...copy } = entry;
  return copy;
}

function encodeJson(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function normalizeSourceFiles(sourceFiles) {
  if (!sourceFiles || typeof sourceFiles !== 'object' || Array.isArray(sourceFiles)) fail('PACKAGE_SOURCE_FILES_INVALID');
  const files = Object.entries(sourceFiles);
  if (files.length === 0) fail('PACKAGE_SOURCE_FILES_EMPTY');
  const allowed = new Set(SOURCE_PATHS);
  const normalized = new Map();
  for (const [name, bytes] of files) {
    if (!allowed.has(name) || name.includes('\\') || name.split('/').some(part => part === '.' || part === '..')) {
      fail('PACKAGE_SOURCE_PATH_INVALID');
    }
    if (!(Buffer.isBuffer(bytes) || bytes instanceof Uint8Array)) fail('PACKAGE_SOURCE_BYTES_INVALID');
    normalized.set(name, Buffer.from(bytes));
  }
  return normalized;
}

/** Build an isolated npm package using only lockfile entries already selected by npm. */
export function buildControllerPackage({ lock, sourceFiles, sourceSha }) {
  if (typeof sourceSha !== 'string' || !SOURCE_SHA.test(sourceSha)) fail('PACKAGE_SOURCE_SHA_INVALID');
  const files = normalizeSourceFiles(sourceFiles);
  const selected = projectDependencyGraph(lock);
  const packageJson = {
    name: CONTROLLER_NAME,
    version: CONTROLLER_VERSION,
    private: true,
    type: 'module',
    dependencies: { [SDK_NAME]: SDK_VERSION },
  };
  const packageLock = {
    name: CONTROLLER_NAME,
    version: CONTROLLER_VERSION,
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': { name: CONTROLLER_NAME, version: CONTROLLER_VERSION, dependencies: { [SDK_NAME]: SDK_VERSION } },
      ...Object.fromEntries([...selected.entries()].map(([name, entry]) => [name, copyLockEntry(entry)])),
    },
  };
  const packageJsonBytes = encodeJson(packageJson);
  const packageLockBytes = encodeJson(packageLock);
  const hashes = Object.fromEntries([...files.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, bytes]) => [name, hash(bytes)]));
  hashes['package.json'] = hash(packageJsonBytes);
  hashes['package-lock.json'] = hash(packageLockBytes);
  const manifest = { schemaVersion: 1, sourceSha: sourceSha.toLowerCase(), files: hashes };
  return { packageJson, packageLock, manifest };
}

async function assertCanonicalRegularFile(root, relativePath) {
  const absolute = path.resolve(root, relativePath);
  const rootStat = await lstat(root).catch(() => null);
  if (!rootStat?.isDirectory() || rootStat.isSymbolicLink() || await realpath(root).catch(() => null) !== path.resolve(root)) {
    fail('PACKAGE_SOURCE_ROOT_INVALID');
  }
  let current = path.resolve(root);
  for (const segment of relativePath.split('/')) {
    current = path.join(current, segment);
    const stat = await lstat(current).catch(() => null);
    if (!stat || stat.isSymbolicLink()) fail('PACKAGE_SOURCE_FILE_INVALID');
    const isLast = current === absolute;
    if (isLast ? !stat.isFile() : !stat.isDirectory()) fail('PACKAGE_SOURCE_FILE_INVALID');
  }
  if (await realpath(absolute).catch(() => null) !== absolute) fail('PACKAGE_SOURCE_FILE_INVALID');
  return readFile(absolute);
}

async function assertCanonicalDirectory(directory) {
  const absolute = path.resolve(directory);
  let current = path.parse(absolute).root;
  for (const segment of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const stat = await lstat(current).catch(() => null);
    if (!stat?.isDirectory() || stat.isSymbolicLink() || await realpath(current).catch(() => null) !== current) {
      fail('PACKAGE_OUTPUT_PARENT_INVALID');
    }
  }
  return absolute;
}

function parseCliArgs(argv) {
  if (!Array.isArray(argv) || argv.length === 0) return null;
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if ((flag !== '--source-sha' && flag !== '--out') || values[flag] !== undefined || typeof argv[index + 1] !== 'string' || argv[index + 1].startsWith('--')) {
      fail('PACKAGE_ARGUMENTS_INVALID');
    }
    values[flag] = argv[index + 1];
    index += 1;
  }
  if (!values['--source-sha'] || !values['--out']) fail('PACKAGE_ARGUMENTS_INVALID');
  return { sourceSha: values['--source-sha'], out: values['--out'] };
}

export async function runPackageControllerCli(argv = process.argv.slice(2), { sourceRoot = process.cwd(), lock: suppliedLock } = {}) {
  let createdDirectory = null;
  try {
    const args = parseCliArgs(argv);
    if (!args) return { exitCode: 2, message: 'Usage: package-controller.js --source-sha SHA --out DIRECTORY' };
    const sourceFiles = {};
    for (const name of SOURCE_PATHS) sourceFiles[name] = await assertCanonicalRegularFile(sourceRoot, name);
    const lock = suppliedLock ?? JSON.parse((await assertCanonicalRegularFile(sourceRoot, 'package-lock.json')).toString('utf8'));
    const built = buildControllerPackage({ lock, sourceFiles, sourceSha: args.sourceSha });
    const payload = new Map([
      ...normalizeSourceFiles(sourceFiles).entries(),
      ['package.json', encodeJson(built.packageJson)],
      ['package-lock.json', encodeJson(built.packageLock)],
      ['manifest.json', encodeJson(built.manifest)],
    ]);
    const output = path.resolve(args.out);
    const parent = await assertCanonicalDirectory(path.dirname(output));
    if (output === parent || await lstat(output).then(() => true, error => error?.code === 'ENOENT' ? false : Promise.reject(error))) {
      fail('PACKAGE_OUTPUT_EXISTS');
    }
    await mkdir(output, { mode: 0o700 });
    createdDirectory = output;
    for (const [name, bytes] of payload) {
      const destination = path.join(output, name);
      await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
      await writeFile(destination, bytes, { flag: 'wx', mode: 0o600 });
    }
    createdDirectory = null;
    return { exitCode: 0, message: 'PACKAGE_CREATED' };
  } catch (error) {
    if (createdDirectory) await rm(createdDirectory, { recursive: true, force: true }).catch(() => {});
    return { exitCode: 2, message: error instanceof Error ? error.message : 'PACKAGE_BUILD_FAILED' };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await runPackageControllerCli();
  if (result.exitCode !== 0) process.stderr.write(`${result.message}\n`);
  else process.stdout.write(`${result.message}\n`);
  process.exitCode = result.exitCode;
}
