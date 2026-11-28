import { spawn } from 'node:child_process';

const SAFE_ENV = new Set([
  'PATH',
  'HOME',
  'TMPDIR',
  'TMP',
  'TEMP',
  'SystemRoot',
  'SYSTEMROOT',
  'CI',
  'TZ',
  'LANG',
  'LC_ALL',
  'PLAYWRIGHT_BROWSERS_PATH',
  'PLAYWRIGHT_HOST_PLATFORM_OVERRIDE',
  'QA_VISUAL_MODE',
  'QA_VISUAL_OUT_DIR',
  'QA_VISUAL_ORIGIN',
  'QA_VISUAL_EXPECTED_BROWSER_VERSIONS',
  'WRANGLER_SEND_METRICS',
  'PUBLIC_SITE_ORIGIN',
  'ALLOW_PLACEHOLDER_CSP',
]);
const SECRET =
  /(?:TOKEN|KEY|SECRET|PASSWORD|CREDENTIAL|ANTHROPIC|OPENAI|CLOUDFLARE|CLOUDFLARE|CF_API|GITHUB|NTFY|SLACK|TELEGRAM)/i;
export function childEnvironment(env = process.env) {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([key]) =>
        (SAFE_ENV.has(key) ||
          /^QA_BROWSER_(ENGINE|CHANNEL)$/.test(key) ||
          /^QA_VISUAL_(APPROVAL_PATH|BASELINE_ROOT)$/.test(key) ||
          /^QA_WORKER_(BROWSER|OUT_DIR|REPORT_PATH|EVIDENCE_PATH)$/.test(key)) &&
        !SECRET.test(key),
    ),
  );
}

export function runChild({
  argv,
  cwd,
  env = {},
  timeoutMs,
  spawnImpl = spawn,
  killGraceMs = 1000,
  signal,
  onChildClose,
}) {
  if (!Array.isArray(argv) || argv.length < 1 || argv.some(v => typeof v !== 'string'))
    throw new TypeError('argv must be a non-empty string array');
  return new Promise(resolve => {
    let child;
    try {
      child = spawnImpl(argv[0], argv.slice(1), {
        cwd,
        env: childEnvironment(env),
        shell: false,
        detached: process.platform !== 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      resolve({ exitCode: null, stdout: '', stderr: error.message, timedOut: false });
      return;
    }
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    let killTimer;
    child.stdout?.setEncoding?.('utf8');
    child.stderr?.setEncoding?.('utf8');
    child.stdout?.on?.('data', chunk => {
      stdout += chunk;
    });
    child.stderr?.on?.('data', chunk => {
      stderr += chunk;
    });
    const killGroup = signal => {
      try {
        if (child.pid && process.platform !== 'win32') process.kill(-child.pid, signal);
        else child.kill?.(signal);
      } catch (e) {
        if (e.code !== 'ESRCH') stderr += `\n${signal}: ${e.message}`;
      }
    };
    const terminate = () => {
      killGroup('SIGTERM');
      killTimer = setTimeout(() => killGroup('SIGKILL'), killGraceMs);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      terminate();
    }, timeoutMs);
    if (signal?.aborted) terminate();
    else signal?.addEventListener('abort', terminate, { once: true });
    child.once?.('error', error => {
      stderr += `\n${error.message}`;
    });
    child.once?.('close', (code, closeSignal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (timedOut || signal?.aborted) killGroup('SIGKILL');
      clearTimeout(killTimer);
      signal?.removeEventListener('abort', terminate);
      try {
        onChildClose?.({ code, signal: closeSignal });
      } catch {
        /* An observer that throws must not lose the child result. */
      }
      resolve({ exitCode: Number.isInteger(code) ? code : closeSignal ? 1 : null, stdout, stderr, timedOut });
    });
  });
}
