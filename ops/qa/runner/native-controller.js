import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { coordinateRun } from './controller.js';
import { createNativeAdapter } from './native-adapter.js';
import { loadNativeContext } from './native-context.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EXIT = Object.freeze({ PASS: 0, FAIL: 1, BLOCKED: 2, UNVERIFIED: 3, CANCELLED: 4 });

export function parseNativeControllerArgs(args) {
  if (!Array.isArray(args) || args.length !== 2 || args[0] !== '--run-id' || typeof args[1] !== 'string' || !UUID.test(args[1])) {
    throw new TypeError('Native controller accepts only --run-id UUID');
  }
  return args[1];
}

/** UUID-only fixed entrypoint. Optional dependencies exist for local tests; CLI never sources them from env or argv. */
export async function runNativeController(args, overrides = {}) {
  const runId = parseNativeControllerArgs(args);
  const loadContext = overrides.loadContext ?? loadNativeContext;
  const context = await loadContext({ runId });
  if (context.runId !== runId) throw new Error('Native context run identity mismatch');
  if (context.blockers.length) {
    const blockers = Array.isArray(context.blockers)
      ? context.blockers.filter(code => typeof code === 'string' && /^NATIVE_[A-Z0-9_]{1,80}$/.test(code))
      : [];
    return { status: 'BLOCKED', exitCode: EXIT.BLOCKED, runId, reportPath: null,
      blockers: blockers.length ? blockers : ['NATIVE_CONTEXT_INVALID'] };
  }
  const adapter = (overrides.createAdapter ?? createNativeAdapter)(context, overrides.adapterDependencies);
  const outcome = await (overrides.coordinateRun ?? coordinateRun)({
    request: context.request, policy: context.policy, paths: context.paths, versions: context.versions, adapter,
  });
  const status = Object.hasOwn(EXIT, outcome.status) ? outcome.status : 'UNVERIFIED';
  return { ...outcome, status, exitCode: EXIT[status], runId };
}

export async function main(args = process.argv.slice(2), overrides = {}, stdout = process.stdout) {
  const result = await runNativeController(args, overrides);
  stdout.write(`${JSON.stringify({ status: result.status, runId: result.runId, reportPath: result.reportPath ?? null,
    ...(result.status === 'BLOCKED' ? { blockers: result.blockers } : {}) })}\n`);
  if (stdout === process.stdout) process.exitCode = result.exitCode;
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 3;
  });
}
