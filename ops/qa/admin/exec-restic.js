/** Invoke only through an injected adapter; failure output never includes command output or arguments. */
export async function executeRestic({ argv, execImpl } = {}) {
  if (!Array.isArray(argv) || !argv.every(value => typeof value === 'string') || typeof execImpl !== 'function') {
    return Object.freeze({ ok: false, category: 'RESTIC_ADAPTER_INVALID' });
  }
  let result;
  try {
    result = await execImpl({ argv: ['restic', ...argv], cwd: process.cwd(), stdin: '', timeoutMs: 10 * 60 * 1000 });
  } catch {
    return Object.freeze({ ok: false, category: 'RESTIC_EXEC_ERROR' });
  }
  if (result?.timedOut) return Object.freeze({ ok: false, category: 'RESTIC_TIMEOUT' });
  if (result?.exitCode !== 0) return Object.freeze({ ok: false, category: 'RESTIC_EXIT' });
  return Object.freeze({ ok: true, category: null, output: typeof result.stdout === 'string' ? result.stdout : '' });
}
