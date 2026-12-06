import { link, mkdir, open, readFile, realpath, lstat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateReadiness } from './readiness.js';

function parseArgs(args) {
  const options = {};
  if (!Array.isArray(args) || args.length !== 6) throw new Error('CLI_ARGUMENT_INVALID');
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    if (!['--mode', '--evidence', '--out'].includes(flag) || Object.hasOwn(options, flag)) {
      throw new Error('CLI_ARGUMENT_INVALID');
    }
    options[flag] = args[index + 1];
  }
  if (options['--mode'] !== 'dry-run') throw new Error('CLI_MODE_INVALID');
  for (const key of ['--evidence', '--out']) {
    if (typeof options[key] !== 'string' || !path.isAbsolute(options[key])) throw new Error('CLI_PATH_INVALID');
  }
  return { evidencePath: options['--evidence'], outDir: options['--out'] };
}

async function rejectSymlinkAncestors(input) {
  const absolute = path.resolve(input);
  let current = path.parse(absolute).root;
  for (const component of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    try {
      if ((await lstat(current)).isSymbolicLink()) throw new Error('CLI_PATH_INVALID');
    } catch (error) {
      if (error instanceof Error && error.message === 'CLI_PATH_INVALID') throw error;
      throw new Error('CLI_PATH_INVALID');
    }
  }
  const resolved = await realpath(absolute);
  if (resolved !== absolute) throw new Error('CLI_PATH_INVALID');
  return absolute;
}

async function assertExistingAncestorsSafe(input) {
  const absolute = path.resolve(input);
  let current = path.parse(absolute).root;
  for (const component of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    try {
      if ((await lstat(current)).isSymbolicLink()) throw new Error('CLI_PATH_INVALID');
    } catch (error) {
      if (error instanceof Error && error.message === 'CLI_PATH_INVALID') throw error;
      if (error?.code === 'ENOENT') return;
      throw new Error('CLI_PATH_INVALID');
    }
  }
}

/** Local-only assessment. It never invokes restic, SSH, Wrangler, or a network client. */
export async function runOperationalCheck(args, { now = new Date() } = {}) {
  const options = parseArgs(args);
  const evidencePath = await rejectSymlinkAncestors(options.evidencePath);
  const outDir = path.resolve(options.outDir);
  await assertExistingAncestorsSafe(outDir);
  await mkdir(outDir, { recursive: true, mode: 0o700 });
  await rejectSymlinkAncestors(outDir);

  let document;
  try {
    document = JSON.parse(await readFile(evidencePath, 'utf8'));
  } catch {
    throw new Error('EVIDENCE_MALFORMED');
  }
  if (!document || typeof document !== 'object' || Array.isArray(document)
    || Object.keys(document).some(key => !['approval', 'evidence', 'sourceArchiveSha256', 'registeredDestination'].includes(key))) {
    throw new Error('EVIDENCE_MALFORMED');
  }
  const readiness = evaluateReadiness({ ...document, now, approvalSource: 'repository' });
  const reportPath = path.join(outDir, 'readiness.json');
  const temporaryPath = path.join(outDir, `.readiness-${process.pid}-${Date.now()}.tmp`);
  try {
    await lstat(reportPath);
    throw new Error('REPORT_ALREADY_EXISTS');
  } catch (error) {
    if (error instanceof Error && error.message === 'REPORT_ALREADY_EXISTS') throw error;
    if (!error || error.code !== 'ENOENT') throw new Error('REPORT_PATH_INVALID');
  }
  const handle = await open(temporaryPath, 'wx', 0o600);
  try {
    await handle.writeFile(`${JSON.stringify(readiness, null, 2)}\n`);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await link(temporaryPath, reportPath);
    await unlink(temporaryPath);
  } catch {
    await unlink(temporaryPath).catch(() => {});
    throw new Error('REPORT_WRITE_FAILED');
  }
  return Object.freeze({ readiness, reportPath, exitCode: readiness.status === 'PASS' ? 0 : 2 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const result = await runOperationalCheck(process.argv.slice(2));
    process.stdout.write(`${result.readiness.status}: ${result.readiness.reasons.join(', ') || 'READINESS_DATA_VALID'}\n`);
    process.exitCode = result.exitCode;
  } catch (error) {
    const category = error instanceof Error && /^[A-Z][A-Z0-9_]+$/.test(error.message)
      ? error.message : 'OPERATIONAL_CHECK_FAILED';
    process.stderr.write(`${category}\n`);
    process.exitCode = 3;
  }
}
