import { lstat, mkdir, readFile, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createManifest, finalizeManifest, newRunId, recordSuite, validateRequest } from './manifest.js';
import {
  normalizeBrowserReport,
  normalizeFooterReport,
  normalizeReadinessContract,
  normalizeUnitReport,
  normalizeVisualReport,
  normalizeWorkerReport,
} from './adapters.js';
import { runChild } from './process.js';
import { suiteDescriptors } from './suites.js';
import { writeReport } from './report.js';
import { observationsFromBrowser } from '../quality/browser-adapter.js';
import { observationsFromVisual } from '../quality/visual-adapter.js';

export async function assertOutputDirectory(root, outDir) {
  const absoluteRoot = path.resolve(root);
  const absoluteOut = path.resolve(outDir);
  if (absoluteOut !== absoluteRoot && !absoluteOut.startsWith(absoluteRoot + path.sep))
    throw new Error('Output directory must be within authorized root');
  const resolvedRoot = await realpath(absoluteRoot);
  let cursor = absoluteOut;
  while (cursor !== absoluteRoot && cursor.startsWith(absoluteRoot + path.sep)) {
    try {
      if ((await lstat(cursor)).isSymbolicLink()) throw new Error(`Symlink in output path: ${cursor}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    cursor = path.dirname(cursor);
  }
  if (cursor !== absoluteRoot || resolvedRoot !== absoluteRoot)
    throw new Error('Authorized root must be a canonical, non-symlink path');
  return absoluteOut;
}

const now = () => new Date().toISOString();
async function readReport(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}
export async function collectSuiteArtifacts(descriptor, outDir) {
  if (!descriptor.reportPath) return [];
  outDir = path.resolve(outDir);
  const canonicalOutDir = await realpath(outDir);
  const directory = path.dirname(descriptor.reportPath);
  const collected = [];
  const sensitiveArtifact = file => {
    const relative = path.relative(outDir, file);
    const parts = relative.split(path.sep);
    const extension = path.extname(file).toLowerCase();
    return (
      parts.includes('.wrangler') || ['.pem', '.key', '.crt', '.cer', '.p12', '.pfx'].includes(extension)
    );
  };
  async function walk(current) {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries) {
      if (entry.name === '.wrangler') continue;
      const full = path.join(current, entry.name);
      const info = await lstat(full);
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) await walk(full);
      else if (info.isFile()) {
        const real = await realpath(full);
        if (real.startsWith(canonicalOutDir + path.sep) && !sensitiveArtifact(full)) {
          collected.push(path.relative(outDir, full).split(path.sep).join('/'));
        }
      }
    }
  }
  await walk(directory);
  return collected.sort();
}
export function suiteAdapter(descriptor, result, timestamps, report, artifacts = []) {
  const input = {
    id: descriptor.id,
    exitCode: result.exitCode,
    report,
    startedAt: timestamps.startedAt,
    finishedAt: timestamps.finishedAt,
    artifacts,
  };
  if (descriptor.id === 'unit') return normalizeUnitReport(input, { approvedSkips: [] });
  if (descriptor.id.startsWith('browser-')) return normalizeBrowserReport(input, descriptor.engine);
  if (descriptor.id === 'footer') return normalizeFooterReport(input);
  if (descriptor.id === 'readiness-contract') return normalizeReadinessContract(input);
  if (descriptor.id === 'visual') return normalizeVisualReport(input);
  if (descriptor.id === 'worker') return normalizeWorkerReport(input);
  if (descriptor.id === 'build')
    return {
      id: input.id,
      status: result.exitCode === 0 && !result.timedOut ? 'PASS' : result.timedOut ? 'UNVERIFIED' : 'FAIL',
      exitCode: result.exitCode,
      startedAt: input.startedAt,
      finishedAt: input.finishedAt,
      durationMs: Date.parse(input.finishedAt) - Date.parse(input.startedAt),
      artifacts: input.artifacts,
      reason:
        result.exitCode === 0 && !result.timedOut ? null : result.stderr || `build exit ${result.exitCode}`,
      stats: null,
    };
  return { ...input, status: 'UNVERIFIED', durationMs: 0, reason: 'No adapter for suite', stats: null };
}

export async function runPipeline({ request, root, outDir, timeoutMs = 2700000, spawnImpl }) {
  const startedAt = now();
  let manifest;
  let interrupted = false;
  let safeOutDir = null;
  let qualityCatalog = null;
  let catalogDigest = null;
  const qualityObservations = [];
  let qualityEnvironment = null;
  const controller = new AbortController();
  const abort = () => {
    interrupted = true;
    controller.abort();
  };
  process.once('SIGINT', abort);
  process.once('SIGTERM', abort);
  try {
    const validatedOutDir = await assertOutputDirectory(root, outDir);
    await mkdir(path.dirname(validatedOutDir), { recursive: true, mode: 0o700 });
    await assertOutputDirectory(root, validatedOutDir);
    await mkdir(validatedOutDir, { mode: 0o700 });
    safeOutDir = validatedOutDir;
    const packageVersion = async name => {
      try {
        return JSON.parse(await readFile(path.join(root, 'node_modules', name, 'package.json'), 'utf8'))
          .version;
      } catch {
        return 'unavailable';
      }
    };
    manifest = createManifest({
      request,
      startedAt,
      versions: {
        node: process.version,
        playwright: await packageVersion('playwright'),
        wrangler: await packageVersion('wrangler'),
        os: os.platform(),
        arch: os.arch(),
      },
    });
    try {
      const catalogText = await readFile(path.join(root, 'docs/qa/quality-catalog.json'), 'utf8');
      qualityCatalog = JSON.parse(catalogText);
      catalogDigest = createHash('sha256').update(catalogText).digest('hex');
    } catch {
      qualityCatalog = null;
    }
    const versionOrNull = async name => {
      const value = await packageVersion(name);
      return value === 'unavailable' ? null : value;
    };
    qualityEnvironment = {
      os: os.platform(),
      arch: os.arch(),
      node: process.version,
      engineVersions: { chromium: null, webkit: null },
      viewportPolicy: 'Exact viewport from coverage catalog',
      fontPolicy: null,
      fixtureDigest: null,
      buildMode: null,
      cachePolicy: 'Fresh browser context per page case',
      toolVersions: {
        playwright: await versionOrNull('playwright'),
        vitest: await versionOrNull('vitest'),
        vite: await versionOrNull('vite'),
      },
      catalogDigest,
    };
    const descriptors = suiteDescriptors({ root, outDir: safeOutDir }).filter(item =>
      manifest.requiredSuites.includes(item.id),
    );
    const deadline = Date.now() + timeoutMs;
    for (const descriptor of descriptors) {
      if (interrupted || Date.now() >= deadline) {
        manifest.gates.push(interrupted ? 'Interrupted by signal' : 'Total pipeline timeout');
        break;
      }
      const suiteStarted = now();
      if (descriptor.id.startsWith('browser-') && !process.env.PLAYWRIGHT_BROWSERS_PATH) {
        // Let Playwright determine availability; no browser installation is attempted.
      }
      const result = await runChild({
        argv: descriptor.argv,
        cwd: root,
        env: { ...process.env, ...descriptor.env },
        timeoutMs: Math.min(descriptor.timeoutMs, Math.max(1, deadline - Date.now())),
        signal: controller.signal,
        ...(spawnImpl ? { spawnImpl } : {}),
      });
      const finishedAt = now();
      let report = descriptor.reportPath ? await readReport(descriptor.reportPath) : null;
      if (descriptor.id === 'readiness-contract' && !report)
        report = await readReport(path.join(path.dirname(descriptor.reportPath), 'report.json'));
      const artifacts = await collectSuiteArtifacts(descriptor, safeOutDir);
      let approvedSkips = [];
      if (descriptor.id === 'unit') {
        try {
          const approved = JSON.parse(
            await readFile(path.join(root, 'config/qa/approved-skips.json'), 'utf8'),
          );
          approvedSkips = approved.skips;
        } catch {
          manifest.gates.push('Skip allowlist unavailable');
        }
      }
      let outcome = suiteAdapter(
        descriptor,
        result,
        { startedAt: suiteStarted, finishedAt },
        report,
        artifacts,
      );
      if (descriptor.id === 'unit')
        outcome = normalizeUnitReport(
          {
            id: descriptor.id,
            exitCode: result.exitCode,
            report,
            startedAt: suiteStarted,
            finishedAt,
            artifacts,
          },
          { approvedSkips },
        );
      if (result.timedOut)
        outcome = {
          ...outcome,
          status: 'UNVERIFIED',
          reason: `Suite timed out; stdout: ${result.stdout.slice(-1200)}; stderr: ${result.stderr.slice(-1200)}`,
        };
      if (result.exitCode !== 0 && outcome.status === 'UNVERIFIED')
        outcome.reason = `${outcome.reason ?? 'Child failed'}; exit=${result.exitCode}; ${result.stderr.slice(-1200)}`;
      if (descriptor.id.startsWith('browser-') && qualityCatalog) {
        try {
          const mapped = observationsFromBrowser({
            report,
            catalog: qualityCatalog,
            engine: descriptor.engine,
          });
          const suitePassed = outcome.status === 'PASS' && result.exitCode === 0 && !result.timedOut;
          qualityObservations.push(
            ...mapped.map(observation =>
              observation.status === 'PASS' && !suitePassed
                ? {
                    ...observation,
                    status: 'UNVERIFIED',
                    reason: `Browser suite outcome was ${outcome.status}; raw page PASS is not sufficient`,
                  }
                : observation,
            ),
          );
        } catch {
          /* The supplement stays incomplete; core QA continues independently. */
        }
      }
      if (descriptor.id === 'visual' && qualityCatalog) {
        try {
          qualityObservations.push(
            ...observationsFromVisual({
              report,
              catalog: qualityCatalog,
              suiteOutcome: {
                status: outcome.status,
                exitCode: result.exitCode,
                timedOut: result.timedOut === true,
              },
            }),
          );
        } catch {
          /* The supplement stays incomplete; core QA continues independently. */
        }
      }
      manifest = recordSuite(manifest, outcome);
    }
  } catch (error) {
    if (!manifest)
      manifest = createManifest({
        request,
        startedAt,
        versions: {
          node: process.version,
          playwright: 'unknown',
          wrangler: 'unknown',
          os: os.platform(),
          arch: os.arch(),
        },
      });
    manifest = { ...manifest, gates: [...manifest.gates, `Coordinator error: ${error.message}`] };
  } finally {
    process.removeListener('SIGINT', abort);
    process.removeListener('SIGTERM', abort);
    if (manifest) {
      const final = finalizeManifest(manifest, { finishedAt: now(), interrupted });
      if (safeOutDir) {
        const qualityInput = {
          catalog: qualityCatalog,
          observations: qualityObservations,
          environment: qualityEnvironment ?? {
            os: os.platform(),
            arch: os.arch(),
            node: process.version,
            engineVersions: { chromium: null, webkit: null },
            viewportPolicy: null,
            fontPolicy: null,
            fixtureDigest: null,
            buildMode: null,
            cachePolicy: null,
            toolVersions: {},
            catalogDigest: null,
          },
        };
        try {
          await writeReport({ manifest: final, outDir: safeOutDir, qualityInput });
        } catch (error) {
          final.status = 'UNVERIFIED';
          final.gates.push(`Report write failed: ${error.message}`);
        }
      }
      return final;
    }
  }
}

export function parseCliArgs(args) {
  let profile = 'core';
  let outDir;
  let requestFile = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--profile') profile = args[++i];
    else if (args[i] === '--out') outDir = args[++i];
    else if (args[i] === '--request') requestFile = args[++i];
    else throw new Error(`Unknown argument: ${args[i]}`);
  }
  if (requestFile !== null) {
    if (requestFile !== '/request.json' || args.length !== 2)
      throw new Error('Trusted request mode accepts only --request /request.json');
    return { mode: 'trusted', requestFile };
  }
  if (!['core', 'extended'].includes(profile)) throw new Error('Invalid profile');
  return { mode: 'local', profile, outDir };
}

async function cli() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.mode === 'trusted') {
    if ((process.geteuid?.() ?? 0) === 0) throw new Error('Trusted worker refuses UID 0');
    if (process.cwd() !== '/workspace') throw new Error('Trusted worker requires fixed /workspace cwd');
    const { loadTrustedRequest } = await import('../../../ops/qa/runner/trusted-input.js');
    const request = await loadTrustedRequest({ file: args.requestFile, ownerUid: 0 });
    const target = '/workspace/.qa-results';
    const manifest = await runPipeline({ request, root: '/workspace', outDir: target });
    process.stdout.write(
      `${JSON.stringify({ status: manifest.status, runId: manifest.runId, outDir: target }, null, 2)}\n`,
    );
    process.exitCode = { PASS: 0, FAIL: 1, BLOCKED: 2, UNVERIFIED: 3, CANCELLED: 4 }[manifest.status];
    return;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  const { execFileSync } = await import('node:child_process');
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim();
  if (dirty)
    throw new Error('qa:all requires a clean checkout so the recorded Git SHA matches the tested files');
  const request = validateRequest(
    { schemaVersion: 1, runId: newRunId(), sha, profile: args.profile },
    { approvedShas: [sha] },
  );
  const target = args.outDir
    ? path.resolve(root, args.outDir)
    : path.join(root, '.superpowers/qa', request.runId);
  const manifest = await runPipeline({ request, root, outDir: target });
  process.stdout.write(
    `${JSON.stringify({ status: manifest.status, runId: manifest.runId, outDir: target }, null, 2)}\n`,
  );
  process.exitCode = { PASS: 0, FAIL: 1, BLOCKED: 2, UNVERIFIED: 3, CANCELLED: 4 }[manifest.status];
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  cli().catch(error => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 3;
  });
