import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lstat, realpath, writeFile } from 'node:fs/promises';
import { runChild } from '../../scripts/qa/pipeline/process.js';

const require = createRequire(import.meta.url);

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
      throw new Error('Isolated Vite path has an unexpected system alias');
  }
  let cursor = path.parse(absolute).root;
  for (const part of absolute.slice(cursor.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    try {
      if ((await lstat(cursor)).isSymbolicLink())
        throw new Error('Isolated Vite path cannot contain symlinks');
    } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
  return absolute;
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

export async function buildViteAssetsIsolated({
  sourceRoot,
  outDir,
  assetsOutDir,
  ownerRoot,
  timeoutMs = 180_000,
}) {
  const root = await realpath(path.resolve(sourceRoot));
  const output = await resolveWithoutSymlinkAncestors(path.resolve(outDir));
  if ((await realpath(output)) !== output) throw new Error('Isolated Vite output resolves through a symlink');
  const owner = ownerRoot ? await resolveWithoutSymlinkAncestors(ownerRoot) : null;
  if (owner && (await realpath(owner)) !== owner)
    throw new Error('Isolated Vite owner root resolves through a symlink');
  if (!isWithin(root, output) && !(owner && isWithin(owner, output))) {
    throw new Error('Isolated Vite output must be under the source root or runner-owned artifact root');
  }
  const assets = await resolveWithoutSymlinkAncestors(
    assetsOutDir ? path.resolve(assetsOutDir) : path.join(output, 'dist'),
  );
  const allowedAssets = isWithin(root, assets) || (owner && isWithin(owner, assets));
  if (!allowedAssets) {
    throw new Error('Isolated Vite assets must be beneath the source root or runner-owned artifact root');
  }

  const sourceConfig = pathToFileURL(path.join(root, 'vite.config.js')).href;
  const viteModule = pathToFileURL(require.resolve('vite')).href;
  const isolatedConfig = path.join(output, 'qa-vite.config.mjs');
  await writeFile(
    isolatedConfig,
    [
      `import { mergeConfig } from ${JSON.stringify(viteModule)};`,
      `import projectConfig from ${JSON.stringify(sourceConfig)};`,
      `export default mergeConfig(projectConfig, { envDir: ${JSON.stringify(output)} });`,
      '',
    ].join('\n'),
    { mode: 0o600 },
  );

  const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
  const result = await runChild({
    argv: [
      process.execPath,
      vite,
      'build',
      root,
      '--config',
      isolatedConfig,
      '--outDir',
      assets,
      '--emptyOutDir',
    ],
    cwd: output,
    env: {
      PATH: process.env.PATH ?? '',
      HOME: output,
      TMPDIR: process.env.TMPDIR ?? '/tmp',
      CI: '1',
      TZ: 'UTC',
    },
    timeoutMs,
  });
  if (result.exitCode !== 0 || result.timedOut) {
    throw new Error(
      `Isolated Worker asset build failed (exit ${result.exitCode ?? 'unknown'}${result.timedOut ? ', timeout' : ''}): ${`${result.stdout}\n${result.stderr}`.slice(-3000)}`,
    );
  }
  return {
    ...result,
    configPath: isolatedConfig,
    envDir: output,
    assetsDir: assets,
    wranglerConfigPath: path.join(output, 'wrangler.json'),
  };
}
