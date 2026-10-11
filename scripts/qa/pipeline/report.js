import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const esc = value => String(value ?? '').replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('|', '&#124;').replaceAll('\n', ' ');
export async function writeReport({ manifest, outDir }) {
  await mkdir(outDir, { recursive: true });
  const manifestPath = path.join(outDir, 'manifest.json');
  const body = JSON.stringify(manifest, null, 2) + '\n';
  const temp = path.join(outDir, `.manifest-${process.pid}-${Date.now()}.tmp`);
  await writeFile(temp, body, { mode: 0o600 }); await rename(temp, manifestPath);
  const sha = createHash('sha256').update(body).digest('hex');
  const rows = manifest.requiredSuites.map(id => { const s = manifest.suites.find(item => item.id === id); return `| ${esc(id)} | ${s ? esc(s.status) : 'UNVERIFIED'} | ${s ? esc(s.reason ?? '') : 'Suite mancante'} |`; });
  const reportPath = path.join(outDir, 'report.md');
  const report = `# QA ${esc(manifest.status)}\n\n- Run: \`${esc(manifest.runId)}\`\n- SHA: \`${esc(manifest.sha)}\`\n- Profilo: ${esc(manifest.profile)}\n- Inizio: ${esc(manifest.startedAt)}\n- Fine: ${esc(manifest.finishedAt)}\n- SHA-256 manifest: \`${sha}\`\n\n| Suite | Stato | Dettagli |\n| --- | --- | --- |\n${rows.join('\n')}\n\nGate aperti: ${manifest.gates.length ? manifest.gates.map(esc).join('; ') : 'nessuno registrato'}\n`;
  await writeFile(reportPath, report, { mode: 0o600 });
  return { manifestPath, reportPath };
}
