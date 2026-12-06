import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadNativeContext } from './native-context.js';
import { exportArtifact, exportBackup } from './export-backup.js';

const blocked = reason => Object.freeze({ status: 'BLOCKED', reason, exitCode: 2 });

/** No CLI option can select a path, endpoint, program, command, or arbitrary callback. */
export async function runOffsiteService(args = []) {
  const normalized = args.length === 0 ? ['--mode', 'dry-run'] : args;
  if (normalized.length !== 2 || normalized[0] !== '--mode' || !['dry-run', 'apply'].includes(normalized[1])) {
    return blocked('SERVICE_ARGUMENT_INVALID');
  }
  if (normalized[1] === 'dry-run') return blocked('REMOTE_GATES_UNVERIFIED');

  let context;
  try { context = await loadNativeContext(); }
  catch (error) {
    const category = /^NATIVE_[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'NATIVE_CONTEXT_BLOCKED';
    return blocked(category);
  }
  const { request } = context;
  let result;
  try {
    result = request.kind === 'artifact'
      ? await exportArtifact({ mode: 'apply', nativeContext: context })
      : await exportBackup({ mode: 'apply', nativeContext: context });
  } finally {
    context.client.destroy?.();
  }
  return Object.freeze({ ...result, exitCode: result.status === 'PASS' ? 0 : 2 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await runOffsiteService(process.argv.slice(2));
  process.stdout.write(`${result.status}: ${result.reason}\n`);
  process.exitCode = result.exitCode;
}
