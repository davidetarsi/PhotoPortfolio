import { lstat, mkdir, open, readdir, realpath, rename } from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

const esc = value => String(value ?? '').replaceAll('\\', '\\\\').replaceAll('!', '\\!').replaceAll('[', '\\[').replaceAll(']', '\\]').replaceAll('(', '\\(').replaceAll(')', '\\)').replaceAll('`', '\\`').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('|', '&#124;').replaceAll('\n', ' ');
async function atomicWrite(target, contents) {
  const temp = path.join(path.dirname(target), `.${path.basename(target)}-${process.pid}-${randomUUID()}.tmp`);
  const handle = await open(temp, 'wx', 0o600);
  try { await handle.writeFile(contents); } finally { await handle.close(); }
  await rename(temp, target);
}
async function verifyArtifacts(manifest, outDir) {
  const root = await realpath(outDir);
  for (const suite of manifest.suites) for (const artifact of suite.artifacts ?? []) {
    if (typeof artifact !== 'string' || path.isAbsolute(artifact) || artifact.split(/[\\/]/).includes('..')) throw new Error(`Unsafe artifact path: ${artifact}`);
    const target = path.join(root, artifact);
    const info = await lstat(target);
    if (!info.isFile() || info.isSymbolicLink() || await realpath(target) !== target) throw new Error(`Artifact is not a regular in-run file: ${artifact}`);
  }
}
export async function writeReport({ manifest, outDir }) {
  await mkdir(outDir, { recursive: true });
  await verifyArtifacts(manifest, outDir);
  const manifestPath = path.join(outDir, 'manifest.json');
  const body = JSON.stringify(manifest, null, 2) + '\n';
  await atomicWrite(manifestPath, body);
  const sha = createHash('sha256').update(body).digest('hex');
  const rows = manifest.requiredSuites.map(id => { const s = manifest.suites.find(item => item.id === id); const details = s ? [s.reason, ...(s.artifacts ?? []).map(file => `artifact: ${file}`)].filter(Boolean).join('; ') : 'Suite mancante'; return `| ${esc(id)} | ${s ? esc(s.status) : 'UNVERIFIED'} | ${esc(details)} |`; });
  const reportPath = path.join(outDir, 'report.md');
  const report = `# QA ${esc(manifest.status)}\n\n- Run: \`${esc(manifest.runId)}\`\n- SHA: \`${esc(manifest.sha)}\`\n- Profilo: ${esc(manifest.profile)}\n- Inizio: ${esc(manifest.startedAt)}\n- Fine: ${esc(manifest.finishedAt)}\n- SHA-256 manifest: \`${sha}\`\n\n| Suite | Stato | Dettagli |\n| --- | --- | --- |\n${rows.join('\n')}\n\nGate aperti: ${manifest.gates.length ? manifest.gates.map(esc).join('; ') : 'nessuno registrato'}\n`;
  await atomicWrite(reportPath, report);
  return { manifestPath, reportPath };
}
