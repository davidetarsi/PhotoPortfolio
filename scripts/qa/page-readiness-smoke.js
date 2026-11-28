import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { childEnvironment } from './pipeline/process.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
if (outIndex >= 0 && (!args[outIndex + 1] || args.length !== 2))
  throw new Error('Usage: page-readiness-smoke.js [--out <dir>]');
const outputDir =
  outIndex >= 0
    ? path.resolve(process.cwd(), args[outIndex + 1])
    : path.join(repoRoot, '.superpowers/qa/photography-geometry-failure');
const reportPath = path.join(outputDir, 'report.json');
const child = spawn(
  process.execPath,
  [
    path.join(repoRoot, 'scripts/qa/public-pages-browser.js'),
    '--only',
    'photography-geometry-failure',
    'photography-missing-svg-failure',
    'photography-raf-stall-failure',
    '--out',
    outputDir,
  ],
  {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...childEnvironment(process.env),
      QA_BROWSER_ENGINE: 'chromium',
      ...(process.env.QA_BROWSER_CHANNEL ? { QA_BROWSER_CHANNEL: process.env.QA_BROWSER_CHANNEL } : {}),
    },
  },
);
let stdout = '';
let stderr = '';
child.stdout.setEncoding('utf8').on('data', chunk => {
  stdout += chunk;
});
child.stderr.setEncoding('utf8').on('data', chunk => {
  stderr += chunk;
});
const exitCode = await new Promise((resolve, reject) => {
  child.once('error', reject);
  child.once('close', resolve);
});
const report = JSON.parse(await readFile(reportPath, 'utf8'));
const failures =
  report.diagnostics?.filter(item => item.route === '/fotografia' && item.viewport?.width === 390) ?? [];
if (exitCode === 0)
  throw new Error(`Controlled geometry failure exited 0. stdout=${stdout} stderr=${stderr}`);
if (report.result !== 'FAIL' || failures.length !== 3 || report.controlledReadinessFailures?.length !== 3) {
  throw new Error(
    `Controlled readiness failures were not reported: ${JSON.stringify(report.controlledReadinessFailures)} stdout=${stdout} stderr=${stderr}`,
  );
}
for (const failure of failures) {
  if (
    !failure.phase?.includes('geometry') ||
    !failure.pageErrors ||
    !failure.consoleErrors ||
    !failure.requestFailures
  ) {
    throw new Error(`Failure diagnostic is missing phase or browser evidence: ${JSON.stringify(failure)}`);
  }
  if (!failure.failureScreenshot)
    throw new Error(`Failure diagnostic has no screenshot: ${JSON.stringify(failure)}`);
  await access(path.join(outputDir, failure.failureScreenshot));
}
if (
  !/did not stabilize/i.test(failures.find(item => item.error.includes('did not stabilize'))?.error ?? '') ||
  !/readiness timed out/i.test(
    failures.find(item => item.error.includes('readiness timed out'))?.error ?? '',
  ) ||
  !/animation-frame sampling timed out/i.test(
    failures.find(item => item.error.includes('animation-frame sampling timed out'))?.error ?? '',
  )
) {
  throw new Error(
    `Expected distinct geometry, missing-SVG, and RAF-stall reasons were absent: ${JSON.stringify(failures.map(({ error }) => error))}`,
  );
}
if (report.previewServerClosed !== true)
  throw new Error(`Preview server did not report clean close: ${JSON.stringify(report.previewServerClosed)}`);
const port = new URL(report.origin).port;
const stillListening = await new Promise(resolve => {
  const socket = net.createConnection({ host: '127.0.0.1', port: Number(port) });
  socket.setTimeout(800);
  socket.once('connect', () => {
    socket.destroy();
    resolve(true);
  });
  socket.once('error', () => resolve(false));
  socket.once('timeout', () => {
    socket.destroy();
    resolve(false);
  });
});
if (stillListening) throw new Error(`Preview server still accepts connections on 127.0.0.1:${port}`);
const contract = {
  result: 'PASS controlled failure contract',
  qaResult: report.result,
  exitCode,
  failures: failures.map(({ phase, error, failureScreenshot }) => ({
    phase,
    error,
    screenshot: path.join(outputDir, failureScreenshot),
  })),
  previewServerClosed: report.previewServerClosed,
};
await mkdir(outputDir, { recursive: true });
await writeFile(path.join(outputDir, 'contract.json'), `${JSON.stringify(contract, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(contract, null, 2)}\n`);
