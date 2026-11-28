import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { resolve, join, dirname } from 'node:path';

export const GEOMETRY_GZIP_LIMIT = 150 * 1024;
export const JS_DELTA_GZIP_LIMIT = 15 * 1024;

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');
const gzipBytes = buffer => gzipSync(buffer, { level: 9, mtime: 0 }).byteLength;

async function inspectDist(distPath, { candidate = false } = {}) {
  const root = resolve(distPath);
  const incomplete = message => ({
    root,
    status: 'INCOMPLETE',
    errors: [message],
    javascript: { gzipBytes: 0, files: [], artifacts: [] },
    geometry: { gzipBytes: 0, files: [] },
    hashes: { manifest: null, javascript: {} },
  });
  const manifestPath = join(root, '.vite/manifest.json');
  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  } catch (error) {
    return incomplete(`Missing or invalid Vite manifest: ${manifestPath} (${error.message})`);
  }
  const entries = Object.entries(manifest).filter(
    ([key, value]) => key.endsWith('/fotografia.html') && value.isEntry,
  );
  if (entries.length !== 1) return incomplete(`Expected one photography HTML entry, found ${entries.length}`);

  const files = new Map();
  const missing = [];
  const unresolved = [];
  const visited = new Set();
  const visiting = new Set();
  const visit = async key => {
    if (visited.has(key)) return;
    if (visiting.has(key)) return;
    const record = manifest[key];
    if (!record) {
      unresolved.push(key);
      return;
    }
    if (!record.file) {
      unresolved.push(`${key} (no output file)`);
      return;
    }
    visiting.add(key);
    const assetPath = resolve(root, record.file);
    if (!assetPath.startsWith(`${root}/`)) {
      missing.push(`${key} (path escapes build output)`);
      visiting.delete(key);
      return;
    }
    let content;
    try {
      content = await readFile(assetPath);
    } catch {
      missing.push(`${key} -> ${record.file}`);
      visiting.delete(key);
      return;
    }
    const ext = record.file.split('?')[0].split('.').at(-1)?.toLowerCase();
    if (ext === 'js' || ext === 'mjs')
      files.set(record.file, {
        path: record.file,
        bytes: content.length,
        gzipBytes: gzipBytes(content),
        sha256: sha256(content),
        text: content.toString('utf8'),
      });
    for (const child of [...(record.imports ?? []), ...(record.dynamicImports ?? [])]) await visit(child);
    visiting.delete(key);
    visited.add(key);
  };
  await visit(entries[0][0]);
  const candidateGraph =
    candidate && [...visited].some(key => (manifest[key]?.dynamicImports ?? []).length > 0);
  const geometryRecords = Object.entries(manifest).filter(
    ([key, value]) => /atlas-geometry/i.test(key) || /atlas-geometry/i.test(value.src ?? ''),
  );
  const geometry = [];
  for (const [key, record] of geometryRecords) {
    if (!record.file) {
      missing.push(`${key} (geometry has no output file)`);
      continue;
    }
    const assetPath = resolve(root, record.file);
    if (!assetPath.startsWith(`${root}/`)) {
      missing.push(`${key} (path escapes build output)`);
      continue;
    }
    try {
      const content = await readFile(assetPath);
      geometry.push({
        file: record.file,
        bytes: content.length,
        gzipBytes: gzipBytes(content),
        sha256: sha256(content),
      });
    } catch {
      missing.push(`${key} -> ${record.file}`);
    }
  }
  const js = [...files.values()];
  const allJs = js.map(file => file.text).join('\n');
  const geoMarkers = ['geoPath', 'geoProjection', 'geoMercator', 'geoGraticule', 'geoTransform', 'geoStream'];
  const contourMarkers = ['contours', 'contourDensity', 'smooth1', 'smooth2', 'computeArea'];
  const markerCount = markers => markers.filter(marker => allJs.includes(marker)).length;
  const runtimeD3 =
    js.some(({ path }) => /d3-(?:geo|contour)/i.test(path)) ||
    /(?:from|import\s*\()\s*["'][^"']*d3-(?:geo|contour)/i.test(allJs) ||
    markerCount(geoMarkers) >= 2 ||
    markerCount(contourMarkers) >= 2;
  const output = {
    root,
    status: 'PASS',
    entry: entries[0][0],
    javascript: {
      gzipBytes: [...files.values()].reduce((sum, file) => sum + file.gzipBytes, 0),
      files: [...files.keys()].sort(),
      artifacts: [...files.values()].map(({ text, ...file }) => file),
    },
    geometry: { gzipBytes: geometry.reduce((sum, file) => sum + file.gzipBytes, 0), files: geometry },
    hashes: {
      manifest: sha256(Buffer.from(JSON.stringify(manifest))),
      javascript: Object.fromEntries([...files.values()].map(file => [file.path, file.sha256])),
    },
    errors: [],
    warnings: [],
  };
  if (missing.length || unresolved.length) {
    output.status = 'FAIL';
    output.errors.push(
      ...missing.map(item => `Missing build artifact: ${item}`),
      ...unresolved.map(item => `Unresolved manifest import: ${item}`),
    );
  }
  if (runtimeD3) {
    output.status = 'FAIL';
    output.errors.push('Runtime photography closure contains d3-geo or d3-contour');
  }
  if (candidate && !candidateGraph) {
    output.status = 'INCOMPLETE';
    output.errors.push('Candidate manifest does not expose a dynamic photography chunk graph');
  }
  if (candidate && !geometry.length) {
    output.status = 'INCOMPLETE';
    output.errors.push('Candidate manifest has no atlas geometry asset record');
  }
  if (candidate && output.geometry.gzipBytes > GEOMETRY_GZIP_LIMIT) {
    output.status = 'FAIL';
    output.errors.push(`Geometry gzip ${output.geometry.gzipBytes} exceeds ${GEOMETRY_GZIP_LIMIT}`);
  }
  return output;
}

export async function checkAtlasBudget({
  baseline,
  candidate,
  baselineManifestSha256,
  candidateManifestSha256,
} = {}) {
  if (!baseline || !candidate)
    return { status: 'INCOMPLETE', errors: ['Both --baseline and --candidate build paths are required'] };
  const [base, next] = await Promise.all([
    inspectDist(baseline),
    inspectDist(candidate, { candidate: true }),
  ]);
  const errors = [
    ...base.errors.map(error => `baseline: ${error}`),
    ...next.errors.map(error => `candidate: ${error}`),
  ];
  const status =
    base.status === 'FAIL' || next.status === 'FAIL'
      ? 'FAIL'
      : base.status === 'INCOMPLETE' || next.status === 'INCOMPLETE'
        ? 'INCOMPLETE'
        : 'PASS';
  const delta = next.javascript.gzipBytes - base.javascript.gzipBytes;
  if (baselineManifestSha256 && base.hashes.manifest !== baselineManifestSha256)
    errors.push('baseline: Vite manifest SHA-256 does not match the supplied expected hash');
  if (candidateManifestSha256 && next.hashes.manifest !== candidateManifestSha256)
    errors.push('candidate: Vite manifest SHA-256 does not match the supplied expected hash');
  if (status === 'PASS' && delta > JS_DELTA_GZIP_LIMIT)
    errors.push(`Photography JS gzip delta ${delta} exceeds ${JS_DELTA_GZIP_LIMIT}`);
  const finalStatus = status === 'PASS' && errors.length ? 'FAIL' : status;
  return {
    status: finalStatus,
    baseline: {
      path: resolve(baseline),
      javascript: base.javascript,
      geometry: base.geometry,
      hashes: base.hashes,
    },
    candidate: {
      path: resolve(candidate),
      javascript: next.javascript,
      geometry: next.geometry,
      hashes: next.hashes,
    },
    javascriptDeltaGzipBytes: delta,
    limits: { geometryGzipBytes: GEOMETRY_GZIP_LIMIT, javascriptDeltaGzipBytes: JS_DELTA_GZIP_LIMIT },
    errors,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  const value = name => {
    const index = args.indexOf(name);
    return index < 0 ? undefined : args[index + 1];
  };
  const result = await checkAtlasBudget({
    baseline: value('--baseline'),
    candidate: value('--candidate'),
    baselineManifestSha256: value('--baseline-manifest-sha256'),
    candidateManifestSha256: value('--candidate-manifest-sha256'),
  });
  const json = `${JSON.stringify(result, null, 2)}\n`;
  process.stdout.write(json);
  const reportPath = value('--report');
  if (reportPath) {
    await mkdir(dirname(resolve(reportPath)), { recursive: true });
    await writeFile(resolve(reportPath), json);
  }
  if (result.status !== 'PASS') process.exitCode = 1;
}
