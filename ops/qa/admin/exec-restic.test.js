import { describe, expect, test } from 'vitest';
import { executeRestic } from './exec-restic.js';

describe('executeRestic', () => {
  test('accepts a mocked success result without shell execution', async () => {
    let received;
    const result = await executeRestic({ argv: ['snapshots'], execImpl: async value => {
      received = value;
      return { exitCode: 0, stdout: '{"snapshot_id":"abcdef123456"}', stderr: '', timedOut: false };
    } });

    expect(result.ok).toBe(true);
    expect(result.output).toContain('abcdef123456');
    expect(received.argv).toEqual(['restic', 'snapshots']);
    expect(received.shell).toBeUndefined();
  });

  test('maps nonzero, timeout, and thrown errors to sanitized categories', async () => {
    const secret = '/etc/portfolio-qa/restic-password secret-value';
    const nonzero = await executeRestic({ argv: ['backup'], execImpl: async () => ({
      exitCode: 1, stdout: secret, stderr: secret, timedOut: false,
    }) });
    const timeout = await executeRestic({ argv: ['backup'], execImpl: async () => ({
      exitCode: null, stdout: secret, stderr: secret, timedOut: true,
    }) });
    const thrown = await executeRestic({ argv: ['backup'], execImpl: async () => { throw new Error(secret); } });

    expect(nonzero).toEqual({ ok: false, category: 'RESTIC_EXIT' });
    expect(timeout).toEqual({ ok: false, category: 'RESTIC_TIMEOUT' });
    expect(thrown).toEqual({ ok: false, category: 'RESTIC_EXEC_ERROR' });
    expect(JSON.stringify([nonzero, timeout, thrown])).not.toContain(secret);
  });
});
