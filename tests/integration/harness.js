import { createServer as createHttpServer } from 'node:http';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTestHarness } from 'wrangler';
import { runChild } from '../../scripts/qa/pipeline/process.js';
import { loadProjects, writeProjectArtifacts } from '../../custom/software/project-content.js';
import { assertProjectAssets } from '../../custom/software/project-assets.js';
import { installOutboundMocks } from './network.js';
import { seedPublicData } from './seed.js';

const credentialKey = /^(?:CLOUDFLARE_(?:API_TOKEN|API_KEY|ACCOUNT_ID)|CF_API_(?:TOKEN|KEY)|GITHUB_TOKEN|GH_TOKEN|ANTHROPIC_API_KEY|OPENAI_API_KEY|NTFY_.*)$/i;

async function withoutCredentials(callback, isolatedHome) {
  const removed = new Map();
  for (const key of Object.keys(process.env)) {
    if (credentialKey.test(key)) {
      removed.set(key, process.env[key]);
      delete process.env[key];
    }
  }
  const priorMetrics = process.env.WRANGLER_SEND_METRICS;
  const priorHome = process.env.HOME;
  const priorXdgConfig = process.env.XDG_CONFIG_HOME;
  const priorXdgData = process.env.XDG_DATA_HOME;
  process.env.WRANGLER_SEND_METRICS = 'false';
  if (isolatedHome) {
    process.env.HOME = isolatedHome;
    process.env.XDG_CONFIG_HOME = path.join(isolatedHome, '.config');
    process.env.XDG_DATA_HOME = path.join(isolatedHome, '.local', 'share');
  }
  try {
    return await callback();
  } finally {
    for (const [key, value] of removed) process.env[key] = value;
    if (priorMetrics === undefined) delete process.env.WRANGLER_SEND_METRICS;
    else process.env.WRANGLER_SEND_METRICS = priorMetrics;
    if (priorHome === undefined) delete process.env.HOME;
    else process.env.HOME = priorHome;
    if (priorXdgConfig === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = priorXdgConfig;
    if (priorXdgData === undefined) delete process.env.XDG_DATA_HOME;
    else process.env.XDG_DATA_HOME = priorXdgData;
  }
}

async function createNotifySink() {
  const server = createHttpServer((request, response) => {
    request.resume();
    response.writeHead(204);
    response.end();
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}/notify`,
    close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())),
  };
}

function isWithin(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function makeHarnessConfig({ root, outDir, notifyUrl, protections }) {
  const main = path.resolve(root, 'src/worker.js');
  const assetsDirectory = './dist';
  const config = {
    name: 'photo-portfolio-qa-worker',
    compatibility_date: '2026-07-07',
    main,
    assets: { directory: assetsDirectory, binding: 'ASSETS' },
    r2_buckets: [
      { binding: 'BUCKET', bucket_name: 'qa-public-assets', remote: false },
      { binding: 'MESSAGES_BUCKET', bucket_name: 'qa-private-messages', remote: false },
    ],
    ratelimits: [{
      name: 'CONTACT_RATE_LIMITER',
      namespace_id: '1001001',
      simple: { limit: 1, period: 60 },
    }],
    vars: {
      R2_PUBLIC_URL: '',
      TURNSTILE_SITEKEY: protections ? 'qa-sitekey' : '',
      CONTACT_NOTIFY_URL: notifyUrl,
      ACCESS_TEAM_DOMAIN: 'qa.invalid',
      ACCESS_AUD: 'qa-audience',
    },
  };
  const configPath = path.join(outDir, 'wrangler.jsonc');
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  await writeFile(path.join(outDir, 'wrangler.json'), `${JSON.stringify({ vars: { R2_PUBLIC_URL: 'https://qa-images.invalid' } }, null, 2)}\n`, { mode: 0o600 });
  return { configPath, main };
}

async function buildLocalAssets(root, outDir) {
  const projects = await loadProjects(path.join(root, 'content/projects'));
  await assertProjectAssets(projects, path.join(root, 'public'));
  await writeProjectArtifacts(projects, path.join(outDir, 'public/generated/software'));
  const vite = path.join(root, 'node_modules/vite/bin/vite.js');
  const dist = path.join(outDir, 'dist');
  const result = await runChild({
    argv: [process.execPath, vite, 'build', root, '--config', path.join(root, 'vite.config.js'), '--outDir', dist, '--emptyOutDir'],
    cwd: outDir,
    env: { PATH: process.env.PATH ?? '', HOME: outDir, TMPDIR: process.env.TMPDIR ?? '/tmp', CI: '1', TZ: 'UTC' },
    timeoutMs: 180_000,
  });
  if (result.exitCode !== 0 || result.timedOut) {
    throw new Error(`Isolated Worker asset build failed (exit ${result.exitCode ?? 'unknown'}${result.timedOut ? ', timeout' : ''}): ${`${result.stdout}\n${result.stderr}`.slice(-3000)}`);
  }
}

export async function startWorkerHarness({ root, outDir, protections = true }) {
  const sourceRoot = await realpath(root);
  const requestedOutDir = path.resolve(sourceRoot, outDir);
  if (!isWithin(sourceRoot, requestedOutDir)) throw new Error('Harness output directory must be inside the source root');
  await mkdir(requestedOutDir, { recursive: true, mode: 0o700 });
  const isolatedRoot = await realpath(requestedOutDir);
  if (!isWithin(sourceRoot, isolatedRoot)) throw new Error('Harness output directory resolves outside the source root');

  const notifySink = await createNotifySink();
  const { configPath } = await makeHarnessConfig({ root: sourceRoot, outDir: isolatedRoot, notifyUrl: notifySink.url, protections });
  try {
    await buildLocalAssets(sourceRoot, isolatedRoot);
  } catch (error) {
    await notifySink.close();
    throw error;
  }
  const server = await withoutCredentials(async () => {
    const harness = createTestHarness({
      root: isolatedRoot,
      workers: [{
        configPath,
        vars: { TURNSTILE_SITEKEY: protections ? 'qa-sitekey' : '' },
        ...(protections ? { secrets: { TURNSTILE_SECRET: 'qa-not-a-secret' } } : {}),
      }],
    });
    await harness.listen();
    return harness;
  }, isolatedRoot);

  let origin;
  let env;
  let outbound;
  let closed = false;

  const attachSession = async () => {
    const { url } = await server.listen();
    origin = url.origin;
    env = await server.getWorker().getEnv();
    outbound = installOutboundMocks({ expectedHostname: url.hostname, notifyUrl: notifySink.url });
  };

  try {
    await attachSession();
    await seedPublicData(env);
  } catch (error) {
    await outbound?.close();
    await withoutCredentials(() => server.close(), isolatedRoot);
    await notifySink.close();
    throw error;
  }

  return {
    server,
    get origin() { return origin; },
    get env() { return env; },
    get network() { return outbound.network; },
    get siteverifyCalls() { return outbound.siteverifyCalls; },
    get notificationCalls() { return outbound.notificationCalls; },
    setVerificationResponse(value) { outbound.setVerificationResponse(value); },
    setNotificationStatus(value) { outbound.setNotificationStatus(value); },
    async reset() {
      await outbound.close();
      await withoutCredentials(() => server.reset(), isolatedRoot);
      await attachSession();
      await seedPublicData(env);
    },
    async close() {
      if (closed) return;
      closed = true;
      await outbound.close();
      await withoutCredentials(() => server.close(), isolatedRoot);
      await notifySink.close();
    },
  };
}
