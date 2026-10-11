import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { realpath, writeFile } from 'node:fs/promises';
import { runChild } from '../../scripts/qa/pipeline/process.js';

const require = createRequire(import.meta.url);

export async function buildViteAssetsIsolated({ sourceRoot, outDir, assetsOutDir, timeoutMs = 180_000 }) {
  const root = await realpath(path.resolve(sourceRoot));
  const output = await realpath(path.resolve(outDir));
  const relative = path.relative(root, output);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error('Isolated Vite output must be a child of the source root');
  }
  const assets = assetsOutDir ? path.resolve(assetsOutDir) : path.join(output, 'dist');
  const assetsRelative = path.relative(root, assets);
  if (!assetsRelative || assetsRelative === '..' || assetsRelative.startsWith(`..${path.sep}`) || path.isAbsolute(assetsRelative)) {
    throw new Error('Isolated Vite assets must be written beneath the source root');
  }

  const sourceConfig = pathToFileURL(path.join(root, 'vite.config.js')).href;
  const viteModule = pathToFileURL(require.resolve('vite')).href;
  const isolatedConfig = path.join(output, 'qa-vite.config.mjs');
  await writeFile(isolatedConfig, [
    `import { mergeConfig } from ${JSON.stringify(viteModule)};`,
    `import projectConfig from ${JSON.stringify(sourceConfig)};`,
    `export default mergeConfig(projectConfig, { envDir: ${JSON.stringify(output)} });`,
    '',
  ].join('\n'), { mode: 0o600 });

  const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
  const result = await runChild({
    argv: [process.execPath, vite, 'build', root, '--config', isolatedConfig, '--outDir', assets, '--emptyOutDir'],
    cwd: output,
    env: { PATH: process.env.PATH ?? '', HOME: output, TMPDIR: process.env.TMPDIR ?? '/tmp', CI: '1', TZ: 'UTC' },
    timeoutMs,
  });
  if (result.exitCode !== 0 || result.timedOut) {
    throw new Error(`Isolated Worker asset build failed (exit ${result.exitCode ?? 'unknown'}${result.timedOut ? ', timeout' : ''}): ${`${result.stdout}\n${result.stderr}`.slice(-3000)}`);
  }
  return { ...result, configPath: isolatedConfig, envDir: output, assetsDir: assets, wranglerConfigPath: path.join(output, 'wrangler.json') };
}
