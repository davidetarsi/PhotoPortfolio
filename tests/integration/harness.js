import { createServer as createHttpServer } from 'node:http';
import { lstat, mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTestHarness } from 'wrangler';
import { loadProjects, writeProjectArtifacts } from '../../custom/software/project-content.js';
import { assertProjectAssets } from '../../custom/software/project-assets.js';
import { buildViteAssetsIsolated } from './build-assets.js';
import { installOutboundMocks } from './network.js';
import { seedPublicData } from './seed.js';
import { createLocalTlsCertificate } from './tls.js';

const credentialKey =
  /^(?:CLOUDFLARE_(?:API_TOKEN|API_KEY|ACCOUNT_ID)|CF_API_(?:TOKEN|KEY)|GITHUB_TOKEN|GH_TOKEN|ANTHROPIC_API_KEY|OPENAI_API_KEY|NTFY_.*)$/i;

export async function withIsolatedWranglerEnvironment(callback, isolatedHome, tlsCertificate) {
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
  const priorTlsKey = process.env.WRANGLER_HTTPS_KEY_PATH;
  const priorTlsCert = process.env.WRANGLER_HTTPS_CERT_PATH;
  const priorWriteLogs = process.env.WRANGLER_WRITE_LOGS;
  process.env.WRANGLER_SEND_METRICS = 'false';
  process.env.WRANGLER_WRITE_LOGS = 'false';
  if (isolatedHome) {
    process.env.HOME = isolatedHome;
    process.env.XDG_CONFIG_HOME = path.join(isolatedHome, '.config');
    process.env.XDG_DATA_HOME = path.join(isolatedHome, '.local', 'share');
  }
  if (tlsCertificate) {
    process.env.WRANGLER_HTTPS_KEY_PATH = tlsCertificate.keyPath;
    process.env.WRANGLER_HTTPS_CERT_PATH = tlsCertificate.certPath;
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
    if (priorTlsKey === undefined) delete process.env.WRANGLER_HTTPS_KEY_PATH;
    else process.env.WRANGLER_HTTPS_KEY_PATH = priorTlsKey;
    if (priorTlsCert === undefined) delete process.env.WRANGLER_HTTPS_CERT_PATH;
    else process.env.WRANGLER_HTTPS_CERT_PATH = priorTlsCert;
    if (priorWriteLogs === undefined) delete process.env.WRANGLER_WRITE_LOGS;
    else process.env.WRANGLER_WRITE_LOGS = priorWriteLogs;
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
    close: () => new Promise((resolve, reject) => server.close(error => (error ? reject(error) : resolve()))),
  };
}

