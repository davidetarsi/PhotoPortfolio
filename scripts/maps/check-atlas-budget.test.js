import { afterEach, expect, it } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { checkAtlasBudget } from './check-atlas-budget.js';
import { GEOMETRY_GZIP_LIMIT, JS_DELTA_GZIP_LIMIT } from './check-atlas-budget.js';

let roots = [];
afterEach(async () => {
  await Promise.all(roots.map(root => rm(root, { recursive: true, force: true })));
  roots = [];
});

async function build({
  baseBytes = 100,
  candidateBytes = 100,
  geometryBytes = 20_000,
  dynamic = true,
  shared = false,
  missingManifest = null,
  d3 = false,
} = {}) {
  const root = await mkdtemp(join(tmpdir(), 'atlas-budget-'));
  roots.push(root);
  const baseline = join(root, 'baseline');
  const candidate = join(root, 'candidate');
  for (const dist of [baseline, candidate]) await mkdir(join(dist, '.vite'), { recursive: true });
  const writeManifest = async (dist, isCandidate, jsBytes) => {
    const files = {};
    const entryKey = 'custom/pages/fotografia.html';
    const entryName = 'assets/photo.js';
    files[entryKey] = {
      file: entryName,
      isEntry: true,
      imports: ['shared.js', ...(d3 && isCandidate ? ['node_modules/d3-contour/src/index.js'] : [])],
      dynamicImports: isCandidate && dynamic ? ['lazy-gallery.js'] : [],
    };
    files['shared.js'] = { file: 'assets/shared.js' };
    if (isCandidate && dynamic) files['lazy-gallery.js'] = { file: 'assets/lazy.js' };
    if (isCandidate)
      files['custom/photography/geo/generated/atlas-geometry.json'] = {
        file: 'assets/atlas-geometry.json',
        src: 'custom/photography/geo/generated/atlas-geometry.json',
      };
    if (d3 && isCandidate) files['node_modules/d3-contour/src/index.js'] = { file: 'assets/d3-contour.js' };
    await writeFile(join(dist, '.vite/manifest.json'), JSON.stringify(files));
    await mkdir(join(dist, 'assets'), { recursive: true });
    await writeFile(join(dist, entryName), randomBytes(jsBytes));
    await writeFile(join(dist, 'assets/shared.js'), Buffer.from('export const shared = true;'));
    if (isCandidate && dynamic)
      await writeFile(join(dist, 'assets/lazy.js'), Buffer.from('export const gallery = true;'));
    if (isCandidate) await writeFile(join(dist, 'assets/atlas-geometry.json'), randomBytes(geometryBytes));
    if (d3 && isCandidate) await writeFile(join(dist, 'assets/d3-contour.js'), Buffer.from('export {};'));
    if (d3 && isCandidate)
      await writeFile(
        join(dist, entryName),
        Buffer.from('const g=geoMercator(),s=geoStream; const c=contours,d=contourDensity;'),
      );
  };
  await writeManifest(baseline, false, baseBytes);
  await writeManifest(candidate, true, candidateBytes);
  if (missingManifest === 'baseline') await rm(join(baseline, '.vite/manifest.json'));
  if (missingManifest === 'candidate') await rm(join(candidate, '.vite/manifest.json'));
  return { baseline, candidate };
}

it('richiede baseline e grafo manifest: output incompleti non diventano PASS', async () => {
  const { baseline, candidate } = await build({ missingManifest: 'baseline' });
  const result = await checkAtlasBudget({ baseline, candidate });
  expect(result.status).toBe('INCOMPLETE');
  const noDynamicGraph = await build({ dynamic: false });
  expect((await checkAtlasBudget(noDynamicGraph)).status).toBe('INCOMPLETE');
});

it('fallisce oltre 150 KiB gzip geometry e delta JS 15 KiB gzip', async () => {
  const noise = size => {
    const buffer = Buffer.alloc(size);
    for (let offset = 0; offset < size; offset += 32) {
      const block = createHash('sha256').update(String(offset)).digest();
      block.copy(buffer, offset, 0, Math.min(block.length, size - offset));
    }
    return buffer;
  };
  const geometry = await build({ geometryBytes: 10_000 });
  let geometryResult = await checkAtlasBudget(geometry);
  let geometryBytes = 10_000 + GEOMETRY_GZIP_LIMIT + 1 - geometryResult.candidate.geometry.gzipBytes;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await writeFile(join(geometry.candidate, 'assets/atlas-geometry.json'), noise(geometryBytes));
    geometryResult = await checkAtlasBudget(geometry);
    if (geometryResult.candidate.geometry.gzipBytes === GEOMETRY_GZIP_LIMIT + 1) break;
    geometryBytes += GEOMETRY_GZIP_LIMIT + 1 - geometryResult.candidate.geometry.gzipBytes;
  }
  expect(geometryResult.candidate.geometry.gzipBytes).toBe(GEOMETRY_GZIP_LIMIT + 1);
  expect(geometryResult.status).toBe('FAIL');

  const js = await build({ baseBytes: 100, candidateBytes: 100 });
  let jsResult = await checkAtlasBudget(js);
  let candidateBytes = 100 + JS_DELTA_GZIP_LIMIT + 1 - jsResult.javascriptDeltaGzipBytes;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await writeFile(join(js.candidate, 'assets/photo.js'), noise(candidateBytes));
    jsResult = await checkAtlasBudget(js);
    if (jsResult.javascriptDeltaGzipBytes === JS_DELTA_GZIP_LIMIT + 1) break;
    candidateBytes += JS_DELTA_GZIP_LIMIT + 1 - jsResult.javascriptDeltaGzipBytes;
  }
  expect(jsResult.javascriptDeltaGzipBytes).toBe(JS_DELTA_GZIP_LIMIT + 1);
  expect(jsResult.status).toBe('FAIL');
});

it('conta shared chunk una volta, include chunk dinamico e segnala runtime d3', async () => {
  const { baseline, candidate } = await build({
    baseBytes: 20_000,
    candidateBytes: 20_100,
    geometryBytes: 10_000,
  });
  const result = await checkAtlasBudget({ baseline, candidate });
  expect(result.status).toBe('PASS');
  expect(result.candidate.javascript.files).toHaveLength(3);
  expect(result.candidate.javascript.files.filter(file => file === 'assets/shared.js')).toHaveLength(1);
  expect((await checkAtlasBudget(await build({ d3: true }))).status).toBe('FAIL');
  const minifiedD3 = await build({});
  await writeFile(
    join(minifiedD3.candidate, 'assets/photo.js'),
    'const a=geoMercator,b=geoStream,c=contours,d=contourDensity;',
  );
  expect((await checkAtlasBudget(minifiedD3)).status).toBe('FAIL');
});

it('rifiuta artifact del manifest mancanti invece di ignorarli', async () => {
  const { baseline, candidate } = await build();
  await rm(join(candidate, 'assets/lazy.js'));
  expect((await checkAtlasBudget({ baseline, candidate })).status).toBe('FAIL');
});

it('fallisce se il checksum atteso del manifest non coincide', async () => {
  const input = await build();
  expect(
    (await checkAtlasBudget({ ...input, candidateManifestSha256: 'not-the-manifest-hash' })).status,
  ).toBe('FAIL');
});
