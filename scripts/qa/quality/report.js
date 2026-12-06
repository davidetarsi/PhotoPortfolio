import { lstat, mkdir, open, realpath, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const esc = value =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('|', '&#124;')
    .replaceAll('\\', '&#92;')
    .replaceAll('`', '&#96;')
    .replaceAll('[', '&#91;')
    .replaceAll(']', '&#93;')
    .replaceAll('(', '&#40;')
    .replaceAll(')', '&#41;')
    .replaceAll('\r', '&#13;')
    .replaceAll('\n', '&#10;');
const safePath = value =>
  typeof value === 'string' &&
  value.length > 0 &&
  !path.isAbsolute(value) &&
  !/^[a-z][a-z\d+.-]*:/i.test(value) &&
  !value.split(/[\\/]/).includes('..') &&
  !value.split(/[\\/]/).includes('');
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function validateQuality(quality) {
  const statuses = new Set([
    'PASS',
    'FAIL',
    'BLOCKED',
    'UNVERIFIED',
    'CANCELLED',
    'NOT_RUN',
    'NOT_APPLICABLE',
  ]);
  if (
    !quality ||
    quality.schemaVersion !== 1 ||
    !Array.isArray(quality.cells) ||
    !Array.isArray(quality.findings) ||
    typeof quality.runId !== 'string' ||
    !quality.runId ||
    typeof quality.sha !== 'string' ||
    !quality.sha ||
    typeof quality.coreStatus !== 'string' ||
    typeof quality.coverageStatus !== 'string' ||
    !isObject(quality.environment) ||
    !isObject(quality.comparability)
  )
    throw new TypeError('Malformed quality report');
  for (const cell of quality.cells) {
    if (
      !isObject(cell) ||
      !['checkId', 'area', 'route', 'flowId', 'state', 'engine', 'status'].every(
        key => typeof cell[key] === 'string' && cell[key],
      ) ||
      !statuses.has(cell.status) ||
      typeof cell.required !== 'boolean' ||
      typeof cell.manual !== 'boolean' ||
      !Array.isArray(cell.evidencePaths) ||
      !cell.evidencePaths.every(safePath) ||
      (cell.metrics !== null && !isObject(cell.metrics)) ||
      (cell.status === 'PASS' ? cell.reason !== null : typeof cell.reason !== 'string' || !cell.reason.trim())
    )
      throw new TypeError('Malformed quality cell');
  }
  for (const finding of quality.findings) {
    if (
      !isObject(finding) ||
      !['checkId', 'severity', 'kind', 'summary', 'suggestion'].every(
        key => typeof finding[key] === 'string' && finding[key],
      ) ||
      !['high', 'medium', 'low'].includes(finding.severity) ||
      !['verified', 'signal', 'human'].includes(finding.kind) ||
      !Array.isArray(finding.evidencePaths) ||
      !finding.evidencePaths.every(safePath)
    )
      throw new TypeError('Malformed quality finding');
  }
}

async function assertCanonicalOutput(outDir) {
  const absolute = path.resolve(outDir);
  const parsed = path.parse(absolute);
  let current = parsed.root;
  for (const part of absolute.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try {
      const info = await lstat(current);
      if (info.isSymbolicLink()) throw new Error(`Symlink in quality output path: ${current}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  await mkdir(absolute, { recursive: true, mode: 0o700 });
  if ((await realpath(absolute)) !== absolute) throw new Error('Quality output directory must be canonical');
  const info = await lstat(absolute);
  if (!info.isDirectory() || (info.mode & 0o077) !== 0)
    throw new Error('Quality output directory must be private (0700)');
}

async function atomicWrite(target, contents) {
  const temp = path.join(
    path.dirname(target),
    `.${path.basename(target)}-${process.pid}-${randomUUID()}.tmp`,
  );
  const handle = await open(temp, 'wx', 0o600);
  try {
    await handle.writeFile(contents);
    await handle.chmod(0o600);
    await handle.close();
    await rename(temp, target);
  } catch (error) {
    await handle.close().catch(() => {});
    await rm(temp, { force: true }).catch(() => {});
    throw error;
  }
}

async function verifyEvidence(quality, outDir) {
  const root = await realpath(outDir);
  const paths = [...(quality.cells ?? []), ...(quality.findings ?? [])].flatMap(
    item => item.evidencePaths ?? [],
  );
  for (const evidence of new Set(paths)) {
    if (!safePath(evidence)) throw new Error(`Unsafe quality evidence path: ${evidence}`);
    const parts = evidence.split(/[\\/]/);
    let current = root;
    for (const part of parts) {
      current = path.join(current, part);
      const info = await lstat(current);
      if (info.isSymbolicLink()) throw new Error(`Symlink in quality evidence path: ${evidence}`);
      if (current !== path.join(root, ...parts) && !info.isDirectory())
        throw new Error(`Invalid quality evidence path: ${evidence}`);
    }
    const info = await lstat(current);
    if (!info.isFile() || (await realpath(current)) !== current)
      throw new Error(`Quality evidence is not a regular in-run file: ${evidence}`);
  }
}

function renderMarkdown(quality) {
  const rows = quality.cells.map(
    cell =>
      `| ${esc(cell.area)} | ${esc(cell.route)} | ${esc(cell.flowId)} | ${esc(cell.state)} | ${esc(cell.engine)} | ${esc(cell.status)} | ${esc(cell.reason)} | ${esc(cell.evidencePaths.join(', '))} |`,
  );
  const findings = quality.findings.length
    ? quality.findings
        .map(
          item =>
            `- **${esc(item.severity)} · ${esc(item.kind)} · ${esc(item.checkId)}** — ${esc(item.summary)} — ${esc(item.suggestion)}${item.evidencePaths.length ? ` — ${esc(item.evidencePaths.join(', '))}` : ''}`,
        )
        .join('\n')
    : 'Nessun rilievo registrato.';
  return `# Copertura qualità\n\n- Run: \`${esc(quality.runId)}\`\n- SHA: \`${esc(quality.sha)}\`\n- Core status: **${esc(quality.coreStatus)}**\n- Copertura: **${esc(quality.coverageStatus)}**\n- Confrontabilità: **${esc(quality.comparability.status)}** — ${esc(quality.comparability.reason)}\n\n| Area | Rotta | Flusso | Stato scenario | Engine | Stato | Motivo | Evidenze |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}\n\n## Rilievi\n\n${findings}\n`;
}

export async function writeQualityReport({ quality, outDir }) {
  validateQuality(quality);
  await assertCanonicalOutput(outDir);
  await verifyEvidence(quality, outDir);
  const qualityPath = path.join(outDir, 'quality.json');
  const qualityReportPath = path.join(outDir, 'quality.md');
  await atomicWrite(qualityPath, `${JSON.stringify(quality, null, 2)}\n`);
  await atomicWrite(qualityReportPath, renderMarkdown(quality));
  return { qualityPath, qualityReportPath };
}