function isWithin(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function normalizeSystemPath(value) {
  const absolute = path.resolve(value);
  if (process.platform !== 'darwin') return absolute;
  if (absolute === '/var' || absolute.startsWith('/var/'))
    return absolute.replace(/^\/var(?=\/|$)/, '/private/var');
  if (absolute === '/tmp' || absolute.startsWith('/tmp/'))
    return absolute.replace(/^\/tmp(?=\/|$)/, '/private/tmp');
  return absolute;
}

async function resolveWithoutSymlinkAncestors(value) {
  const original = path.resolve(value);
  const absolute = normalizeSystemPath(original);
  if (absolute !== original) {
    const alias = original.startsWith('/var') ? '/var' : '/tmp';
    const expected = alias === '/var' ? '/private/var' : '/private/tmp';
    if ((await realpath(alias)) !== expected)
      throw new Error('Harness output path has an unexpected system alias');
  }
  let cursor = path.parse(absolute).root;
  for (const part of absolute.slice(cursor.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    try {
      if ((await lstat(cursor)).isSymbolicLink()) {
        throw new Error('Harness output path cannot contain symlinks');
      }
    } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
  return absolute;
}

function qaConfigVars({ protections }) {
  return {
    R2_PUBLIC_URL: 'https://qa-images.invalid',
    TURNSTILE_SITEKEY: protections ? 'qa-sitekey' : '',
  };
}

async function makeHarnessConfig({ root, outDir, notifyUrl, protections }) {
  // The Worker this site deploys, custom/worker.js: the one with its collections.
  const deployed = JSON.parse(await readFile(path.join(root, 'wrangler.json'), 'utf8'));
  const main = path.resolve(root, deployed.main);
  const assetsDirectory = './dist';
  const config = {
    name: 'photo-portfolio-qa-worker',
    compatibility_date: '2026-07-07',
    dev: { local_protocol: 'https' },
    main,
    assets: { directory: assetsDirectory, binding: 'ASSETS' },
    r2_buckets: [
      { binding: 'BUCKET', bucket_name: 'qa-public-assets', remote: false },
      { binding: 'PRIVATE_BUCKET', bucket_name: 'qa-private-messages', remote: false },
    ],
    ratelimits: [
      {
        name: 'CONTACT_RATE_LIMITER',
        namespace_id: '1001001',
        simple: { limit: 1, period: 60 },
      },
    ],
    vars: {
      ...qaConfigVars({ protections }),
      TURNSTILE_REQUIRED: 'true', // as on the deployed site
      CONTACT_NOTIFY_URL: notifyUrl,
      ACCESS_TEAM_DOMAIN: 'qa.invalid',
      ACCESS_AUD: 'qa-audience',
    },
  };
  const configPath = path.join(outDir, 'wrangler.jsonc');
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  return { configPath, main };
}

async function buildLocalAssets(root, outDir, { protections }) {
  const buildRoot = await mkdtemp(path.join(outDir, '.vite-build-'));
  const projects = await loadProjects(path.join(root, 'content/projects'));
  await assertProjectAssets(projects, path.join(root, 'public'));
  await writeProjectArtifacts(projects, path.join(buildRoot, 'public/generated/software'));
  await writeFile(
    path.join(buildRoot, 'wrangler.json'),
    `${JSON.stringify(
      {
        vars: qaConfigVars({ protections }),
      },
      null,
      2,
    )}\n`,
    { mode: 0o600 },
  );
  return buildViteAssetsIsolated({
    sourceRoot: root,
    outDir: buildRoot,
    assetsOutDir: path.join(outDir, 'dist'),
    ownerRoot: outDir,
  });
}

export async function startWorkerHarness({
  root,
  outDir,
  protections = true,
  seedPublicDataImpl = seedPublicData,
}) {
  const sourceRoot = await realpath(root);
  const requestedOutDir = await resolveWithoutSymlinkAncestors(path.resolve(sourceRoot, outDir));
  if (!isWithin(sourceRoot, requestedOutDir)) {
    const ownerValue = process.env.QA_WORKER_OUT_DIR;
    if (!ownerValue || !path.isAbsolute(ownerValue))
      throw new Error('External harness output requires a runner-owned artifact root');
    const ownerRoot = await resolveWithoutSymlinkAncestors(ownerValue);
    if ((await realpath(ownerRoot)) !== ownerRoot || !isWithin(ownerRoot, requestedOutDir)) {
      throw new Error('Harness output must be beneath the runner-owned artifact root');
    }
  }
  await mkdir(requestedOutDir, { recursive: true, mode: 0o700 });
  const isolatedRoot = await resolveWithoutSymlinkAncestors(requestedOutDir);
  if ((await realpath(isolatedRoot)) !== isolatedRoot)
    throw new Error('Harness output directory resolves through a symlink');

  const notifySink = await createNotifySink();
  let configPath;
  let buildIsolation;
  try {
    ({ configPath } = await makeHarnessConfig({
      root: sourceRoot,
      outDir: isolatedRoot,
      notifyUrl: notifySink.url,
      protections,
    }));
    buildIsolation = await buildLocalAssets(sourceRoot, isolatedRoot, { protections });
  } catch (error) {
    await notifySink.close();
    throw error;
  }
  let tlsCertificate;
  let server;
  let candidateServer;
  try {
    tlsCertificate = await withIsolatedWranglerEnvironment(
      () => createLocalTlsCertificate({ artifactRoot: isolatedRoot }),
      isolatedRoot,
    );
    server = await withIsolatedWranglerEnvironment(
      async () => {
        candidateServer = createTestHarness({
          root: isolatedRoot,
          workers: [
            {
              configPath,
              vars: qaConfigVars({ protections }),
              ...(protections ? { secrets: { TURNSTILE_SECRET: 'qa-not-a-secret' } } : {}),
            },
          ],
        });
        await candidateServer.listen();
        return candidateServer;
      },
      isolatedRoot,
      tlsCertificate,
    );
  } catch (error) {
    try {
      await (server ?? candidateServer)?.close();
    } finally {
      try {
        await tlsCertificate?.close();
      } finally {
        await notifySink.close();
      }
    }
    throw error;
  }

  let origin;
  let env;
  let outbound;
  let closed = false;

  const attachSession = async () => {
    const { url } = await server.listen();
    origin = url.origin;
    env = await server.getWorker().getEnv();
    outbound = installOutboundMocks({
      expectedHostname: url.hostname,
      expectedOrigin: url.origin,
      notifyUrl: notifySink.url,
    });
  };

  try {
    await attachSession();
    await seedPublicDataImpl(env, { origin });
  } catch (error) {
    try {
      await outbound?.close();
    } finally {
      try {
        await withIsolatedWranglerEnvironment(() => server.close(), isolatedRoot, tlsCertificate);
      } finally {
        try {
          await notifySink.close();
        } finally {
          await tlsCertificate.close();
        }
      }
    }
    throw error;
  }

  return {
    server,
    isolation: {
      harnessRoot: isolatedRoot,
      wranglerConfigPath: configPath,
      viteWranglerConfigPath: buildIsolation.wranglerConfigPath,
      viteConfigPath: buildIsolation.configPath,
      envDir: buildIsolation.envDir,
      tlsDirectory: tlsCertificate.directory,
      tlsCertificatePath: tlsCertificate.certPath,
    },
    get origin() {
      return origin;
    },
    get env() {
      return env;
    },
    get network() {
      return outbound.network;
    },
    get siteverifyCalls() {
      return outbound.siteverifyCalls;
    },
    get notificationCalls() {
      return outbound.notificationCalls;
    },
    setVerificationResponse(value) {
      outbound.setVerificationResponse(value);
    },
    setNotificationStatus(value) {
      outbound.setNotificationStatus(value);
    },
    async reset() {
      try {
        await outbound?.close();
        await withIsolatedWranglerEnvironment(
          async () => {
            await server.reset();
            await attachSession();
            await seedPublicDataImpl(env, { origin });
          },
          isolatedRoot,
          tlsCertificate,
        );
      } catch (error) {
        await this.close();
        throw error;
      }
    },
    async close() {
      if (closed) return;
      closed = true;
      try {
        await outbound?.close();
      } finally {
        try {
          await withIsolatedWranglerEnvironment(() => server.close(), isolatedRoot, tlsCertificate);
        } finally {
          try {
            await notifySink.close();
          } finally {
            await tlsCertificate.close();
          }
        }
      }
    },
  };
}
