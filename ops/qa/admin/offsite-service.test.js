import { describe, expect, test } from 'vitest';
import { runOffsiteService } from './offsite-service.js';

describe('runOffsiteService', () => {
  test('reports blocked status for dry-run and apply until prerequisites are implemented', () => {
    expect(runOffsiteService(['--mode', 'dry-run'])).toEqual({
      status: 'BLOCKED', reason: 'REMOTE_GATES_UNVERIFIED', exitCode: 2,
    });
    expect(runOffsiteService(['--mode', 'apply'])).toEqual({
      status: 'BLOCKED', reason: 'R2_BUDGET_PROBE_NOT_IMPLEMENTED', exitCode: 2,
    });
  });

  test('rejects additional arguments instead of accepting a path or command', () => {
    expect(runOffsiteService(['--mode', 'apply', '--command', 'restic backup'])).toMatchObject({
      status: 'BLOCKED', reason: 'SERVICE_ARGUMENT_INVALID', exitCode: 2,
    });
  });
});
