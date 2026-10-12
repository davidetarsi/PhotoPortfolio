import { describe, expect, test, vi } from 'vitest';
import { renderAcceptanceMarkdown, runAcceptance } from './acceptance.js';

const runId = '00000000-0000-4000-8000-000000000001';
const sha = 'a'.repeat(40);
const outDir = '/private/tmp/qa08-test';
const checks = ['runner-survives-launch-session', 'report-persists', 'recovery-after-interruption', 'no-overlap', 'retention-protection', 'consultation-access'];
const safePathImpl = { inspect: async () => 'directory', entries: async () => [], file: async () => true };
function probeImpl({ checkId, mode }) {
  return { checkId, runId, sha, mode, status: 'PASS', evidencePath: `evidence/${checkId}.txt`, kind: 'MOCK' };
}

describe('runAcceptance', () => {
  test('keeps synthetic evidence visibly MOCK and never claims Mac-off acceptance', async () => {
    const result = await runAcceptance({ mode: 'deterministic', probeImpl, outDir, runId, sha, pathImpl: safePathImpl });
    expect(result.status).toBe('PASS');
    expect(result.checks).toHaveLength(checks.length);
    expect(result.checks.every(check => check.status === 'PASS' && check.evidenceKind === 'MOCK')).toBe(true);
    expect(result.gates.join(' ')).toMatch(/Mac.*spento|Mac.*disconnesso/i);
    expect(result.gates.join(' ')).toMatch(/MOCK/);
  });

  test('fails closed for a missing probe, identity mismatch, duplicate result, HTML, traversal, and extra fields', async () => {
    for (const broken of [
      ({}) => null,
      ({ value }) => ({ ...value, sha: 'b'.repeat(40) }),
      ({ value }) => ({ ...value, evidencePath: '../outside.txt' }),
      ({ value }) => ({ ...value, evidencePath: 'evidence/report.html' }),
      ({ value }) => ({ ...value, unexpected: true }),
    ]) {
      const result = await runAcceptance({ mode: 'deterministic', probeImpl: args => {
        const value = probeImpl(args);
      return args.checkId === checks[0] ? broken({ value }) : value;
      }, outDir, runId, sha, pathImpl: safePathImpl });
      expect(result.status).toBe('UNVERIFIED');
    }
    const duplicate = await runAcceptance({ mode: 'deterministic', probeImpl: args => ({ ...probeImpl(args), checkId: checks[0] }), outDir, runId, sha, pathImpl: safePathImpl });
    expect(duplicate.status).toBe('UNVERIFIED');
  });

  test('requires all agentic checks under the same run and SHA', async () => {
    const result = await runAcceptance({ mode: 'agentic', probeImpl, outDir, runId, sha, pathImpl: safePathImpl });
    expect(result.status).toBe('UNVERIFIED');
    expect(result.checks).toHaveLength(9);
  });

  test('rejects symlinked ancestors and output directories containing executable HTML', async () => {
    const symlinked = await runAcceptance({ mode: 'deterministic', probeImpl, outDir: '/tmp/qa08-symlink/child', runId, sha,
      pathImpl: { inspect: async ancestor => ancestor === '/tmp/qa08-symlink' ? 'symlink' : 'directory', entries: async () => [], file: async () => true } });
    expect(symlinked.status).toBe('UNVERIFIED');
    const html = await runAcceptance({ mode: 'deterministic', probeImpl, outDir, runId, sha,
      pathImpl: { inspect: async () => 'directory', entries: async () => ['report.html'], file: async () => true } });
    expect(html.status).toBe('UNVERIFIED');
    const entrySymlink = await runAcceptance({ mode: 'deterministic', probeImpl, outDir, runId, sha,
      pathImpl: { inspect: async target => target.endsWith('/link.txt') ? 'symlink' : 'directory', entries: async () => ['link.txt'], file: async () => true } });
    expect(entrySymlink.status).toBe('UNVERIFIED');
  });

  test('does not invoke probes when output ancestry is unsafe', async () => {
    const probe = vi.fn(probeImpl);
    const result = await runAcceptance({ mode: 'deterministic', probeImpl: probe, outDir, runId, sha,
      pathImpl: { inspect: async target => target === '/private/tmp' ? 'symlink' : 'directory', entries: async () => [], file: async () => true } });
    expect(result.status).toBe('UNVERIFIED');
    expect(probe).not.toHaveBeenCalled();
  });

  test('renders escaped inert Markdown and rejects unknown report fields', async () => {
    const accepted = await runAcceptance({ mode: 'deterministic', probeImpl, outDir, runId, sha, pathImpl: safePathImpl });
    const result = { ...accepted, status: 'UNVERIFIED', checks: accepted.checks.map((check, index) => index === 0
      ? { ...check, status: 'UNVERIFIED', evidencePath: 'evidence/a|b.txt' } : check), gates: [...accepted.gates, '<script>x</script> | `code`'] };
    const markdown = renderAcceptanceMarkdown(result);
    expect(markdown).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(markdown).toContain('&#124;');
    expect(markdown).not.toContain('<script>');
    expect(() => renderAcceptanceMarkdown({ ...result, html: '<script>' })).toThrow();
  });

  test('rejects forged PASS reports with missing checks or coercible identities', async () => {
    const accepted = await runAcceptance({ mode: 'deterministic', probeImpl, outDir, runId, sha, pathImpl: safePathImpl });
    expect(accepted.status).toBe('PASS');
    expect(() => renderAcceptanceMarkdown({ ...accepted, checks: [] })).toThrowError('Invalid acceptance report');
    expect(() => renderAcceptanceMarkdown({ ...accepted, runId: [runId] })).toThrowError('Invalid acceptance report');
    expect(() => renderAcceptanceMarkdown({ ...accepted, sha: [sha] })).toThrowError('Invalid acceptance report');
  });

  test('renders producer FAIL in agentic mode but rejects inconsistent status', async () => {
    const failed = await runAcceptance({ mode: 'agentic', probeImpl: args => ({ ...probeImpl(args),
      status: args.checkId === 'agent-diagnosis' ? 'FAIL' : 'PASS' }), outDir, runId, sha, pathImpl: safePathImpl });
    expect(failed.status).toBe('FAIL');
    expect(() => renderAcceptanceMarkdown(failed)).not.toThrow();
    expect(() => renderAcceptanceMarkdown({ ...failed, status: 'UNVERIFIED' })).toThrowError('Invalid acceptance report');
    expect(() => renderAcceptanceMarkdown({ ...failed, status: 'PASS' })).toThrowError('Invalid acceptance report');
  });
});
