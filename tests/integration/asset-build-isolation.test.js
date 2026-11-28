import { expect, test } from 'vitest';
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildViteAssetsIsolated } from './build-assets.js';

test('builds assets with scratch env and Wrangler config, never source canaries', async () => {
  const scratch = await mkdtemp(path.join(os.tmpdir(), 'qa03-vite-isolation-'));
  const sourceRoot = path.join(scratch, 'source');
  const outDir = path.join(sourceRoot, '.superpowers', 'qa', 'scratch');
  try {
    await mkdir(outDir, { recursive: true });
    const canonicalOutDir = await realpath(outDir);
    await writeFile(path.join(sourceRoot, 'index.html'), '<script type="module" src="/entry.js"></script>');
    await writeFile(path.join(sourceRoot, 'entry.js'), 'globalThis.qaEnv = import.meta.env.VITE_QA_CANARY;');
    await writeFile(path.join(sourceRoot, '.env'), 'VITE_QA_CANARY=SOURCE_ENV_CANARY_MUST_NOT_LEAK');
    await writeFile(path.join(sourceRoot, '.dev.vars'), 'QA_DEV_VARS_CANARY_MUST_NOT_LEAK');
    await writeFile(
      path.join(sourceRoot, 'wrangler.json'),
      JSON.stringify({ vars: { QA_WRANGLER_CANARY: 'SOURCE_WRANGLER_CANARY_MUST_NOT_LEAK' } }),
    );
    await writeFile(path.join(canonicalOutDir, '.env'), 'VITE_QA_CANARY=SCRATCH_ENV_CANARY_USED');
    await writeFile(
      path.join(canonicalOutDir, 'wrangler.json'),
      JSON.stringify({ vars: { QA_WRANGLER_CANARY: 'SCRATCH_WRANGLER_CANARY_USED' } }),
    );
    await writeFile(
      path.join(sourceRoot, 'vite.config.js'),
      `
      import { readFileSync } from 'node:fs';
      export default { plugins: [{ name: 'qa-config-path-canary', configResolved(config) {
        if (process.cwd() !== ${JSON.stringify(canonicalOutDir)}) throw new Error('unexpected config cwd: ' + process.cwd());
        if (config.envDir !== ${JSON.stringify(canonicalOutDir)}) throw new Error('unexpected envDir: ' + config.envDir);
        const configText = readFileSync('wrangler.json', 'utf8');
        if (!configText.includes('SCRATCH_WRANGLER_CANARY_USED')) throw new Error('scratch Wrangler config not loaded');
        console.log('QA_CONFIG_LOADED_FROM=' + process.cwd() + '/wrangler.json');
      }}] };
    `,
    );

    const result = await buildViteAssetsIsolated({ sourceRoot, outDir: canonicalOutDir });
    const files = await readdir(path.join(canonicalOutDir, 'dist', 'assets'));
    const bundle = (
      await Promise.all(
        files.map(file => readFile(path.join(canonicalOutDir, 'dist', 'assets', file), 'utf8')),
      )
    ).join('\n');
    expect(result.stdout).toContain(`QA_CONFIG_LOADED_FROM=${canonicalOutDir}/wrangler.json`);
    expect(result.envDir).toBe(canonicalOutDir);
    expect(result.wranglerConfigPath).toBe(path.join(canonicalOutDir, 'wrangler.json'));
    expect(bundle).toContain('SCRATCH_ENV_CANARY_USED');
    expect(bundle).not.toContain('SOURCE_ENV_CANARY_MUST_NOT_LEAK');
    expect(bundle).not.toContain('QA_DEV_VARS_CANARY_MUST_NOT_LEAK');
    expect(bundle).not.toContain('SOURCE_WRANGLER_CANARY_MUST_NOT_LEAK');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
