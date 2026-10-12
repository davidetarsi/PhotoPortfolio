import { describe, expect, test } from 'vitest';
import { runOffsiteService } from './offsite-service.js';

describe('runOffsiteService', () => {
  test('defaults to a side-effect-free dry-run before loading credentials or native context', async () => {
    await expect(runOffsiteService()).resolves.toEqual({
      status: 'BLOCKED', reason: 'REMOTE_GATES_UNVERIFIED', exitCode: 2,
    });
  });

  test('rejects additional arguments instead of accepting paths, endpoints or commands', async () => {
    await expect(runOffsiteService(['--mode', 'apply', '--command', 'restic backup'])).resolves.toMatchObject({
      status: 'BLOCKED', reason: 'SERVICE_ARGUMENT_INVALID', exitCode: 2,
    });
  });

  test('apply on a non-root local account blocks before creating clients or spawning commands', async () => {
    const result = await runOffsiteService(['--mode', 'apply']);
    expect(result).toMatchObject({ status: 'BLOCKED', reason: 'NATIVE_ROOT_REQUIRED', exitCode: 2 });
  });
});
