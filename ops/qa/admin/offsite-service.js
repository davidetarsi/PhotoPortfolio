import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** The installed service entrypoint stays fail-closed until a live R2 budget probe exists. */
export function runOffsiteService(args = []) {
  if (args.length !== 2 || args[0] !== '--mode' || !['dry-run', 'apply'].includes(args[1])) {
    return Object.freeze({ status: 'BLOCKED', reason: 'SERVICE_ARGUMENT_INVALID', exitCode: 2 });
  }
  const reason = args[1] === 'dry-run' ? 'REMOTE_GATES_UNVERIFIED' : 'R2_BUDGET_PROBE_NOT_IMPLEMENTED';
  return Object.freeze({ status: 'BLOCKED', reason, exitCode: 2 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = runOffsiteService(process.argv.slice(2));
  process.stdout.write(`${result.status}: ${result.reason}\n`);
  process.exitCode = result.exitCode;
}
